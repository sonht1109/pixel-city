import { panLimit } from './map.js'
import { cellAt } from './occupancy.js'
import { CAR } from './vehicles.js'

// A compact side loader fits the same lanes and swept body as a car.
// Look for a straight stop with its hopper beside the bin on the curb side.
function stopsAlong(track, path, byWay, { side, x, z }) {
  const { points, starts, lanes } = track
  const stops = []
  let edge = 0
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    if (p.gate) {
      i = p.end - 1
      continue
    }
    if (p.y || Math.abs(p.delta) > 0.05 || p.d < 8 || track.total - p.d < 8) continue
    while (p.d >= starts[edge + 1]) edge++
    const road = path[edge]
    const bins = byWay.get(road.way)
    if (!bins || road.level || road.yA || road.yB) continue
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle)
    for (const bin of bins) {
      const dx = bin.x - p.x,
        dz = bin.z - p.z
      const along = dx * c + dz * s,
        across = dz * c - dx * s
      if (along < -2.35 || along > 0 || Math.abs(across) < 2.35 || Math.abs(across) > 5) continue
      const curb = Math.sign(across)
      if ((!road.one && curb !== side) || lanes[edge].lane !== (curb > 0 ? road.count - 1 : 0))
        continue
      if (p.d - (stops.at(-1)?.d ?? -Infinity) < 8) continue
      const near = Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) <= panLimit
      stops.push({ point: i, d: p.d, bin, along, across, near })
    }
  }
  return stops
}

// Prefer runs near the pin. Pick a different stretch of up to five stops
// each night, without adding every possible truck trip to the road graph.
export function collectionRun(sim, random = Math.random) {
  const byWay = new Map()
  for (const bin of sim.bins) {
    if (bin.way == null) continue
    if (!byWay.has(bin.way)) byWay.set(bin.way, [])
    byWay.get(bin.way).push(bin)
  }
  const seen = new Set()
  let best,
    total = 0
  for (const route of sim.paths) {
    if (!(route.modes & 1) || !route.path.some((e) => byWay.has(e.way))) continue
    for (const alternate of [false, true]) {
      const track = sim.track(route, CAR, alternate)
      if (seen.has(track)) continue
      seen.add(track)
      const stops = stopsAlong(track, route.path, byWay, sim)
      for (const [i, { near }] of stops.entries()) {
        // Prefer a first stop the camera can reach. Weight longer runs more heavily.
        if (best?.stops[0].near && !near) continue
        if (near && !best?.stops[0].near) total = 0
        const weight = Math.min(5, stops.length - i)
        total += weight
        if (random() * total < weight)
          best = { path: route.path, track, stops: stops.slice(i, i + 5) }
      }
    }
  }
  return best
}

// Reserve the strip between the passenger step and bin before the worker
// gets out. A blocked curb can be skipped without holding up the route.
export function collect(space, truck, stop, dt) {
  const { across, bin, point } = stop
  if (!stop.worker) {
    const p = truck.track.points[point]
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle)
    const mid = (across + Math.sign(across)) / 2
    const x = p.x - s * mid,
      z = p.z + c * mid
    const rect = { x, z, c, s, y: 0, h: 2.75, w: Math.abs(mid) - 0.9, cell: cellAt(x, z) }
    if (space.holder(rect, truck)) {
      truck.stops.shift()
      return
    }
    stop.worker = { walker: true, claims: [], version: 0 }
    space.claim(stop.worker, rect, Infinity)
    stop.elapsed = 0
    truck.speed = 0
  }
  stop.elapsed += dt
  if (stop.elapsed >= 3.5) bin.empty = true
  if (stop.elapsed >= 9) {
    space.release(stop.worker, Infinity)
    stop.worker.version++
    truck.stops.shift()
  }
}

// Walk from cab to bin, lift a sack, bring it to the hopper and climb back in.
// Coordinates here are relative to the stopped truck, facing +X.
export function collector(truck, position) {
  const stop = truck.stops[0]
  if (!stop?.worker) return
  const { elapsed: t, along, across } = stop
  const side = Math.sign(across)
  const cab = [1.45, side * 1.55]
  const bin = [along, across - side * 0.8]
  const hopper = [-1.15, side * 1.6]
  let from, to, progress, angle
  if (t < 4) {
    from = cab
    to = bin
    progress = Math.min(1, t / 3)
    if (t >= 3) angle = (side * Math.PI) / 2
  } else if (t < 7) {
    from = bin
    to = hopper
    progress = Math.min(1, (t - 4) / 2)
    if (t >= 6) angle = (-side * Math.PI) / 2
  } else {
    from = hopper
    to = cab
    progress = (t - 7) / 2
  }
  const dx = to[0] - from[0],
    dz = to[1] - from[1]
  const u = from[0] + dx * progress,
    v = from[1] + dz * progress
  const c = Math.cos(position.angle),
    s = Math.sin(position.angle)
  return {
    x: position.x + c * u - s * v,
    z: position.z + s * u + c * v,
    y: 0,
    angle: position.angle + (angle ?? Math.atan2(dz, dx)),
    skin: truck.skin,
    stride: progress < 1 ? Math.sin(progress * Math.PI * 4) : 0,
    carrying: t >= 3.5 && t < 6.85,
    lift: Math.min(1, Math.max(0, (t - 6) / 0.8)),
  }
}
