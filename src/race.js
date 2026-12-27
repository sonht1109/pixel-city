import { closed } from './metro.js'
import { swept } from './occupancy.js'
import { skinTone } from './regions.js'
import { makeTrack } from './trajectory.js'
import { BIKE, CAR, kinds } from './vehicles.js'

const pace = 22
const rowGap = 9.5
const surge = 2.7
const policeGap = 7
const halfRow = 0.74
const colors = [0, 1, 7, 5, 6, 3, 2]

export function startRace(sim) {
  const routes = sim.paths.filter((r) => r.modes & 2 && r.path.every((e) => e.yA >= 0 && e.yB >= 0))
  const offset = Math.floor(sim.events() * routes.length)
  const count = 5 + Math.floor(sim.events() * 3)
  const rows = Math.ceil(count / 2)
  const length = rows * rowGap + policeGap
  const tried = new Set()
  for (let i = 0; i < routes.length; i++) {
    const route = routes[(i + offset) % routes.length]
    // Start from lane centers, without the filtering offsets of solo bikes.
    const base = sim.track(route, CAR)
    if (tried.has(base)) continue
    tried.add(base)
    // Round bends over a longer stretch to leave room for the inside rider.
    const track = makeTrack(route.path, route.variant, sim.side, BIKE, base.lanes, sim.quiet, 8)
    const tail = course(sim, track, length + surge)
    if (!tail) continue
    const pair = [-halfRow, halfRow].map((offset) => parallel(sim, track, tail, offset))
    if (!pair.every(Boolean)) continue
    const riders = []
    function addBike(track, headStart, police) {
      const k = riders.length
      const bike = {
        path: route.path,
        track,
        kind: BIKE,
        half: kinds[BIKE].half,
        model: 'sport',
        racer: !police,
        emergency: police,
        inRace: true,
        elapsed: headStart / pace,
        mix: sim.mix,
        skin: skinTone(sim.skinWeights, sim.looks()),
        color: police ? 2 : colors[k],
        style: Math.floor(sim.looks() * 2 ** 32),
        nextHonk: sim.time + 0.4 + k * 0.45,
        index: 0,
        point: tail,
        until: track.points.length - 1,
        claims: [],
        wait: 0,
        version: 0,
      }
      moveRider(bike, 0)
      riders.push(bike)
    }
    for (let row = 0; row < rows; row++) {
      const start = length - row * rowGap
      const lanes = riders.length + 1 < count ? pair : [track]
      const lines = lanes.map((lane) => ({ ...lane, points: lane.points.slice() }))
      const stagger = row * (10 + 12 * sim.events())
      planWeaves(sim, lines, route.path, tail, length + surge, stagger)
      for (let j = 0; j < lines.length; j++) {
        const line = lines[j]
        // Bound each burst so a pair can trade the lead without catching the
        // next row. Vary the timing even when two rows take the same line.
        const frequency = 1.2 + 0.35 * sim.events()
        const phase = row * 1.6 + j * Math.PI
        for (let i = tail; i < line.points.length; i++) {
          const p = line.points[i]
          const wave = Math.cos(((p.travel - start) / pace) * frequency + phase)
          line.points[i] = { ...p, at: (p.travel - surge * wave) / pace }
        }
        addBike(line, start, false)
      }
    }
    addBike(track, policeGap, true)
    addBike(track, 0, true)
    const officer = riders.at(-1)
    // Every segment is clear. Claim each distinct line once, in road order
    // so all lines reopen together as the last officer passes.
    for (let i = tail; i < officer.until; i++) {
      const rects = new Set(riders.map((v) => v.track.points[i].rect))
      for (const rect of rects) sim.space.claim(officer, rect, i + 1)
    }
    sim.cars.push(...riders)
    // Keep the camera on one bike to avoid jumping backwards at each exit.
    return {
      riders,
      officer,
      focus: riders[2 * Math.floor(rows / 2)],
      length: length + surge,
      start: sim.time,
    }
  }
}

export function moveRider(v, dt) {
  const { points, starts } = v.track
  v.elapsed += dt
  while (v.point < v.until && points[v.point + 1].at <= v.elapsed) v.point++
  const p = points[v.point],
    next = points[v.point + 1]
  if (next) {
    const duration = next.at - p.at
    const t = (v.elapsed - p.at) / duration
    v.d = p.d + (next.d - p.d) * t
    v.travelled = p.travel + (next.travel - p.travel) * t
    v.speed = distance(p, next) / duration
  } else {
    v.d = p.d
    v.travelled = p.travel
  }
  while (v.index < v.path.length && v.d >= starts[v.index + 1]) v.index++
  v.s = v.d - starts[v.index]
}

const distance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z, q.y - p.y)

