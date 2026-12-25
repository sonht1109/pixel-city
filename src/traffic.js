import { rng } from './map.js'

export function graph(roads, turns = []) {
  const nodes = new Map(),
    edges = []
  function node(p) {
    if (!nodes.has(p.id)) nodes.set(p.id, { ...p, out: [], neighbors: new Set(), rules: [] })
    return nodes.get(p.id)
  }
  function connect(a, b, r) {
    const edge = {
      a,
      b,
      way: r.way,
      modes: r.modes,
      major: r.major,
      level: r.level,
      post: r.width / 2 + 0.6,
      offset: r.one ? 0 : Math.min(2, r.width / 4),
      length: r.length,
      dx: (b.x - a.x) / r.length,
      dz: (b.z - a.z) / r.length,
    }
    a.out.push(edge)
    edges.push(edge)
  }
  for (const r of roads) {
    if (!r.modes) continue
    const a = node(r.a),
      b = node(r.b)
    a.neighbors.add(b.id)
    b.neighbors.add(a.id)
    connect(a, b, r)
    if (!r.one) connect(b, a, r)
  }
  for (const rule of turns) nodes.get(rule[1])?.rules.push(rule)
  for (const e of edges) {
    e.junction = e.b.neighbors.size > 2 || e.b.tag === 'traffic_signals'
    e.next = e.b.out.filter(
      (f) =>
        f.b !== e.a &&
        e.b.rules.every(([from, , to, kind]) => {
          if (from !== e.way || kind === 'no_u_turn') return true
          return kind.startsWith('only_') ? f.way === to : f.way !== to
        }),
    )
  }
  return edges
}

const dot = (e, f) => e.dx * f.dx + e.dz * f.dz
export function routes(edges, x, z, random) {
  const dist = (p) => Math.max(Math.abs(p.x - x), Math.abs(p.z - z))
  const starts = edges.filter((e) => dist(e.a) >= 330 && dist(e.b) < 330)
  const paths = []
  // Search from the edge of the buffer, with a preference for through trips.
  for (const start of starts) {
    for (let i = 0; i < (start.major ? 14 : 4); i++) {
      const seen = new Set([start.a]),
        path = []
      let budget = 400
      function visit(e, modes, near) {
        if (--budget <= 0 || !modes || seen.has(e.b) || path.length > 350) return false
        path.push(e)
        seen.add(e.b)
        near = Math.min(near, dist(e.b))
        if (dist(e.b) >= 330) {
          if (near < 245) {
            paths.push({ path, modes, near })
            return true
          }
        } else {
          const options = e.next.map((f) => [
            f,
            random() * 1.5 + dot(e, f) * 0.7 + Number(f.major) * 0.35,
          ])
          options.sort((a, b) => b[1] - a[1])
          for (const [f] of options) if (visit(f, modes & f.modes, near)) return true
        }
        path.pop()
        seen.delete(e.b)
        return false
      }
      visit(start, start.modes, Infinity)
    }
  }
  return paths
}

export function green(edge, time) {
  return (
    edge.b.tag !== 'traffic_signals' || time % 24 < 12 === Math.abs(edge.dx) >= Math.abs(edge.dz)
  )
}

export class Traffic {
  constructor(edges, x = 0, z = 0, left = false, seed = 721) {
    this.random = rng(seed)
    this.side = left ? -1 : 1
    this.paths = routes(edges, x, z, this.random)
    this.cars = []
    this.locks = new Map()
    this.time = this.arrivals = 0
  }

  spawn({ path, modes }) {
    if (this.cars.some((v) => v.path[v.index] === path[0] && v.s < 9)) return
    const bike = modes === 2 || (modes === 3 && this.random() < 0.32)
    const v = {
      path,
      index: 0,
      s: 0,
      speed: 6,
      max: 8 + this.random() * 4,
      bike,
      half: bike ? 1.2 : 2.25,
      color: Math.floor(this.random() * 8),
    }
    this.cars.push(v)
    return v
  }

