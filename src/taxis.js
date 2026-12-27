import { cellAt } from './occupancy.js'
import { BIKE } from './vehicles.js'

// The walking network has already checked the walk between the wall and
// pavement. Index the pavement ends for a short, curb-side step to a taxi.
export function taxiStops(doors, side, blockedAt) {
  const cells = new Map()
  for (const door of doors) {
    const { x, z } = door.node
    for (const dx of [-6, 6])
      for (const dz of [-6, 6]) {
        const key = cellAt(x + dx, z + dz)
        if (!cells.has(key)) cells.set(key, new Set())
        cells.get(key).add(door)
      }
  }
  const cache = new WeakMap()
  return (track, path) => {
    if (cache.has(track)) return cache.get(track)
    const stops = []
    let edge = 0
    for (let i = 1; i < track.points.length - 1; i++) {
      const p = track.points[i]
      if (p.gate) {
        i = p.end - 1
        continue
      }
      if (p.y || Math.abs(p.delta) > 0.05 || p.d < 8 || track.total - p.d < 8) continue
      const nearby = cells.get(cellAt(p.x, p.z))
      if (!nearby) continue
      while (p.d >= track.starts[edge + 1]) edge++
      const road = path[edge]
      const lane = track.lanes[edge]
      if (road.level || road.yA || road.yB || lane.filter) continue
      const c = Math.cos(p.angle),
        s = Math.sin(p.angle)
      for (const door of nearby) {
        const dx = door.node.x - p.x,
          dz = door.node.z - p.z
        const along = dx * c + dz * s,
          across = dz * c - dx * s
        if (Math.abs(along + 0.65) > 1.1 || Math.abs(across) < 1.8 || Math.abs(across) > 5) continue
        const curb = Math.sign(across)
        if ((!road.one && curb !== side) || lane.lane !== (curb > 0 ? road.count - 1 : 0)) continue
        if (stops.at(-1)?.door === door) continue
        // Never cut through a wall or track to get to the pavement.
        let blocked = false
        for (let t = 0; t < 1; t += 0.08)
          if (blockedAt(p.x + dx * t, p.z + dz * t)) {
            blocked = true
            break
          }
        if (!blocked)
          stops.push({ door, point: i, d: p.d, across, weight: (door.h ?? 0) >= 20 ? 5 : 1 })
      }
    }
    cache.set(track, stops)
    return stops
  }
}

// Weight both ends of the journey. A cab joining halfway along a route
// must still have room for the pickup ahead of its first reservation.
export function taxiTrip(stops, from, random) {
  let trip,
    total = 0
  for (let i = 0; i < stops.length; i++) {
    const start = stops[i]
    if (start.d < from + 8) continue
    for (let j = i + 1; j < stops.length; j++) {
      const end = stops[j]
      if (end.d - start.d < 500 || start.door === end.door) continue
      const weight = start.weight * end.weight
      total += weight
      if (random() * total < weight) trip = [{ ...start, pickup: true }, { ...end }]
    }
  }
  return trip
}

// Stay with a selected booking until it ends. For a new view, prefer the
// nearest upcoming pickup over joining a ride already in progress.
export function taxiToFollow(cars, following) {
  if (following?.stops?.[0]?.door && cars.includes(following)) return following
  let pickup,
    riding = null
  let distance = Infinity
  for (const car of cars) {
    const stop = car.stops?.[0]
    if (!stop?.door) continue
    if (!stop.pickup) riding ??= car
    else if (stop.d - car.d < distance) {
      pickup = car
      distance = stop.d - car.d
    }
  }
  return pickup ?? riding
}

function passenger(taxi) {
  return {
    walker: true,
    claims: [],
    version: 0,
    skin: taxi.skin,
    style: taxi.style + 0x51ed27,
    mix: taxi.mix,
    speed: 1.6,
    walked: 0,
    y: 0,
  }
}

