import { boundary, levelHeight } from './map.js'

const dot = (a, b) => a.dx * b.dx + a.dz * b.dz
export function turn(a, b) {
  if (!b || dot(a, b) > 0.82) return 'through'
  return a.dx * b.dz - a.dz * b.dx > 0 ? 'right' : 'left'
}

// Group mapped stop lines on separate carriageways into a single phase clock.
function coordinateSignals(edges) {
  const groups = []
  for (const e of edges
    .filter((e) => e.b.tag === 'traffic_signals')
    .sort((a, b) => b.priority - a.priority)) {
    let group = groups.find((g) => Math.hypot(e.b.x - g.x, e.b.z - g.z) < 52)
    if (!group) {
      group = { x: e.b.x, z: e.b.z, axis: e, offset: groups.length * 5 }
      groups.push(group)
    }
    e.signal = group
    e.phase =
      Math.abs(dot(e, group.axis)) > Math.SQRT1_2 ===
      Math.abs(group.axis.dx) >= Math.abs(group.axis.dz)
        ? 0
        : 1
  }
}
export const phaseTime = 30
export function green(edge, time) {
  return !edge.signal || Math.floor((time + edge.signal.offset) / phaseTime) % 2 === edge.phase
}

// Crossings hold the timetable of the trains at each road node on a track.
export function graph(roads, turns = [], crossings = new Map()) {
  const nodes = new Map(),
    edges = []
  function node(p) {
    if (!nodes.has(p.id))
      nodes.set(p.id, { ...p, out: [], neighbors: new Set(), rules: [], radius: 0 })
    return nodes.get(p.id)
  }
  function connect(a, b, r, dir, reverse = false) {
    const count = dir?.count ?? 1
    const baseY = (r.level || 0) * levelHeight
    const yA = reverse ? (r.yB ?? baseY) : (r.yA ?? baseY)
    const yB = reverse ? (r.yA ?? baseY) : (r.yB ?? baseY)
    const edge = {
      a,
      b,
      way: r.way,
      modes: r.modes,
      major: r.major,
      level: r.level || 0,
      yA,
      yB,
      priority: r.base ?? 6,
      one: r.one,
      post: r.width / 2 + 0.6,
      count,
      width: r.width,
      laneWidth: r.width / (r.one ? count : Math.max(2, r.lanes || 2)),
      limit: dir?.limit ?? 12,
      arrows: dir?.arrows,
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
    a.radius = Math.max(a.radius, r.width / 2)
    b.radius = Math.max(b.radius, r.width / 2)
    connect(a, b, r, r.forward, false)
    if (!r.one) connect(b, a, r, r.backward, true)
  }
  const chains = turns.filter((t) => Array.isArray(t[1]))
  for (const rule of turns) nodes.get(rule[1])?.rules.push(rule)
  for (const e of edges) {
    const rail = crossings.get(e.b.id)
    if (rail && Math.abs(rail.y - e.yB) < 1) e.rail = rail
    e.junction =
      e.b.neighbors.size > 2 ||
      !!e.rail ||
      ['traffic_signals', 'stop', 'give_way'].includes(e.b.tag)
    e.chains = chains.filter((t) => t[1].includes(e.way))
    e.next = e.b.out.filter(
      (f) =>
        f.b !== e.a &&
        e.b.rules.every(([from, , to, kind]) => {
          if (from !== e.way) return true
          if (kind === 'no_u_turn' && from === to) return true
          return kind.startsWith('only_') ? f.way === to : f.way !== to
        }),
    )
    // The entry to an only_* chain is already mandatory. Earlier junctions
    // on the same approach way are unrestricted until it meets the first via.
    for (const [from, via, , kind] of chains) {
      if (from === e.way && kind.startsWith('only_') && e.next.some((f) => f.way === via[0]))
        e.next = e.next.filter((f) => f.way === via[0])
    }
  }
  coordinateSignals(edges)
  return edges
}

export function allowedTurn(path, f) {
  const e = path.at(-1)
  if (!e.next.includes(f)) return false
  if (e.way === f.way || !e.chains.length) return true
  for (const [from, via, to, kind] of e.chains) {
    let k = via.lastIndexOf(e.way),
      i = path.length - 1
    while (k >= 0 && i >= 0 && path[i].way === via[k]) {
      while (i >= 0 && path[i].way === via[k]) i--
      k--
    }
    if (k >= 0 || path[i]?.way !== from) continue
    const next = via[via.indexOf(e.way) + 1] ?? to
    if (kind.startsWith('only_') ? f.way !== next : next === to && f.way === to) return false
  }
  return true
}

export function routes(edges, x, z, random) {
  const dist = (p) => Math.max(Math.abs(p.x - x), Math.abs(p.z - z))
  const starts = edges.filter((e) => dist(e.a) >= boundary && dist(e.b) < boundary)
  const paths = []
  for (const start of starts) {
    for (let i = 0; i < (start.major ? 14 : 4); i++) {
      const seen = new Set([start.a]),
        path = []
      let budget = 600
      function visit(e, modes, near, length = 0) {
        length += e.length
        if (--budget <= 0 || !modes || seen.has(e.b) || path.length > 350 || length > 1350)
          return false
        path.push(e)
        seen.add(e.b)
        near = Math.min(near, dist(e.b))
        if (dist(e.b) >= boundary) {
          if (near < 245 && Math.hypot(e.b.x - start.a.x, e.b.z - start.a.z) > length * 0.45) {
            paths.push({ path, modes, near, variant: i })
            return true
          }
        } else {
          const options = e.next
            .filter((f) => allowedTurn(path, f))
            .map((f) => [f, random() * 1.35 + dot(e, f) * 0.85 + Number(f.major) * 0.45])
          options.sort((a, b) => b[1] - a[1])
          for (const [f] of options) if (visit(f, modes & f.modes, near, length)) return true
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