function course(sim, track, length) {
  const { points } = track
  let tail = 1
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p.d > track.total * 0.55) return
    if (p.gate) {
      tail = p.end
      i = tail - 1
    } else if (
      p.d >= Math.max(track.total * 0.25, length + policeGap) &&
      p.d - points[tail].d >= length
    ) {
      while (p.d - points[tail + 1].d >= length) tail++
      break
    }
  }
  if (tail >= points.length - 1) return
  // Plan police braking backwards from bends, then accelerate out of each
  // turn until the gap to the racers is back to normal.
  let limit = 29
  for (let i = points.length - 2; i >= tail; i--) {
    const p = points[i]
    const step = distance(p, points[i + 1])
    // Skip corners too tight for two parallel paths.
    if (step < 0.001 || Math.abs(p.delta) > step * 0.6) return
    limit = Math.abs(p.delta) > 0.08 ? 13 : Math.min(29, Math.sqrt(limit ** 2 + 2 * 12 * step))
    p.chase = limit
    p.rect = swept(p, points[i + 1], BIKE)
    if (sim.space.holder(p.rect)) return
  }
  let speed = pace
  points[tail].travel = points[tail].at = 0
  for (let i = tail; i < points.length - 1; i++) {
    const p = points[i],
      q = points[i + 1]
    const step = distance(p, q)
    q.travel = p.travel + step
    speed = Math.min(p.chase, Math.sqrt(speed ** 2 + 2 * 8 * step))
    q.at = Math.max(q.travel / pace, p.at + step / speed)
    speed = step / (q.at - p.at)
  }
  if (points.at(-1).travel <= length) return
  for (let i = tail; i < points.length; i++) {
    const p = points[i]
    if (!p.gate) continue
    if (p.travel < length) return
    // From the earliest possible leader to the actual trailing police bike.
    const arrival = (p.travel - length) / pace
    const duration = points[p.end].at - arrival + 4
    if (p.gate.rails.some((rail) => closed(rail, sim.time + arrival, duration))) return
  }
  return tail
}

function parallel(sim, track, tail, offset) {
  const points = track.points.map((p) => ({
    ...p,
    x: p.x - Math.sin(p.angle) * offset,
    z: p.z + Math.cos(p.angle) * offset,
  }))
  for (let i = tail; i < points.length - 1; i++) {
    const p = points[i]
    p.rect = swept(p, points[i + 1], BIKE)
    if (sim.space.holder(p.rect)) return
  }
  return { ...track, points }
}

// Each row chooses its own moves on clear straights. Skip a maneuver if
// either side of the row would enter occupied space.
function planWeaves(sim, lines, path, tail, start, stagger) {
  const { points, starts, lanes } = lines[0]
  let nextWeave = start + stagger
  let edge = 0
  for (let i = tail; i + 22 < points.length; i++) {
    const p = points[i]
    if (p.travel < nextWeave) continue
    while (p.d >= starts[edge + 1]) edge++
    const end = i + 20
    const road = path[edge],
      lane = lanes[edge]
    if (
      p.d < starts[edge] + 5 ||
      points[end].d > starts[edge + 1] - 5 ||
      road.yA ||
      road.yB ||
      !lane.through ||
      points.slice(i, end + 1).some((q) => q.gate || Math.abs(q.delta) > 0.05)
    )
      continue
    // Do not synchronize the rows again after a junction.
    if (stagger && p.travel - nextWeave > 3) {
      nextWeave = p.travel + sim.events() * Math.min(stagger, 20)
      continue
    }
    const across = sim.side > 0 ? lane.lane === 0 : lane.lane === road.count - 1
    let shift
    if (!road.one && across && sim.events() < 0.35) {
      shift = -sim.side * road.laneWidth
    } else if (road.count > 1) {
      shift = (lane.lane === 0 ? 1 : -1) * road.laneWidth
    } else {
      const room = road.laneWidth / 2 - (lines.length === 2 ? halfRow + 0.5 : 0.5)
      if (room < 0.25) continue
      shift = (sim.events() < 0.5 ? -1 : 1) * Math.min(room, 1.3)
    }
    const arcs = lines.map((line) => weave(sim, line.points, i, end, shift))
    if (arcs.every(Boolean)) {
      lines.forEach((line, j) => line.points.splice(i, end - i, ...arcs[j]))
      nextWeave = p.travel + 45 + sim.events() * 35
    } else nextWeave = p.travel + 10
  }
}

function weave(sim, points, start, end, shift) {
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
  return arc.slice(0, -1)
}

const orders = [
  'Police! Pull over!',
  'Slow down! You’re under arrest!',
  'Stop those bikes!',
  'Pull over now!',
]
const replies = [
  'Need a head start, officer?',
  'That was second gear!',
  'Nice siren. Got a faster one?',
  'Hahaha!',
  'Did you see that turn?',
  'You still back there, officer?',
  'Eat my dust!',
  'Want a tow, officer?',
  'Try to keep up!',
  'Hehehe!',
]

// Leave a pause between the police call and a single reply. Horns can sound at any time.
export function raceLine({ riders, officer, start }, time) {
  const age = time - start
  const round = Math.floor(age / 8)
  const beat = age % 8
  if (beat < 2.3) return { owner: officer, text: orders[round % orders.length] }
  if (beat < 3 || beat >= 5.3) return
  const racers = riders.filter((v) => v.racer)
  if (!racers.length) return
  const reply = (Math.floor(start) + round) % replies.length
  return { owner: racers[round % racers.length], text: replies[reply] }
}