function positionPassenger(w, { door, pickup }, step) {
  const { points, length } = door.exit
  const i = w.walked < points[1].d ? 0 : w.walked < length || !step ? 1 : 2
  const a = points[i],
    b = points[i + 1] ?? step
  const f = (w.walked - a.d) / (b.d - a.d || 1)
  const direction = pickup ? 1 : -1
  w.x = a.x + (b.x - a.x) * f
  w.z = a.z + (b.z - a.z) * f
  w.angle = Math.atan2((b.z - a.z) * direction, (b.x - a.x) * direction)
}

// Step outside and hail the approaching taxi without reserving any road
// space. The passenger only crosses the curb once the taxi has stopped.
export function hail(taxi, stop, dt) {
  const w = (stop.waiting ??= passenger(taxi))
  const { points, length } = stop.door.exit
  const outside = Math.min(length, points[1].d + 1.2)
  w.walked = Math.min(outside, w.walked + w.speed * dt)
  positionPassenger(w, stop)
  w.wait = w.walked === outside
  if (w.wait) {
    const p = taxi.track.points[taxi.point]
    w.angle = Math.atan2(p.z - w.z, p.x - w.x)
    w.wave = (w.wave ?? 0) + dt
  }
}

export function exchange(space, taxi, stop, dt) {
  const { across, door, pickup } = stop
  const bike = taxi.kind === BIKE
  const p = taxi.track.points[stop.point]
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  if (!stop.person) {
    taxi.speed = 0
    const mid = across / 2
    const x = p.x - c * 0.65 - s * mid,
      z = p.z - s * 0.65 + c * mid
    const rect = { x, z, c, s, y: 0, h: 1.6, w: Math.abs(mid) + 0.42, cell: cellAt(x, z) }
    // A blocked pickup cancels the booking. At drop-off keep the passenger
    // aboard if the curb is still blocked after a short wait.
    if (space.holder(rect, taxi)) {
      taxi.wait += dt
      if (taxi.wait >= 3) taxi.stops.length = 0
      return
    }
    taxi.wait = 0
    stop.person = stop.waiting ?? passenger(taxi)
    stop.waiting = null
    space.claim(stop.person, rect, Infinity)
    stop.elapsed = 0
    taxi.pillion = false
  }
  const w = stop.person
  stop.elapsed += dt
  // Finish the wave while the driver pulls up. Keep the original stop
  // duration and resume walking from the same spot outside the building.
  if (pickup && stop.elapsed * w.speed < w.walked) {
    w.wait = true
    w.wave = (w.wave ?? 0) + dt
    return
  }
  w.wave = 0
  // Play the same walk in reverse at the destination, pausing beside the
  // rear seat for a greeting. The last step takes the passenger onto it.
  const curb = Math.sign(across) * (bike ? 1 : 1.6)
  const step = { x: p.x - c * 0.65 - s * curb, z: p.z - s * 0.65 + c * curb }
  const walk = door.exit.length + Math.hypot(door.node.x - step.x, door.node.z - step.z)
  const greeting = 1.8
  const seatTime = 0.8
  const duration = walk / w.speed + greeting + seatTime
  const t = pickup ? stop.elapsed : duration - stop.elapsed
  const seat = Math.max(0, (t - duration + seatTime) / seatTime)
  w.walked = Math.max(0, Math.min(walk, t * w.speed))
  w.wait = w.walked >= walk
  const speaking = w.wait && !seat
  w.text = speaking ? (pickup ? 'Hello!' : 'Thanks, bye!') : ''
  // Pay once, during the goodbye after stepping out of the taxi.
  w.payment = !pickup && speaking ? (stop.elapsed - seatTime) / greeting : null
  positionPassenger(w, stop, { ...step, d: walk })
  w.x += s * curb * seat
  w.z -= c * curb * seat
  w.y = (bike ? 0.25 : -0.6) * seat
  if (w.wait) w.angle = p.angle - (Math.sign(curb) * Math.PI) / 2
  if (stop.elapsed >= duration) {
    space.release(w, Infinity)
    w.version++
    taxi.pillion = !!pickup
    taxi.stops.shift()
  }
}
