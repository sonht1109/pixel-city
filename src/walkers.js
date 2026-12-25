import { boundary, rng } from './map.js'
import { green, phaseTime } from './network.js'
import { cellAt, swept } from './occupancy.js'
import { routeKinds } from './traffic.js'

const extent = boundary - 25
const cell = 0.5
const columns = Math.ceil((2 * extent) / cell)
// Half a body, the sideways drift and the rounding to a grid cell.
const clearance = 0.72
const SHARED = 1,
  CLOSED = 2

// Artistic weights from light to deep, keyed by country-coder IDs. Look
// through local overrides and UN M49 areas from narrowest to broadest.
const skinWeights = new Map([
  ['VN', [44, 38, 14, 4]],
  ['TH', [32, 45, 18, 5]],
  ['030', [51, 35, 10, 4]], // Eastern Asia
  ['035', [32, 42, 20, 6]], // South-eastern Asia
  ['034', [12, 30, 39, 19]], // Southern Asia
  ['143', [34, 40, 20, 6]], // Central Asia
  ['145', [24, 40, 26, 10]], // Western Asia
  ['142', [38, 36, 18, 8]], // Asia
  ['015', [17, 38, 31, 14]], // Northern Africa
  ['202', [6, 12, 32, 50]], // Sub-Saharan Africa
  ['002', [10, 20, 35, 35]], // Africa
  ['150', [55, 26, 12, 7]], // Europe
  ['021', [39, 27, 19, 15]], // Northern America
  ['013', [19, 37, 32, 12]], // Central America
  ['029', [13, 21, 33, 33]], // Caribbean
  ['005', [24, 33, 29, 14]], // South America
  ['019', [28, 29, 25, 18]], // Americas
  ['053', [43, 29, 18, 10]], // Australia and New Zealand
  ['009', [12, 25, 38, 25]], // Pacific islands
])

export function skinWeightsFor(codes = []) {
  for (const code of codes) {
    if (skinWeights.has(code)) return skinWeights.get(code)
  }
  return [1, 1, 1, 1]
}

function skinTone(weights, sample) {
  let pick = sample * weights.reduce((sum, weight) => sum + weight, 0)
  for (let i = 0; i < weights.length - 1; i++) {
    if (pick < weights[i]) return i
    pick -= weights[i]
  }
  return weights.length - 1
}

// Marks where vehicles sweep, and where buildings and highways stand.
export class Ground {
  constructor(cx, cz) {
    this.x = cx - extent
    this.z = cz - extent
    this.cells = new Uint8Array(columns * columns)
  }

  range(min, max, origin) {
    return [
      Math.max(0, Math.floor((min - origin) / cell)),
      Math.min(columns - 1, Math.floor((max - origin) / cell)),
    ]
  }

  sweep(r, bit = SHARED) {
    const h = r.h + clearance,
      w = r.w + clearance
    const c = Math.abs(r.c),
      s = Math.abs(r.s)
    const [i0, i1] = this.range(r.x - h * c - w * s, r.x + h * c + w * s, this.x)
    const [j0, j1] = this.range(r.z - h * s - w * c, r.z + h * s + w * c, this.z)
    for (let j = j0; j <= j1; j++) {
      const z = this.z + (j + 0.5) * cell - r.z
      for (let i = i0; i <= i1; i++) {
        const x = this.x + (i + 0.5) * cell - r.x
        if (Math.abs(x * r.c + z * r.s) <= h && Math.abs(z * r.c - x * r.s) <= w)
          this.cells[j * columns + i] |= bit
      }
    }
  }

