import { taxiStops } from './taxis.js'
import { boundary, rng } from './map.js'
import { green, phaseTime } from './network.js'
import { cellAt, swept } from './occupancy.js'
import { mixFor, skinTone, skinWeightsFor, weighted } from './regions.js'
import { closed } from './metro.js'
import { routeKinds } from './traffic.js'
import { activity, trips } from './day.js'
import { attachDoors, wayTo } from './doors.js'

const extent = boundary - 25
const cell = 0.5
const columns = Math.ceil((2 * extent) / cell)
// Half a body, the sideways drift and the rounding to a grid cell.
const clearance = 0.72
const SHARED = 1,
  CLOSED = 2,
  RAIL = 4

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
  at(x, z, mask = SHARED | RAIL) {
    const i = Math.floor((x - this.x) / cell),
      j = Math.floor((z - this.z) / cell)
    if (i < 0 || j < 0 || i >= columns || j >= columns) return 2
    const bits = this.cells[j * columns + i]
    return bits & CLOSED ? 2 : Number(!!(bits & mask))
  }

  // Sample more often than the grid spacing, including the walker's
  // actual position after stepping aside to pass someone.
  clearWalk(a, b, distance) {
    const steps = Math.max(1, Math.ceil(distance / (cell / 2)))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      if (this.at(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false
    }
    return true
  }
}

// Station stairs and decks are connected separately, above the ground grid.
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

// Include main-road pavements only around served stops, so people can
// approach the shelter from adjoining streets and nearby entrances.
function nearStop({ a, b, length }, stops) {
  return stops.some((p) => {
    const dx = b.x - a.x,
      dz = b.z - a.z
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length ** 2))
    return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz) < 80
  })
}

function pathways(roads, stops) {
  const lines = []
  const line = (a, b) => lines.push([a, b])
  const at = (p) => ({ key: String(p.id), x: p.x, z: p.z })
  const feet = new Set()
  const streets = roads.filter((r) => r.base && low(r))
  const mains = streets.filter((r) => r.major)
  const landings = new Set(roads.filter((r) => r.stationAccess && !r.yA).map((r) => r.a.id))
  for (const r of roads) {
    if (!r.walk || r.base || !low(r)) continue
    if (!landings.has(r.a.id) && !landings.has(r.b.id) && besideMainRoad(r, mains)) continue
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
    if (!r.walk && !(r.busSidewalk && nearStop(r, stops))) continue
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
    return { x: p.x, y: p.y ?? 0, z: p.z, d }
  })
}

function everyMetre(points) {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i]
    const count = Math.ceil(b.d - a.d) || 1
    return Array.from({ length: count + 1 }, (_, k) => ({
      x: a.x + ((b.x - a.x) * k) / count,
      z: a.z + ((b.z - a.z) * k) / count,
    }))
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

// Only the bottom of a flight joins the pavement. A bridge above a street
// never creates a crossing, nor can a ground-floor shop open onto the deck.
function connectStations(roads, paved, doors, ground) {
  const sidewalk = new Map()
  for (const node of paved) sidewalk.set(node.key, node)
  const deck = new Map()
  function upper(p, y) {
    if (!deck.has(p.id)) {
      const node = { x: p.x, y, z: p.z, near: [], links: [] }
      deck.set(p.id, node)
      paved.push(node)
    }
    return deck.get(p.id)
  }
  for (const { a, b, yA, yB, length } of roads) {
    const from = yA ? upper(a, yA) : sidewalk.get(String(a.id))
    if (!from || from.shared || (!yA && ground.at(a.x, a.z))) continue
    const to = upper(b, yB)
    from.near.push({ to, length })
    to.near.push({ to: from, length })
    if (!a.door) continue
    const inside = { x: a.x + (a.x - b.x) / length, y: yA, z: a.z + (a.z - b.z) / length }
    doors.push({
      node: from,
      inside,
      wall: from,
      uses: ['home', 'work'],
      size: 220,
      exit: { to: from, length: 1, points: measure([inside, from]) },
      entry: { from, length: 1, points: measure([from, inside]) },
    })
  }
}

