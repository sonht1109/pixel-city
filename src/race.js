import { BIKE, kinds } from './vehicles.js'
import { skinTone } from './regions.js'

// Use a real through trip. Start on a stretch where the whole pack fits,
// with most of the route still ahead. Keep them off tunnel approaches.
export function startRace(sim) {
  const routes = sim.paths.filter((r) => r.modes & 2 && r.path.every((e) => e.yA >= 0 && e.yB >= 0))
  const offset = Math.floor(sim.events() * routes.length)
  const chase = sim.events() < 0.45
  const tried = new Set()
  for (let i = 0; i < routes.length; i++) {
    const route = routes[(i + offset) % routes.length]
    // Odd bike variants run down a lane instead of filtering at low speed.
    const track = sim.track(route, BIKE, !((route.variant ?? 0) % 2))
    if (tried.has(track)) continue
    tried.add(track)
    const { points, total } = track
    let clear = 0
    for (let j = 1; j < points.length && points[j].d < total * 0.55; j++) {
      const p = points[j]
      if (p.gate) {
        clear = 0
        j = p.end - 1
        continue
      }
      if (++clear < 17 || p.d < total * 0.25) continue
      const riders = []
      for (let k = 0; k < (chase ? 4 : 3); k++) {
        const police = k === 3
        const speed = police ? 23 : 18 + sim.events() * 4
        const v = sim.enter(
          {
            path: route.path,
            track,
            kind: BIKE,
            half: kinds[BIKE].half,
            model: 'sport',
            racer: !police,
            emergency: police,
            cruise: speed,
            max: speed,
            checkLane: Infinity,
            mix: sim.mix,
            skin: skinTone(sim.skinWeights, sim.looks()),
            color: [0, 1, 7, 2][k],
            style: Math.floor(sim.looks() * 2 ** 32),
            nextHonk: sim.time + 0.4 + k * 0.7,
          },
          (points[j - k * 5].d - 0.01) / total,
        )
        if (!v) break
        riders.push(v)
      }
      if (riders.length >= 2) return { riders }
      // Never start a solo race. Undo a partial entry before trying again.
      if (riders.length) {
        const v = sim.cars.pop()
        sim.space.unregister(v)
        sim.space.release(v, Infinity)
      }
      clear = 0
    }
  }
}

// Reserve a complete excursion and return, including one ordinary stopping
// segment. No rider can get stranded facing oncoming traffic.
export function weave(sim, v) {
  const { track, until: start } = v
  const { points, starts } = track
  const end = start + 20
  if (!points[end + 2] || points[start].gate) return
  let edge = v.index
  while (points[start].d >= starts[edge + 1]) edge++
  const road = v.path[edge],
    lane = track.lanes[edge]
  if (
    points[start].d < starts[edge] + 5 ||
    points[end].d > starts[edge + 1] - 5 ||
    road.yA ||
    road.yB ||
    lane.filter ||
    !lane.through
  )
    return
  for (let i = start; i <= end; i++) if (points[i].gate || Math.abs(points[i].delta) > 0.05) return
  const across = sim.side > 0 ? lane.lane === 0 : lane.lane === road.count - 1
  let shift
  if (!road.one && across && sim.events() < 0.35) {
    shift = -sim.side * road.laneWidth
  } else if (road.count > 1) {
    shift = (lane.lane === 0 ? 1 : -1) * road.laneWidth
  } else {
    if (road.laneWidth < 3.2) return
    const center = road.one ? 0 : (sim.side * (road.width - road.laneWidth)) / 2
    shift = 2 * (center - lane.offset)
    if (!shift) return
  }
  const next = { ...track, points: points.slice(), destination: track.destination ?? track }
  for (let i = start; i < end; i++) {
    const p = points[i]
    const t = (i - start) / (end - start)
    const offset = shift * Math.sin(Math.PI * t) ** 2
    const slope = (shift * Math.PI * Math.sin(2 * Math.PI * t)) / (points[end].d - points[start].d)
    next.points[i] = {
      ...p,
      rect: undefined,
      x: p.x - Math.sin(p.angle) * offset,
      z: p.z + Math.cos(p.angle) * offset,
      angle: p.angle + Math.atan(slope),
    }
  }
  for (let i = start; i < end; i++) {
    const diff = next.points[i + 1].angle - next.points[i].angle
    next.points[i].delta = Math.atan2(Math.sin(diff), Math.cos(diff))
  }
  if (sim.space.reserve(v, start, end + 1, next)) return
  v.until = end + 1
  v.blocker = null
  v.version++
  v.nextWeave = sim.time + 1.5 + sim.events() * 2
}