  build(path) {
    const zs = path.map((p) => p.z)
    const [j0, j1] = this.range(Math.min(...zs), Math.max(...zs), this.z)
    for (let j = j0; j <= j1; j++) {
      const z = this.z + (j + 0.5) * cell
      const cuts = []
      for (let i = 0, k = path.length - 1; i < path.length; k = i++) {
        const a = path[i],
          b = path[k]
        if (a.z > z !== b.z > z) cuts.push(((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x)
      }
      cuts.sort((a, b) => a - b)
      for (let k = 0; k + 1 < cuts.length; k += 2) {
        const [i0, i1] = this.range(cuts[k], cuts[k + 1], this.x)
        if (i0 <= i1) this.cells.fill(CLOSED, j * columns + i0, j * columns + i1 + 1)
      }
    }
  }

  // 0 is safe to stand on, 1 is shared with vehicles, 2 is closed.
  at(x, z) {
    const i = Math.floor((x - this.x) / cell),
      j = Math.floor((z - this.z) / cell)
    if (i < 0 || j < 0 || i >= columns || j >= columns) return 2
    const bits = this.cells[j * columns + i]
    return bits & CLOSED ? 2 : bits
  }
}

// Walkers stay on the ground. Bridges and their ramps are left out.
const low = (r) => !r.water && !r.bridge && !r.level && !(r.yA > 0.05) && !(r.yB > 0.05)

// A mapped footpath can also be the pavement of a main road.
function besideMainRoad(path, mains) {
  const x = (path.a.x + path.b.x) / 2,
    z = (path.a.z + path.b.z) / 2
  const dx = (path.b.x - path.a.x) / path.length,
    dz = (path.b.z - path.a.z) / path.length
  return mains.some(({ a, b, length, width }) => {
    const ux = (b.x - a.x) / length,
      uz = (b.z - a.z) / length
    if (Math.abs(dx * ux + dz * uz) < 0.7) return false
    const along = (x - a.x) * ux + (z - a.z) * uz
    const off = Math.abs((z - a.z) * ux - (x - a.x) * uz)
    return along > -2 && along < length + 2 && off < width / 2 + 6
  })
}

// Footpaths follow the map. Pavements run beside quiet streets and meet at corners.
function pathways(roads) {
  const lines = []
  const line = (a, b) => lines.push([a, b])
  const at = (p) => ({ key: String(p.id), x: p.x, z: p.z })
  const feet = new Set()
  const streets = roads.filter((r) => r.base && low(r))
  const mains = streets.filter((r) => r.major)
  for (const r of roads) {
    if (!r.walk || r.base || !low(r) || besideMainRoad(r, mains)) continue
    line(at(r.a), at(r.b))
    feet.add(r.a.id).add(r.b.id)
  }

  const nodes = new Map()
  for (const r of streets)
    for (const [p, q] of [
      [r.a, r.b],
      [r.b, r.a],
    ]) {
      const dx = (q.x - p.x) / r.length,
        dz = (q.z - p.z) / r.length
      if (!nodes.has(p.id)) nodes.set(p.id, { p, arms: [] })
      nodes.get(p.id).arms.push({
        r,
        dx,
        dz,
        angle: Math.atan2(dz, dx),
        side: r.width / 2 + (r.major ? 1.3 : 0.75),
      })
    }

  const corners = new Map()
  for (const { p, arms } of nodes.values()) {
    arms.sort((a, b) => a.angle - b.angle)
    const ring = arms.map((a, i) => {
      const b = arms[(i + 1) % arms.length]
      // Meet where the two pavement lines cross. Straight joints have no such point.
      const cross = a.dx * b.dz - a.dz * b.dx
      let x = -a.dz * a.side,
        z = a.dx * a.side
      if (Math.abs(cross) > 0.25) {
        const t = (b.side + a.side * (a.dx * b.dx + a.dz * b.dz)) / cross
        const reach = Math.max(-12, Math.min(12, t))
        x += a.dx * reach
        z += a.dz * reach
      }
      return { key: p.id + '/' + i, x: p.x + x, z: p.z + z }
    })
    arms.forEach((arm, i) => {
      const plus = ring[i],
        minus = arms.length > 1 ? ring[(i + arms.length - 1) % arms.length] : null
      const other = minus ?? {
        key: p.id + '/end',
        x: p.x + arm.dz * arm.side,
        z: p.z - arm.dx * arm.side,
      }
      corners.set(arm.r, { ...corners.get(arm.r), [p.id]: [plus, other] })
      const zebra = p.tag === 'crossing' || p.tag === 'traffic_signals'
      const mouth = arms.length !== 2 && !arm.r.major
      if (zebra || mouth) line(plus, other)
      if (feet.has(p.id)) line(at(p), plus)
    })
  }
  for (const [r, ends] of corners) {
    if (!r.walk) continue
    const [a, b] = [ends[r.a.id], ends[r.b.id]]
    line(a[0], b[1])
    line(a[1], b[0])
  }
  return lines
}

// Cut each line where it enters or leaves the space that vehicles sweep.
function pavement(lines, ground) {
  const nodes = new Map()
  const node = (p) => {
    let n = nodes.get(p.key)
    if (!n) nodes.set(p.key, (n = { ...p, shared: ground.at(p.x, p.z) === 1, near: [], links: [] }))
    return n
  }
  lines.forEach(([a, b], index) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length < 0.05) {
      if (a.key !== b.key) join(node(a), node(b), 0.05, 1)
      return
    }
    const count = Math.max(1, Math.ceil(length / 0.5))
    const point = (i) => {
      if (i === 0) return a
      if (i === count) return b
      const t = i / count
      return {
        key: index + ':' + i,
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
      }
    }
    const state = (p) => ground.at(p.x, p.z)
    let from = 0,
      previous = state(a),
      kind
    for (let i = 1; i <= count + 1; i++) {
      const now = i <= count ? state(point(i)) : 0
      const next = i <= count ? Math.max(previous, now) : -1
      if (kind != null && next !== kind) {
        if (kind < 2)
          join(node(point(from)), node(point(i - 1)), (length * (i - 1 - from)) / count, kind)
        from = i - 1
      }
      kind = next
      previous = now
    }
  })
  function join(a, b, length, shared) {
    if (a === b) return
    a.near.push({ to: b, length, shared })
    b.near.push({ to: a, length, shared })
  }
  return [...nodes.values()]
}

