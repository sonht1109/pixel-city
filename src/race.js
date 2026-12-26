import { closed } from './metro.js'
import { swept } from './occupancy.js'
import { skinTone } from './regions.js'
import { BIKE, kinds } from './vehicles.js'

const speed = 22
const spacing = 6
const colors = [0, 1, 7, 5, 6, 3, 2]

// Reserve the entire ride before anybody sets off. The officer at the back
// owns the claims, so nobody can cut between bikes. Traffic can use each
// piece of road again as soon as the officer passes it.
export function startRace(sim) {
  const routes = sim.paths.filter((r) => r.modes & 2 && r.path.every((e) => e.yA >= 0 && e.yB >= 0))
  const offset = Math.floor(sim.events() * routes.length)
  const count = 5 + Math.floor(sim.events() * 3)
  const tried = new Set()
  for (let i = 0; i < routes.length; i++) {
    const route = routes[(i + offset) % routes.length]
    const base = sim.track(route, BIKE, !((route.variant ?? 0) % 2))
    if (tried.has(base)) continue
    tried.add(base)
    const run = course(sim, base, route.path, count)
    if (!run) continue
    const { track, tail } = run
    const riders = []
    for (let k = 0; k <= count; k++) {
      const police = k === count
      const bike = {
        path: route.path,
        track,
        kind: BIKE,
        half: kinds[BIKE].half,
        model: 'sport',
        racer: !police,
        emergency: police,
        inRace: true,
        speed,
        max: speed,
        mix: sim.mix,
        skin: skinTone(sim.skinWeights, sim.looks()),
        color: police ? 2 : colors[k],
        style: Math.floor(sim.looks() * 2 ** 32),
        nextHonk: sim.time + 0.4 + k * 0.45,
        index: 0,
        point: tail,
        until: track.points.length - 1,
        travelled: (count - k) * spacing,
        claims: [],
        wait: 0,
        version: 0,
      }
      moveRider(bike, 0)
      riders.push(bike)
    }
    const officer = riders.at(-1)
    if (sim.space.reserve(officer, tail, officer.until)) continue
    sim.cars.push(...riders)
    // Keep the camera on one bike. Changing the target at each exit would
    // jerk the camera backwards as the line disappears.
    return {
      riders,
      officer,
      focus: riders[Math.floor(riders.length / 2)],
      length: count * spacing,
      start: sim.time,
    }
  }
}

// Keep the actual gap and speed constant even on the inside of a turn.
// Track distances used by the road graph measure the centerline instead.
export function moveRider(v, dt) {
  const { points, starts } = v.track
  v.travelled += dt * speed
  while (v.point < v.until && points[v.point + 1].travel <= v.travelled) v.point++
  const p = points[v.point],
    next = points[v.point + 1]
  v.d = next ? p.d + ((next.d - p.d) * (v.travelled - p.travel)) / (next.travel - p.travel) : p.d
  while (v.index < v.path.length && v.d >= starts[v.index + 1]) v.index++
  v.s = v.d - starts[v.index]
}

function course(sim, base, path, count) {
  const length = count * spacing
  const points = base.points.map((p) => ({ ...p }))
  const track = { ...base, points }
  // Start the line on a clear stretch, with most of the route ahead.
  let tail = 1
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p.d > base.total * 0.55) return
    if (p.gate) {
      tail = p.end
      i = tail - 1
    } else if (p.d >= base.total * 0.25 && p.d - points[tail].d >= length) {
      while (p.d - points[tail + 1].d >= length) tail++
      break
    }
  }
  if (tail >= points.length - 1) return
  let travel = 0,
    edge = 0,
    nextWeave = length
  for (let i = tail; i < points.length; i++) {
    const p = points[i]
    p.travel = travel
    // Red lights and stop signs don't slow the pursuit. Never start a
    // chase that would put any rider on a closed level crossing.
    if (p.gate) {
      if (travel < length) return
      const arrival = sim.time + (travel - length) / speed
      const duration = (length + p.gate.after - p.gate.before) / speed + 4
      if (p.gate.rails.some((rail) => closed(rail, arrival, duration))) return
    }
    if (travel >= nextWeave && i + 1 < points.length) {
      while (p.d >= base.starts[edge + 1]) edge++
      if (weave(sim, track, path, edge, i)) nextWeave = travel + 45 + sim.events() * 35
    }
    const q = points[i + 1]
    if (q) travel += Math.hypot(q.x - p.x, q.z - p.z, q.y - p.y)
  }
  if (travel <= length) return
  return { track, tail }
}

// Take a straight stretch in an adjacent lane and return before the next
// junction. Keep the ordinary line if a vehicle already occupies that lane.
function weave(sim, track, path, edge, start) {
  const { points, starts } = track
  const end = start + 20
  if (!points[end + 2] || points[start].gate) return
  const road = path[edge],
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
  const arc = []
  for (let i = start; i < end; i++) {
    const p = points[i]
    const t = (i - start) / (end - start)
    const offset = shift * Math.sin(Math.PI * t) ** 2
    const slope = (shift * Math.PI * Math.sin(2 * Math.PI * t)) / (points[end].d - points[start].d)
    arc.push({
      ...p,
      rect: undefined,
      x: p.x - Math.sin(p.angle) * offset,
      z: p.z + Math.cos(p.angle) * offset,
      angle: p.angle + Math.atan(slope),
    })
  }
  arc.push(points[end])
  for (let i = 0; i < arc.length - 1; i++) {
    const a = arc[i],
      b = arc[i + 1]
    const diff = b.angle - a.angle
    a.delta = Math.atan2(Math.sin(diff), Math.cos(diff))
    a.rect = swept(a, b, BIKE)
    if (sim.space.holder(a.rect)) return
  }
  for (let i = start; i < end; i++) points[i] = arc[i - start]
  return true
}

const orders = [
  'Police! Pull over!',
  'Slow down! You’re under arrest!',
  'Stop those bikes!',
  'Pull over now!',
]
const laughs = ['Hahaha!', 'Hehehe!', 'Ha ha ha!', 'Wahaha!']

// Only one bubble for the whole chase. The horns have their own rhythm.
export function raceLine({ riders, officer, start }, time) {
  const age = time - start
  const round = Math.floor(age / 8)
  const beat = age % 8
  if (beat < 2.3) return { owner: officer, type: 'talk', text: orders[round % orders.length] }
  if (riders.length < 2) return
  if ((beat >= 3 && beat < 4.2) || (beat >= 6 && beat < 7.2)) {
    const turn = round * 2 + Number(beat > 5)
    const owner = riders[turn % (riders.length - 1)]
    return { owner, type: 'honk', text: laughs[turn % laughs.length] }
  }
}