  step(dt, demand) {
    this.time += dt
    if (this.paths.length && demand > 0 && this.cars.length < 350) {
      this.arrivals += dt * (0.12 + Math.pow(demand / 100, 1.65) * 4.8)
      while (this.arrivals >= 1) {
        this.spawn(this.paths[Math.floor(this.random() * this.paths.length)])
        this.arrivals--
      }
    }
    const lanes = new Map()
    for (const v of this.cars) {
      // Keep the rear on the previous edge until it has cleared the stop line.
      let s = v.s
      for (let i = v.index; i >= 0; i--) {
        const edge = v.path[i]
        if (!lanes.has(edge)) lanes.set(edge, [])
        lanes.get(edge).push({ s, v })
        if (s > v.half + 5 || i === 0) break
        s += v.path[i - 1].length
      }
    }
    for (const [node, lock] of this.locks) if (lock.remaining <= 0) this.locks.delete(node)
    for (const v of this.cars) {
      let gap = Infinity,
        distance = -v.s,
        target = v.max
      for (let i = v.index; i < v.path.length && distance < 35; i++) {
        const edge = v.path[i]
        for (const other of lanes.get(edge) || []) {
          const ahead = distance + other.s
          if (other.v !== v && ahead > 0) gap = Math.min(gap, ahead - other.v.half - v.half - 1.4)
        }
        distance += edge.length
        const exit = v.path[i + 1]
        if (!exit || distance > 35) break
        if (dot(edge, exit) < 0.75 && distance < 12) target = Math.min(target, 5)
        if (!edge.junction) continue
        if (this.locks.get(edge.b)?.owner === v) continue
        const line = distance - v.half - 3
        // A short link can't store a stopped vehicle. Claim both ends together
        // so opposite approaches never hold one junction while awaiting the other.
        const group = []
        let clear = true,
          room = 0,
          crossing = 0
        for (let j = i; j < v.path.length - 1 && room - crossing < 2 * v.half + 6; j++) {
          const through = v.path[j],
            out = v.path[j + 1]
          if (through.junction) {
            const lock = this.locks.get(through.b)
            if ((lock && lock.owner !== v) || !green(through, this.time)) {
              clear = false
              break
            }
            crossing = room
            group.push([through.b, distance + room + v.half + 3])
          }
          if (
            lanes
              .get(out)
              ?.some((o) => o.v !== v && room - crossing + o.s - o.v.half < 2 * v.half + 5)
          ) {
            clear = false
            break
          }
          room += out.length
        }
        if (!clear) {
          gap = Math.min(gap, line)
          break
        }
        if (line <= Math.max(1, v.speed * dt) && gap >= line) {
          for (const [node, remaining] of group) this.locks.set(node, { owner: v, remaining })
        }
      }
      v.speed = Math.min(v.speed + dt * 3.4, target, Math.sqrt(8 * Math.max(0, gap)))
      const moved = Math.max(0, Math.min(gap, v.speed * dt))
      v.s += moved
      for (const lock of this.locks.values()) if (lock.owner === v) lock.remaining -= moved
      while (v.index < v.path.length && v.s >= v.path[v.index].length) {
        v.s -= v.path[v.index++].length
      }
    }
    this.cars = this.cars.filter((v) => v.index < v.path.length)
    for (const [key, l] of this.locks)
      if (l.owner.index === l.owner.path.length) this.locks.delete(key)
  }

  position(v) {
    const { path, index: i, s } = v,
      e = path[i]
    // Average the lane offsets on both sides of the node for continuous bends.
    const before = path[i - 1] || e,
      after = path[i + 1] || e
    const u = Math.max(0, 1 - s / Math.min(5, e.length / 2)) * 0.5
    const w = Math.max(0, 1 - (e.length - s) / Math.min(5, e.length / 2)) * 0.5
    const offset = (k) =>
      this.side *
      (before[k] * before.offset * u + e[k] * e.offset * (1 - u - w) + after[k] * after.offset * w)
    return {
      x: e.a.x + e.dx * s - offset('dz'),
      z: e.a.z + e.dz * s + offset('dx'),
      y: e.level * 0.55,
      angle: Math.atan2(
        e.dz * (1 - u - w) + before.dz * u + after.dz * w,
        e.dx * (1 - u - w) + before.dx * u + after.dx * w,
      ),
    }
  }
}