// Find the shortest ways from one safe place to the next across a street.
function crossings(start) {
  const best = new Map([[start, { length: 0 }]])
  const queue = [start]
  const found = []
  while (queue.length) {
    queue.sort((a, b) => best.get(b).length - best.get(a).length)
    const at = queue.pop()
    const { length } = best.get(at)
    if (at !== start && !at.shared) {
      found.push(at)
      continue
    }
    for (const { to, length: step, shared } of at.near) {
      if (!shared || length + step > 34) continue
      const seen = best.get(to)
      if (seen && seen.length <= length + step) continue
      if (!seen) queue.push(to)
      best.set(to, { length: length + step, from: at })
    }
  }
  return found.slice(0, 4).map((end) => {
    const points = []
    for (let n = end; n; n = best.get(n).from) points.unshift(n)
    return { to: end, points, length: best.get(end).length }
  })
}

function measure(points) {
  let d = 0
  return points.map((p, i) => {
    if (i) d += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z)
    return { x: p.x, z: p.z, d }
  })
}

function footprints(points) {
  const rects = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    const length = b.d - a.d
    if (length < 0.01) continue
    const c = (b.x - a.x) / length,
      s = (b.z - a.z) / length
    const pieces = Math.ceil(length / 5)
    for (let k = 0; k < pieces; k++) {
      const t = (k + 0.5) / pieces
      const x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t
      rects.push({
        x,
        z,
        c,
        s,
        y: 0,
        h: length / pieces / 2 + 0.55,
        w: 0.55,
        cell: cellAt(x, z),
        end: a.d + (length * (k + 1)) / pieces + 0.4,
      })
    }
  }
  return rects
}

// Match a crossing to the signal on the street that it cuts.
function signalFor(points, signals) {
  const a = points[0],
    b = points.at(-1)
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  if (length < 1) return null
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  let best = null,
    score = 26
  for (const e of signals) {
    const x = (a.x + b.x) / 2 - e.b.x,
      z = (a.z + b.z) / 2 - e.b.z
    const across = Math.abs(z * e.dx - x * e.dz),
      along = Math.abs(x * e.dx + z * e.dz)
    if (Math.abs(dx * e.dx + dz * e.dz) > 0.6 || across > e.width || across + along > score)
      continue
    score = across + along
    best = e
  }
  return best
}

function network(roads, edges, ground) {
  const signals = edges.filter((e) => e.signal)
  const nodes = pavement(pathways(roads), ground).filter((n) => !n.shared)
  const gates = new Map()
  nodes.forEach((n, i) => (n.id = i))
  for (const n of nodes) {
    for (const { to, length, shared } of n.near)
      if (!shared) n.links.push({ from: n, to, length, points: measure([n, to]) })
    if (!n.near.some((e) => e.shared)) continue
    for (const { to, points, length } of crossings(n)) {
      // Skip a detour through traffic that ends near its start.
      if (Math.hypot(to.x - n.x, to.z - n.z) < length * 0.6) continue
      const track = measure(points)
      const id = Math.min(n.id, to.id) + '/' + Math.max(n.id, to.id)
      if (!gates.has(id)) gates.set(id, { join: 0, next: 0 })
      n.links.push({
        from: n,
        to,
        length: track.at(-1).d,
        points: track,
        rects: footprints(track),
        signal: signalFor(track, signals),
        gate: gates.get(id),
      })
    }
  }

  // A walker must always have a way to leave the place it reaches.
  for (let dropped = true; dropped;) {
    dropped = false
    for (const n of nodes) {
      const open = n.links.filter((l) => l.to.links.length)
      if (open.length !== n.links.length) dropped = true
      n.links = open
    }
  }

  // Leave out fragments that are too short for a believable walk.
  const kept = []
  const seen = new Set()
  for (const start of nodes) {
    if (seen.has(start)) continue
    seen.add(start)
    const group = [start]
    for (const n of group)
      for (const { to } of n.links)
        if (!seen.has(to)) {
          seen.add(to)
          group.push(to)
        }
    const links = group.flatMap((n) => n.links)
    if (links.reduce((sum, l) => sum + (l.rects ? 0 : l.length), 0) > 80) kept.push(...links)
  }
  return kept
}

