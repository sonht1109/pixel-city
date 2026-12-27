import { cellAt } from './occupancy.js'
import { BUS } from './vehicles.js'

// The OSM platform can be on the pavement, or inside the width we inferred
// for the road. Align the pole with the front door on the simulated curb.
function platforms(track, path, stops, side) {
  const best = new Map()
  let edge = 0
  for (let i = 1; i < track.points.length - 1; i++) {
    const p = track.points[i]
    if (p.gate) {
      i = p.end - 1
      continue
    }
    if (p.y || Math.abs(p.delta) > 0.05 || p.d < 10 || track.total - p.d < 12) continue
    while (p.d >= track.starts[edge + 1]) edge++
    const road = path[edge]
    if (
      road.level ||
      road.yA ||
      road.yB ||
      track.lanes[edge].lane !== (side > 0 ? road.count - 1 : 0)
    )
      continue
    // The doors must already be parallel to the curb after merging.
    const lateral = (p.z - road.a.z) * road.dx - (p.x - road.a.x) * road.dz
    if (
      Math.abs(lateral - track.lanes[edge].offset) > 0.2 ||
      Math.abs(Math.sin(p.angle) * road.dx - Math.cos(p.angle) * road.dz) > 0.05
    )
      continue
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle)
    const across = side * Math.max(2.8, road.laneWidth / 2 + 1.3)
    const x = p.x + 4.08 * c - across * s
    const z = p.z + 4.08 * s + across * c
    for (const platform of stops) {
      const dx = platform.x - x,
        dz = platform.z - z
      const distance = dx * dx + dz * dz
      if (distance > 36 || distance >= (best.get(platform)?.distance ?? Infinity)) continue
      if ((dz * c - dx * s + across) * side < -0.6) continue
      best.set(platform, { platform, distance, x, z, angle: p.angle, across, point: i, d: p.d })
    }
  }
  return [...best.values()].sort((a, b) => a.d - b.d)
}

// Some mapped platforms have no simulated through route. Face their
// shelters toward the nearest curb without making them boarding points.
function alignShelter(stop, edges, side) {
  let closest = 12,
    curb
  for (const road of edges) {
    if (road.level || road.yA || road.yB || !(road.modes & 1)) continue
    const dx = stop.x - road.a.x,
      dz = stop.z - road.a.z
    const along = Math.max(0, Math.min(road.length, dx * road.dx + dz * road.dz))
    const outside = Math.sign(dz * road.dx - dx * road.dz) || side
    const offset = (road.width / 2 + 1.3) * outside
    const x = road.a.x + road.dx * along - road.dz * offset
    const z = road.a.z + road.dz * along + road.dx * offset
    const distance = Math.hypot(stop.x - x, stop.z - z)
    if (distance >= closest) continue
    closest = distance
    curb = { x, z, angle: Math.atan2(road.dz, road.dx) + (outside === side ? 0 : Math.PI) }
  }
  if (curb) Object.assign(stop, curb)
}

export function busNetwork(sim, nodes, edges) {
  const stops = nodes.map((p) => ({ ...p, y: 0, angle: 0 }))
  const byTrack = new Map()
  if (!stops.length) return stops
  for (const route of sim.paths) {
    if (!(route.modes & 1) || !route.path.every((e) => e.major)) continue
    const track = sim.track(route, BUS)
    if (byTrack.has(track)) continue
    const calls = platforms(track, route.path, stops, sim.side)
    byTrack.set(track, calls)
    for (const call of calls) {
      const stop = call.platform
      if (!stop.best || call.distance < stop.best.distance) {
        stop.best = call
        stop.route = route
      }
    }
  }
  for (const stop of stops) {
    if (!stop.best) {
      alignShelter(stop, edges, sim.side)
      continue
    }
    const { x, z, angle } = stop.best
    Object.assign(stop, { x, z, angle })
    delete stop.best
  }
  // Parallel carriageways and crossing roads must not share a platform.
  for (const [track, calls] of byTrack)
    track.platforms = calls.filter(
      ({ platform, x, z, angle }) =>
        Math.hypot(x - platform.x, z - platform.z) < 2 && Math.cos(angle - platform.angle) > 0.95,
    )
  return stops
}

// Look ahead far enough for a short walk. Skip empty stops before braking,
// including any other stops immediately after one we just skipped.
export function nextBusStop(sim, bus) {
  while (bus.stops.length) {
    const stop = bus.stops[0]
    const { platform } = stop
    const remaining = stop.d - bus.d
    if (stop.group || remaining > 220) return stop
    if (!stop.rider && !platform.active) {
      const seconds = remaining / bus.max
      const rider = platform.waiting ?? sim.walkers?.toBus(platform, seconds)
      if (rider && Math.hypot(rider.x - platform.x, rider.z - platform.z) <= rider.speed * seconds)
        stop.rider = rider
    }
    if (stop.rider && stop.rider === platform.waiting && (remaining > 0 || stop.rider.wait))
      return stop
    bus.stops.shift()
  }
}