function network(roads, edges, buildings, ground, metro, stops) {
  const signals = edges.filter((e) => e.signal)
  const paved = pavement(pathways(roads, stops), ground)
  const doors = attachDoors(paved, buildings, ground)
  const access = roads.filter((r) => r.stationAccess)
  if (access.length) connectStations(access, paved, doors, ground)
  const nodes = paved.filter((n) => !n.shared)
  const gates = new Map()
  nodes.forEach((n, i) => (n.id = i))
  for (const n of nodes) {
    for (const { to, length, shared } of n.near)
      if (!shared) {
        const stairs = (n.y ?? 0) !== (to.y ?? 0)
        n.links.push({ from: n, to, length, stairs, points: measure([n, to]) })
      }
    if (!n.near.some((e) => e.shared)) continue
    for (const { to, points, length } of crossings(n)) {
      // Skip a detour through traffic that ends near its start.
      if (Math.hypot(to.x - n.x, to.z - n.z) < length * 0.6) continue
      const track = measure(points)
      const samples = everyMetre(track)
      const rail = metro?.over(samples)
      const road = !rail || samples.some(({ x, z }) => ground.at(x, z, SHARED) === 1)
      const signal = road && signalFor(track, signals)
      const id = Math.min(n.id, to.id) + '/' + Math.max(n.id, to.id)
      if (!gates.has(id)) gates.set(id, { join: 0, next: 0 })
      n.links.push({
        from: n,
        to,
        length: track.at(-1).d,
        points: track,
        rects: footprints(track),
        road,
        signal,
        rail,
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
    // A clipped deck without a walkable landing cannot serve a station.
    if (group.every((n) => n.y)) continue
    const links = group.flatMap((n) => n.links)
    if (links.reduce((sum, l) => sum + (l.rects ? 0 : l.length), 0) > 80) kept.push(...links)
  }
  const used = [...new Set(kept.map((l) => l.from))]
  used.forEach((n, i) => Object.assign(n, { id: i, into: [] }))
  for (const link of kept) {
    // Prefer a longer way on the pavement to a wait at the curb.
    link.cost = link.length * (link.stairs ? 1.5 : 1) + (link.signal ? 20 : link.rects ? 12 : 0)
    link.to.into.push(link)
  }
  return { links: kept, nodes: used, doors: doors.filter(({ node }) => used[node.id] === node) }
}

// Metres between two people in a group.
const gap = 0.8
const maxPeople = 240
const passingSide = 0.46

// Compare nearby walkers before anyone moves. Oncoming walkers keep to their
// own side. A faster walker uses the other side to pass when it is free.
function encounter(a, b) {
  const x = b.x - a.x,
    z = b.z - a.z
  const ahead = x * a.dx + z * a.dz
  const across = z * a.dx - x * a.dz
  if (Math.abs(across) > 1.2) return
  const alignment = a.dx * b.dx + a.dz * b.dz
  const party = a.w.party
  if (alignment < -0.7 && ahead > -1) {
    a.keep = true
  } else if (alignment > 0.7 && Math.abs(ahead) < 2) {
    // Finish a pass before drifting back, even if another walker appears.
    if (Math.abs(ahead) < (a.nearest ?? gap)) {
      a.nearest = Math.abs(ahead)
      // Break a tie consistently if two paths join at the same point.
      a.lane = Math.abs(across) > 0.02 ? -Math.sign(across) : a.w.style < b.w.style ? -1 : 1
    }
    if (party.speed > b.w.party.speed && ahead > -1) a.pass = true
    else a.keep = true
  }
  // Allow the other person room to clear the path before walking forward.
  // A party already holding a crossing must finish at its reserved pace.
  if (ahead <= 0 || ahead > 1.3 || party.claims.length || party.link.rects) return
  // Use the same longitudinal order on both sides of a bend. Otherwise
  // each walker can appear slightly ahead of the other and both stop.
  if (alignment > 0.7 && ahead + x * b.dx + z * b.dz <= 0) return
  if (alignment < -0.7 && Math.abs(across) >= 0.75) return
  if (alignment <= 0.7 && !b.w.party.wait && party.walked >= b.w.walked) return
  if (a.w.lag) return
  const room = gap * gap - across * across
  if (room > 0) {
    const free = Math.max(0, ahead - Math.sqrt(room))
    if (free < party.step) {
      // A group can straddle a bend. Don't let two leaders wait
      // indefinitely for each other's tail to clear the corner.
      for (let p = b.w.party; p; p = p.yieldTo) if (p === party) return
      party.yieldTo = b.w.party
      party.step = free
    }
  }
}

export class Walkers {
  constructor({
    roads,
    edges,
    sim,
    metro,
    pedestrianClosure,
    buildings = [],
    cx = 0,
    cz = 0,
    seed = 721,
    regionCodes,
    plan = activity(9, false),
    density = 1,
    pets = true,
  }) {
    this.random = rng(seed)
    this.skinWeights = skinWeightsFor(regionCodes)
    this.mix = mixFor(regionCodes)
    this.sim = sim
    this.plan = plan
    this.density = density
    this.pets = pets
    const ground = new Ground(cx, cz)
    this.ground = ground
    for (const b of buildings) {
      if (b.piers) for (const pier of b.piers) ground.build(pier)
      else ground.build(b.path)
    }
    for (const { a, b, width, length, ...r } of roads) {
      if (!r.modes || !low(r)) continue
      const c = (b.x - a.x) / length,
        s = (b.z - a.z) / length
      const box = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, c, s, h: length / 2, w: width / 2 + 2 }
      if (r.highway) ground.sweep(box, CLOSED)
      // Keep even streets without a through route separate from pavement.
      else ground.sweep({ ...box, w: width / 2 - clearance })
    }
    const covered = new Set()
    for (const route of sim.paths)
      for (const kind of (route.kinds ??= routeKinds(route)))
        for (const { points } of sim.tracksFor(route, kind)) {
          if (covered.has(points)) continue
          covered.add(points)
          for (let i = 0; i < points.length - 1; i++) {
            const rect = (points[i].rect ??= swept(points[i], points[i + 1], kind))
            // Only approaching grade puts a bridge or tunnel in conflict with walkers.
            if (rect.y < 2.2 && rect.top > -2.2) ground.sweep(rect)
          }
        }
    for (const box of metro?.footprints() ?? []) ground.sweep(box, RAIL)
    if (pedestrianClosure) ground.sweep(pedestrianClosure, CLOSED)
    const stops = sim.busStops?.filter((stop) => stop.route) ?? []
    Object.assign(this, network(roads, edges, buildings, ground, metro, stops))
    sim.taxiStops = this.doors.length
      ? taxiStops(
          this.doors.filter((door) => !door.node.y),
          sim.side,
          (x, z) => ground.at(x, z, RAIL),
        )
      : null
    this.places = new Map()
    for (const door of this.doors) {
      // Prefer places close to the pin, where people can be seen.
      const distance = Math.hypot(door.inside.x - cx, door.inside.z - cz)
      door.size /= 1 + (distance / 150) ** 2
      for (const use of door.uses) {
        if (!this.places.has(use)) this.places.set(use, [])
        this.places.get(use).push(door)
      }
    }
    this.ways = new Map()
    this.paved = this.links.reduce((sum, l) => sum + (!l.rects && l.length > 1 ? l.length : 0), 0)
    this.reset()
    sim.walkers = this
  }

  // Start at doors even during the initial warm-up. Traffic resets first,
  // dropping any remaining crossing claims from the old scene.
  reset() {
    this.parties = []
    this.people = []
    this.due = 0
    this.requests = new Map()
    for (const { gate } of this.links) if (gate) gate.join = gate.next = gate.retry = -Infinity
    const target = this.target()
    for (let tries = 0; this.people.length < target && tries < 3 * maxPeople; tries++) this.start()
  }

  target() {
    const { paved, doors, plan } = this
    const largest = Math.min(maxPeople, Math.round(paved / 60), doors.length * 8)
    return Math.round(largest * plan.crowd * this.density)
  }

  add(link, { d = 0, role, size = 1 } = {}) {
    const party = {
      walker: true,
      link,
      d,
      walked: d, // Keep the walk cycle continuous when d resets at a junction.
      speed: 1.1 + this.random() * 0.5,
      trail: [],
      tail: (size - 1) * gap,
      spread: size > 1 ? 1 : 0,
      claims: [],
      version: 0,
      wait: 0,
      patience: 16 + this.random() * 14,
      crossing: false,
      talk: this.random() * 1000, // Each group is at another point of another joke.
    }
    party.members = Array.from({ length: size }, (_, i) => ({
      party,
      role,
      // Members of a group walk behind each other on alternate sides.
      drift: size > 1 ? (i % 2 ? -0.2 : 0.2) : this.random() * 0.4 - 0.2,
      speed: party.speed,
      style: Math.floor(this.random() * 2 ** 32),
      mix: this.mix,
      skin: skinTone(this.skinWeights, this.random()),
    }))
    this.parties.push(party)
    this.people.push(...party.members)
    this.pose(party)
    return party
  }

  // Pick a place by its size. Maps miss many small shops and offices, so where the
  // map shows only a few, people also go to other buildings.
  door(use) {
    const known = this.places.get(use) ?? []
    const list = use === 'school' || this.random() < known.length / 4 ? known : this.doors
    let pick = this.random() * list.reduce((sum, door) => sum + door.size, 0)
    return list.find((door) => (pick -= door.size) <= 0) ?? list[0]
  }

  way(node) {
    if (!this.ways.has(node)) this.ways.set(node, wayTo(node, this.nodes.length))
    return this.ways.get(node)
  }

  // A trip always starts inside a building connected to the pavement.
  start() {
    if (!this.doors.length) return
    const options = Object.entries(this.plan.trips).filter(([name]) =>
      [trips[name].from, trips[name].to].every((use) => use !== 'school' || this.places.has(use)),
    )
    if (!this.links.length || !options.length) return
    const { role, from, to } = trips[weighted(Object.fromEntries(options), this.random())]
    const size = role === 'student' ? [1, 2, 2, 2, 3, 3, 3][Math.floor(this.random() * 7)] : 1
    if (this.people.length + size > maxPeople) return
    for (let tries = 0; tries < 30; tries++) {
      const a = this.door(from ?? 'home')
      if (!to) {
        const party = this.add(a.exit, { role, size })
        party.home = a
        party.stroll = 60 + this.random() * 240
        // Only casual morning strolls. The coat and the decision to bring
        // a dog use the owner's style, leaving the trip random stream alone.
        const [owner] = party.members
        const { hour } = this.plan
        if (this.pets && hour >= 6 && hour < 12 && owner.style % 3 === 0) {
          party.tail = 1.25
          party.spread = 1
          owner.dog = { party, drift: -0.2, style: owner.style }
          this.pose(party)
        }
        return party
      }
      const b = this.door(to)
      const length = this.way(b.node)[a.node.id]
      if (a === b || !(length > 40 && length < 900)) continue
      const party = this.add(a.exit, { role, size })
      party.goal = b
      return party
    }
  }

  // Take the next link after the end of this one.
  leave(party) {
    const { link, trail } = party
    trail.unshift(link)
    let length = 0
    const kept = trail.findIndex((l) => (length += l.length) > 2 * gap)
    if (kept >= 0) trail.length = kept + 1
    party.crossing = false
    this.choose(party, link.to)
  }

  choose(party, node) {
    const last = party.trail[0] ?? party.link
    const { goal, refused } = party
    party.d = party.wait = 0
    if (goal?.node === node) {
      party.link = goal.entry
      return
    }
    const cost = goal && this.way(goal.node)
    const home = !goal && party.home && this.way(party.home.node)
    const { points } = last
    const a = points.at(-2),
      b = points.at(-1)
    const heading = Math.atan2(b.z - a.z, b.x - a.x)
    let best,
      score = -Infinity
    for (const link of node.links) {
      // Some crossings are only connected in one direction. A stroll
      // must stay on paths from which the starting door is reachable.
      if (home && !Number.isFinite(home[link.to.id])) continue
      const [p, q] = link.points
      const ahead = Math.cos(Math.atan2(q.z - p.z, q.x - p.x) - heading)
      const value = goal
        ? -link.cost - cost[link.to.id] - (link === refused ? 150 : 0)
        : this.random() + ahead * 0.5 - (link === refused ? 4 : 0) - (link.to === last.from ? 3 : 0)
      if (value > score || !best) {
        score = value
        best = link
      }
    }
    if (!best && home) {
      party.goal = party.home
      party.stroll = null
      best = party.home.entry
    }
    // After a detour, the crossing is an option again.
    if (goal && best !== refused) party.refused = null
    party.link = best
  }

  // Both curbs share a window for joining the same group, then a vehicle turn.
  enter(party) {
    const { signal, rail, road, gate, rects, length } = party.link
    const { time } = this.sim
    const joining = time <= gate.join
    if (!joining && time < gate.next) return false
    // After the leader reaches the curb the last member walks at normal pace.
    const tail = party.tail
    const needed = (length / 1.35 + tail + 0.4) / party.speed
    if (signal) {
      const left = phaseTime - ((time + signal.signal.offset) % phaseTime)
      if (green(signal, time) || left < needed) return false
      if (!this.sim.stoppedAt(signal)) return false
    } else if (road && !joining) {
      // Gather briefly and yield to approaching traffic. After eight seconds
      // take the first safe opening, even if another vehicle is on its way.
      if (party.wait < 1.5) return false
      if (party.wait < 8 && this.sim.space.approaching(rects, Math.min(5, needed))) return false
    }
    if (rail && closed(rail, time, needed + 2)) return false
    if (!this.sim.space.cross(party, rects)) {
      if (road && !signal && !joining && party.wait >= 8 && time >= gate.retry) {
        const request = this.sim.space.requestGap(rects)
        this.requests.set(gate, { request, until: time + 3 })
        gate.retry = time + 8
      }
      return false
    }
    this.releaseRequest(gate)
    if (!joining) gate.join = time + 3
    gate.next = Math.max(gate.next, time + needed + 5)
    return true
  }

  releaseRequest(gate) {
    const pending = this.requests.get(gate)
    if (!pending) return
    this.sim.space.release(pending.request, Infinity)
    pending.request.version++
    this.requests.delete(gate)
  }

  // Pick a solo walker with a short, clear walk to the shelter. Never
  // start an unreserved crossing or take someone out of a group.
  toBus(platform, seconds = Infinity) {
    if (!this.density || this.ground.at(platform.x, platform.z)) return
    let nearest = 24,
      selected
    for (const w of this.people) {
      const { party } = w
      if (
        w.platform ||
        w.dog ||
        party.members.length > 1 ||
        party.claims.length ||
        party.link.rects ||
        party.link.stairs
      )
        continue
      const p = this.position(w)
      const distance = Math.hypot(platform.x - p.x, platform.z - p.z)
      if (p.y || distance >= nearest || distance > w.speed * seconds) continue
      if (!this.ground.clearWalk(p, platform, distance)) continue
      nearest = distance
      selected = w
    }
    if (!selected) return
    Object.assign(selected, this.position(selected), { platform, wait: false })
    platform.waiting = selected
    return selected
  }

  // Keep the original trip paused. If the pickup is cancelled, retrace
  // the same clear path and resume the walk where it left off.
  walkToBus(w, dt) {
    const approaching = w.platform.waiting === w
    const target = approaching ? w.platform : this.locate(w)
    const dx = target.x - w.x,
      dz = target.z - w.z
    const distance = Math.hypot(dx, dz)
    const step = Math.min(distance, dt * w.speed)
    w.party.walked += step
    w.walked = w.party.walked
    w.wait = step === distance
    if (!w.wait) {
      w.x += (dx * step) / distance
      w.z += (dz * step) / distance
      w.angle = Math.atan2(dz, dx)
    } else if (approaching) {
      w.x = target.x
      w.z = target.z
      w.angle = target.angle - (this.sim.side * Math.PI) / 2
    } else w.platform = null
  }

  step(dt) {
    if (!this.density) return
    for (const [gate, { until }] of this.requests)
      if (this.sim.time >= until) this.releaseRequest(gate)
    this.due -= dt
    if (this.due <= 0) {
      this.due = 0.4
      const target = this.target()
      if (this.people.length < target) this.start()
    }
    this.avoid(dt)
    for (const party of [...this.parties]) this.move(party, dt)
  }

  avoid(dt) {
    const side = this.sim.side ?? 1
    const nearby = []
    const exits = new Set()
    for (const party of this.parties) {
      party.yieldTo = null
      if (party.members[0].platform) continue
      party.step = dt * party.speed * (party.link.stairs ? 0.65 : 1)
      // Stagger departures when several trips start behind the same door.
      if (!party.link.from && party.d < party.tail + gap) {
        if (exits.has(party.link)) {
          party.step = 0
          continue
        }
        exits.add(party.link)
      }
      for (const w of party.members) {
        nearby.push(this.locate(w))
        if (w.dog) nearby.push(this.locate(w.dog))
      }
    }
    nearby.sort((a, b) => a.x - b.x)
    for (let i = 0; i < nearby.length; i++) {
      const a = nearby[i]
      for (let j = i + 1; j < nearby.length; j++) {
        const b = nearby[j]
        if (b.x - a.x > 3.4) break
        if (Math.abs(b.z - a.z) > 3.4 || Math.abs(b.y - a.y) > 2 || a.w.party === b.w.party)
          continue
        encounter(a, b)
        encounter(b, a)
      }
      const { w } = a
      const lane = a.lane ?? (a.keep ? side : a.pass ? -side : 0)
      const target = lane ? lane * passingSide : w.drift
      const offset = w.offset ?? w.drift
      w.offset = offset + Math.max(-dt, Math.min(dt, target - offset))
    }
  }

  remove(party) {
    if (!party) return
    this.sim.space.release(party, Infinity)
    party.version++
    this.parties = this.parties.filter((p) => p !== party)
    this.people = this.people.filter((w) => w.party !== party)
  }

  move(party, dt) {
    if (party.members[0].platform) return this.walkToBus(party.members[0], dt)
    const tail = party.tail
    const pace = party.step
    let closing = false
    if (party.stroll != null) this.tire(party, dt)
    if (party.link.rects && !party.crossing) {
      party.crossing = this.enter(party)
      if (!party.crossing) {
        party.wait += dt
        // Close up, so that nobody stands on the crossing behind.
        closing = party.claims.length > 0 && party.spread > 0
        if (party.wait > party.patience) {
          party.refused = party.link
          this.choose(party, party.link.from)
        }
      }
    }
    if (party.link === party.goal?.entry && party.d >= party.link.length) {
      // The last person must be inside before the group is gone.
      if (!party.spread) return this.remove(party)
      closing = true
    } else if (party.crossing || !party.link.rects) {
      party.wait = 0
      const step = pace * (party.crossing ? 1.35 : 1)
      party.d += step
      party.walked += step
      if (tail) party.spread = Math.min(1, party.spread + (0.4 * step) / tail)
      while (party.d >= party.link.length && party.link !== party.goal?.entry) {
        const extra = party.d - party.link.length
        this.leave(party)
        if (party.link.rects) {
          // Stop at the edge of a crossing.
          party.walked -= extra
          break
        }
        party.d = extra
      }
    }
    if (closing) party.spread = Math.max(0, party.spread - pace / tail)
    const held = party.claims.length
    this.sim.space.release(party, party.walked - tail * party.spread)
    if (held !== party.claims.length) party.version++
    this.pose(party, closing)
  }

  // Finish a stroll by returning to the same building, even on a block
  // with only one reachable door.
  tire(party, dt) {
    party.stroll -= dt
    if (party.stroll > 0 || party.link.rects) return
    party.goal = party.home
    party.stroll = null
  }

  // Figures read these values from each person.
  pose(party, closing) {
    party.members.forEach((w, i) => {
      w.lag = i * gap * party.spread
      w.walked = party.walked - w.lag
      w.wait = closing && i ? 0 : party.step === 0 ? 1 : party.wait
      if (w.dog) {
        w.dog.lag = party.tail * party.spread
        w.dog.walked = party.walked - w.dog.lag
        w.dog.wait = closing ? 0 : w.wait
      }
    })
  }

  locate(w) {
    const { party, lag } = w
    let drift = w.offset ?? w.drift
    let { link } = party
    let d = party.d - lag
    for (const last of party.trail) {
      if (d >= 0) break
      link = last
      d += link.length
    }
    // Keep the original clearance on reserved crossings and at walls.
    if (link.rects) drift = w.drift
    // Line up with the doorway, including group members still indoors.
    if (!link.from) drift *= Math.min(1, Math.max(0, d))
    if (!link.to) drift *= Math.min(1, Math.max(0, link.length - d))
    const { points } = link
    let i = 1
    while (i < points.length - 1 && points[i].d < d) i++
    const a = points[i - 1],
      b = points[i]
    const length = b.d - a.d || 1
    const t = Math.max(0, Math.min(1, (d - a.d) / length))
    const dx = (b.x - a.x) / length,
      dz = (b.z - a.z) / length
    const x = a.x + (b.x - a.x) * t,
      z = a.z + (b.z - a.z) * t
    const y = (a.y ?? 0) * (1 - t) + (b.y ?? 0) * t
    if (!y && Math.abs(drift) > 0.2) {
      const sign = Math.sign(drift)
      const clear = (d) => !this.ground.at(x - dz * d * sign, z + dx * d * sign)
      if (!clear(drift * sign)) drift = sign * 0.2
      else if (!clear(-passingSide) && clear(0.66))
        drift = sign * Math.min(0.66, Math.abs(drift) * 1.5)
    }
    return { w, y, x: x - dz * drift, z: z + dx * drift, dx, dz }
  }

  position(w) {
    if (w.platform) return w
    const { x, y, z, dx, dz } = this.locate(w)
    return { x, y, z, angle: Math.atan2(dz, dx) }
  }
}