export class Walkers {
  constructor({ roads, edges, sim, buildings = [], cx = 0, cz = 0, seed = 721, regionCodes }) {
    this.random = rng(seed)
    this.skinWeights = skinWeightsFor(regionCodes)
    this.sim = sim
    const ground = new Ground(cx, cz)
    for (const b of buildings) ground.build(b.path)
    for (const { a, b, width, length, ...r } of roads) {
      if (!r.highway || !low(r)) continue
      const c = (b.x - a.x) / length,
        s = (b.z - a.z) / length
      const box = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, c, s, h: length / 2, w: width / 2 + 2 }
      ground.sweep(box, CLOSED)
    }
    for (const route of sim.paths)
      for (const kind of (route.kinds ??= routeKinds(route))) {
        const { points } = sim.track(route, kind)
        for (let i = 0; i < points.length - 1; i++) {
          const rect = (points[i].rect ??= swept(points[i], points[i + 1], kind))
          // Only approaching grade puts a bridge or tunnel in conflict with walkers.
          if (rect.y < 2.2 && rect.top > -2.2) ground.sweep(rect)
        }
      }
    this.links = network(roads, edges, ground)
    this.people = []
    const safe = this.links.filter((l) => !l.rects && l.length > 1)
    const total = safe.reduce((sum, l) => sum + l.length, 0)
    const count = Math.min(240, Math.round(total / 60))
    for (let i = 0; i < count; i++) {
      let pick = this.random() * total
      const link = safe.find((l) => (pick -= l.length) <= 0) ?? safe[0]
      this.add(link, this.random() * link.length)
    }
  }

  add(link, d = 0) {
    const w = {
      walker: true,
      link,
      d,
      walked: d, // Keep the walk cycle continuous when d resets at a junction.
      speed: 1.1 + this.random() * 0.5,
      drift: this.random() * 0.4 - 0.2,
      color: Math.floor(this.random() * 8),
      skin: skinTone(this.skinWeights, this.random()),
      claims: [],
      version: 0,
      wait: 0,
      patience: 16 + this.random() * 14,
      crossing: false,
    }
    this.people.push(w)
    return w
  }

  choose(w, node, last) {
    const { points } = last
    const a = points.at(-2),
      b = points.at(-1)
    const heading = Math.atan2(b.z - a.z, b.x - a.x)
    let best,
      score = -Infinity
    for (const link of node.links) {
      const [p, q] = link.points
      const ahead = Math.cos(Math.atan2(q.z - p.z, q.x - p.x) - heading)
      const value =
        this.random() + ahead * 0.5 - (link === w.refused ? 4 : 0) - (link.to === last.from ? 3 : 0)
      if (value > score) {
        score = value
        best = link
      }
    }
    w.link = best
    w.d = w.wait = 0
  }

  // Start only on red for vehicles, with time to reach the far side.
  enter(w) {
    const { signal, gate, rects, length } = w.link
    const { time } = this.sim
    const needed = length / (w.speed * 1.35)
    if (signal) {
      const left = phaseTime - ((time + signal.signal.offset) % phaseTime)
      if (green(signal, time) || left < Math.min(needed, 9)) return false
    }
    // Cross in groups, then leave a gap so that vehicles get their turn.
    if (time > gate.join && time < gate.next) return false
    if (!this.sim.space.cross(w, rects)) return false
    if (time >= gate.next) {
      gate.join = time + 2.5
      gate.next = time + needed + 10
    }
    return true
  }

  step(dt) {
    for (const w of this.people) {
      if (w.link.rects && !w.crossing) {
        w.crossing = this.enter(w)
        if (!w.crossing) {
          w.wait += dt
          if (w.wait > w.patience) {
            w.refused = w.link
            this.choose(w, w.link.from, w.back ?? w.link)
          }
          continue
        }
      }
      w.wait = 0
      const step = dt * w.speed * (w.crossing ? 1.35 : 1)
      w.d += step
      w.walked += step
      if (w.crossing) {
        const { rects, length } = w.link
        const passed = w.d >= length ? Infinity : rects.filter((r) => r.end <= w.d).length
        const held = w.claims.length
        this.sim.space.release(w, passed)
        if (held !== w.claims.length) w.version++
      }
      if (w.d < w.link.length) continue
      w.crossing = false
      w.back = w.link
      this.choose(w, w.link.to, w.link)
    }
  }

  position(w) {
    const { points } = w.link
    let i = 1
    while (i < points.length - 1 && points[i].d < w.d) i++
    const a = points[i - 1],
      b = points[i]
    const length = b.d - a.d || 1
    const t = Math.min(1, (w.d - a.d) / length)
    const dx = (b.x - a.x) / length,
      dz = (b.z - a.z) / length
    return {
      x: a.x + (b.x - a.x) * t - dz * w.drift,
      y: 0,
      z: a.z + (b.z - a.z) * t + dx * w.drift,
      angle: Math.atan2(dz, dx),
    }
  }
}