function move(person, p, along, across, fraction, boarding) {
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  const distance = 0.85 + (Math.abs(across) - 0.85) * fraction
  const side = Math.sign(across)
  person.x = p.x + c * along - s * side * distance
  person.z = p.z + s * along + c * side * distance
  person.y = Math.max(0, (1.6 - distance) * 0.55)
  person.angle = p.angle + ((boarding ? -1 : 1) * side * Math.PI) / 2
  person.walked = distance
  person.wait = fraction === 1
}

// Hold the whole strip between both doors and the pavement. A blocked
// platform can be skipped without creating a permanent traffic reservation.
export function board(sim, bus, stop, dt) {
  const { space } = sim
  const { platform, across } = stop
  const p = bus.track.points[stop.point]
  bus.speed = 0
  if (!stop.group) {
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle)
    const x = p.x + c * 1.4 - (s * across) / 2
    const z = p.z + s * 1.4 + (c * across) / 2
    const rect = { x, z, c, s, y: 0, h: 3.25, w: Math.abs(across) / 2 + 0.4, cell: cellAt(x, z) }
    if (space.holder(rect, bus)) {
      bus.wait += dt
      if (bus.wait >= 3) {
        bus.stops.shift()
        if (sim.ride?.passenger !== platform.waiting) platform.waiting = null
      }
      return
    }
    bus.wait = 0
    stop.group = { walker: true, version: 0, claims: [] }
    space.claim(stop.group, rect, Infinity)
    stop.elapsed = 0
    stop.out = { style: bus.style + 101, mix: bus.mix, skin: bus.skin, y: 0, speed: 1.6, walked: 0 }
    stop.in = platform.waiting
    sim.walkers.remove(stop.in.party)
    platform.waiting = null
    platform.active = stop
  }
  stop.elapsed += dt
  const t = stop.elapsed
  const walk = (Math.abs(across) - 0.85) / 1.4
  const progress = Math.min(1, Math.max(0, (t - 0.65) / walk))
  move(stop.out, p, -1.22, across, progress, false)
  move(stop.in, p, 4.08, across, 1 - progress, true)
  // Different routes can pull up slightly offset from the same shelter.
  stop.in.x += (platform.x - stop.x) * (1 - progress)
  stop.in.z += (platform.z - stop.z) * (1 - progress)
  if (progress === 1) {
    stop.in.hidden = true
    const away = (t - walk - 0.65) * 1.4
    stop.out.walked += away
    stop.out.wait = false
    stop.out.angle = p.angle + Math.PI
    stop.out.x -= Math.cos(p.angle) * away
    stop.out.z -= Math.sin(p.angle) * away
  }
  if (t >= walk + 3) {
    space.release(stop.group, Infinity)
    stop.group.version++
    platform.active = null
    bus.stops.shift()
  }
}

// Prefer a bus already on its way. Otherwise send one from upstream.
// Retry a busy entry or a skipped pickup on a later tick.
export function requestBus(sim) {
  const ride = sim.ride
  if (!ride || ride.bus || !ride.passenger.wait || ride.platform.active || sim.time < ride.retry)
    return
  ride.retry = sim.time + 2
  let bus,
    call,
    distance = Infinity
  for (const v of sim.cars) {
    if (v.kind !== BUS) continue
    const next = v.track.platforms?.find((s) => s.platform === ride.platform && s.point >= v.until)
    if (!next || next.d - v.d >= distance) continue
    bus = v
    call = next
    distance = next.d - v.d
  }
  if (!bus) {
    const route = ride.platform.route
    const track = sim.track(route, BUS)
    call = track.platforms.find((s) => s.platform === ride.platform)
    // Start outside the close-up view. Fall back to the route entrance
    // if each nearby start would be in a junction or occupied.
    for (const ahead of [90, 130, 180, Infinity]) {
      const progress = Math.max(0, call.d - ahead) / track.total
      bus = sim.spawn(route, progress, true)
      if (bus || !progress) break
    }
  }
  if (!bus || bus.stops.some((s) => s.platform === ride.platform)) return
  bus.stops.push({ ...call, rider: ride.passenger })
  bus.stops.sort((a, b) => a.d - b.d)
}

export function waitAt(sim, platform) {
  if (!sim.busOpen || !platform?.route) return
  const passenger = platform.waiting ?? platform.active?.in ?? sim.walkers?.toBus(platform)
  if (!passenger) return
  sim.ride = {
    platform,
    side: sim.side,
    retry: sim.time,
    passenger,
  }
  if (platform.active?.in.hidden)
    sim.ride.bus = sim.cars.find((v) => v.stops?.[0] === platform.active)
  return sim.ride
}
