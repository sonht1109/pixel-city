import { CatmullRomCurve3, Vector3 } from 'three'
import { rng } from './map.js'
import { BUS, CAR } from './vehicles.js'

// Metres relative to the field. Follow the service roads west and east of
// the venue, connected by a temporary one-way drop-off lane past the gate.
const approach = [
  [-193.8, -406.5],
  [-225.5, -182.2],
  [-234.9, -111.4],
  [-245, -35],
  [-241, -25],
  [-221, -23],
  [-208, -14],
  [-203, 3],
  [-164, 6],
  [-130, 20],
  [-101, 38],
  [-83, 54],
  [-72, 60],
  [-58, 58],
  [-43, 57],
  [0, 57],
]
const exit = [
  [0, 57],
  [50, 57],
  [87, 57],
  [125, 57],
  [145, 51],
  [154, 40],
  [171.8, -11.2],
  [194.6, -56.4],
  [220.7, -90.3],
  [238.5, -102.8],
  [268.2, -91.2],
]
function curve(points) {
  return new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)))
}
const incoming = curve(approach)
const outgoing = curve(exit)

// Signed metres along the shuttle circuit, measured from the main gate.
function position(distance) {
  const road = distance < 0 ? incoming : outgoing
  const u = (distance < 0 ? 1 : 0) + distance / road.getLength()
  if (u < 0 || u > 1) return
  const { x, z } = road.getPointAt(u)
  const { x: dx, z: dz } = road.getTangentAt(u)
  return { x, z, y: 0, angle: Math.atan2(dz, dx) }
}

// Use the front door of the stopped bus as the actual path endpoint.
function platform(distance) {
  const { x, z, angle } = position(distance)
  const dx = Math.cos(angle),
    dz = Math.sin(angle)
  const door = [x + 4.08 * dx + 0.9 * dz, z + 4.08 * dz - 0.9 * dx]
  const curb = [door[0] + 3 * dz, door[1] - 3 * dx]
  return { distance, door, curb, angle }
}
const west = platform(-164),
  east = platform(199)

function sidePath(side, lane = 0) {
  const { door, curb } = side < 0 ? west : east
  return [
    [side * 70, lane],
    [side * 91, 2 + lane],
    [side * 108, (side < 0 ? 4 : 1) + lane],
    curb,
    door,
  ]
}

export function dropOffLane(box) {
  for (const [road, start, end] of [
    [incoming, incoming.getLength() - 100, incoming.getLength()],
    [outgoing, 0, 151],
  ]) {
    const points = Math.ceil((end - start) / 3)
    let a = road.getPointAt(start / road.getLength())
    for (let i = 1; i <= points; i++) {
      const b = road.getPointAt((start + ((end - start) * i) / points) / road.getLength())
      const angle = Math.atan2(b.z - a.z, b.x - a.x)
      box(
        (a.x + b.x) / 2,
        0.075,
        (a.z + b.z) / 2,
        a.distanceTo(b) + 0.7,
        0.16,
        5.6,
        0x353644,
        angle,
      )
      a = b
    }
  }
  box(0, 0.12, 51, 136, 0.23, 6, 0x967666)
  for (const side of [-1, 1]) {
    const {
      curb: [cx, cz],
      angle,
    } = side < 0 ? west : east
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    box(cx, 0.07, cz, 11, 0.16, 3.4, 0x967666, angle)
    box(cx - 1.55 * dz, 0.17, cz + 1.55 * dx, 11, 0.06, 0.25, 0xffce6b, angle)
    // Lit bus pictogram beside the queue.
    const sign = (y, w, h, d, color, offset = 0) =>
      box(cx + dx * (side * 4 + offset), y, cz + dz * (side * 4 + offset), w, h, d, color, angle)
    sign(2, 0.15, 4, 0.15, 0x3a4050)
    sign(4, 1.9, 1.9, 0.22, 0x2364c6)
    sign(4, 1.13, 1.2, 0.25, 0xfffbcc)
    sign(4.16, 0.86, 0.42, 0.28, 0x2364c6)
    for (const s of [-1, 1]) sign(3.4, 0.2, 0.32, 0.26, 0xfffbcc, s * 0.35)
    const path = sidePath(side).slice(0, -1)
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1]
      const dx = path[i][0] - x,
        dz = path[i][1] - z
      box(
        x + dx / 2,
        0.08,
        z + dz / 2,
        Math.hypot(dx, dz) + 0.4,
        0.12,
        3.6,
        0x884840,
        Math.atan2(dz, dx),
      )
      for (let j = 0; j < 1; j += 0.2)
        box(x + j * dx, 0.5, z + j * dz - 1.6, 0.45, 0.8, 0.45, 0xffc553)
    }
    for (let x = 3; x < 68; x += 4) box(side * x, 0.28, 53.8, 2, 0.13, 0.45, 0xffce6b)
    box(side * 3, 2.6, 49, 0.6, 5, 0.6, 0xb83829)
    box(side * 3, 5.25, 49, 1.15, 1.35, 1.15, 0xffb12a)
  }
}

// Every bus serves west, main, east in order. Cars only call at the main
// entrance. Reserve seven seconds between a bus leaving and the next vehicle
// passing its stop, including the three-second braking and acceleration ramps.
const open = 14.5 * 3600
const lastCall = 21 * 3600 + 60
const mainDwell = 10
const cruise = 7
const travel = (distance) => Math.abs(distance + 4) / cruise + 3
const minInterval = 20
const maxInterval = 32
const clearance = 7
// Latest possible clearance time after a bus calls at the main entrance.
export function exitTime(length) {
  return mainDwell + travel(length) + (maxInterval - clearance) + 1.5
}
export const endHour = (lastCall + exitTime(outgoing.getLength())) / 3600

function drive(call, t, circuit) {
  const { index, bus, main, left, right, dwell } = call
  let age = t - main,
    stop = bus ? -4 : 0,
    duration = mainDwell
  if (bus && t < (left + dwell + main) / 2) {
    age = t - left
    stop = circuit.west
    duration = dwell
  } else if (bus && t > (main + mainDwell + right) / 2) {
    age = t - right
    stop = circuit.east
    duration = dwell
  }
  const moving = Math.max(-age, age - duration, 0)
  const speed = Math.min(cruise, (moving * cruise) / 3)
  const distance =
    stop + (age < 0 ? -1 : 1) * (moving < 3 ? (speed * moving) / 2 : cruise * (moving - 1.5))
  const pose = circuit.position(distance)
  if (!pose) return
  return {
    ...pose,
    index,
    speed,
    kind: bus ? BUS : CAR,
    model: index % 2 ? 'sedan' : 'suv',
    color: index % 8,
    brand: bus ? { color: index % 2 ? 0xd74430 : 0xffab24 } : null,
    stops: bus && !moving ? [{ group: true }] : null,
  }
}

export function path(points) {
  let length = 0
  const segments = []
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1]
    const dx = points[i][0] - x,
      dz = points[i][1] - z
    const size = Math.hypot(dx, dz)
    if (!size) continue
    segments.push({ x, z, dx: dx / size, dz: dz / size, start: length })
    length += size
  }
  return { length, segments }
}

function walk(route, d, out, actor) {
  const { x, z, dx, dz, start } = route.segments.findLast((s) => s.start <= d) ?? route.segments[0]
  actor.x = x + dx * (d - start)
  actor.z = z + dz * (d - start)
  actor.angle = Math.atan2(dz, dx) + (out ? Math.PI : 0)
  actor.walked = out ? route.length - d : d
  return actor
}

// Routes run along the open aisles, then between rows to the guest's spot.
// Side shuttles serve the footpaths. Direct rides use the main gate.
function routeTo({ x, z }, ride, lane) {
  const side = Math.sign(x)
  const aisle = side * Math.round(Math.abs(x) / 21) * 21 + lane
  const entry = ride
    ? [
        [0, 55.8],
        [lane, 52],
        [lane, 40 + lane],
        [aisle, 40 + lane],
      ]
    : [...sidePath(side, lane).reverse(), [aisle, lane]]
  const row = z - Math.sign(z) * 1.03
  return path([...entry, [aisle, row], [x, row], [x, z]])
}

const marketRoutes = Array.from({ length: 6 }, (_, i) => {
  const side = i % 2 ? 1 : -1
  const lane = side * (0.4 + (i % 3) * 0.45)
  return path([
    ...sidePath(side, lane).reverse(),
    [side * 73, 40 + lane],
    [lane, 40 + lane],
    [lane, 51],
    [0, 55.8],
  ])
})

// Reserve door times in advance so a time jump reconstructs the same queue.
// Passengers get off first. The line then advances one place per boarding.
const step = 0.75
const pace = 1.4
function reserve(stops, target, boarding, lastCall) {
  let i = stops.findIndex((stop) => stop.time >= target)
  if (i < 0) i = stops.length
  const available = (stop) =>
    stop.time + 2 + (stop.off + stop.on) * step <= Math.min(lastCall + 8, stop.close - 1)
  while (i < stops.length && !available(stops[i])) i++
  if (i === stops.length) {
    // After the final call, leave the field earlier to catch the last free seat.
    i = stops.findLastIndex(available)
  }
  const stop = stops[i]
  if (!boarding) return stop.time + 1 + step * stop.off++
  const place = stop.on++
  const end = stop.time + 2 + (stop.off + place) * step
  return { end, busIndex: stop.index, waitAt: stop.time - 6, spot: pace * (2 + place * step) }
}

function toDoor(actor, t) {
  const { waitAt, spot, end } = actor
  const remaining = (end - t) * pace
  actor.wait = t >= waitAt && remaining > spot
  if (t >= waitAt) return Math.min(spot, remaining)
  return spot + (waitAt - t) * actor.speed
}

const lanternRoute = {
  open,
  lastCall,
  arrivals: 6 * 3600,
  departures: 920,
  early: 20 * 3600,
  shuttles: 20.65 * 3600,
  approach: incoming.getLength(),
  exit: outgoing.getLength(),
  west: west.distance,
  east: east.distance,
  position,
  routeTo,
  marketRoutes,
}

export class FestivalTrips {
  constructor(guests, density, traffic, circuit = lanternRoute) {
    this.circuit = circuit
    const {
      open,
      lastCall,
      arrivals,
      departures,
      early,
      shuttles,
      approach,
      west,
      east,
      routeTo,
      marketRoutes,
    } = circuit
    const interval = Math.min(maxInterval, Math.max(minInterval, Math.round(16 / traffic)))
    this.interval = interval
    const dwell = interval - clearance
    const last = Math.floor((lastCall - open) / interval)
    const approachTime = (approach - 4) / cruise + 1.5 + dwell + 3
    this.upcoming = Math.ceil(approachTime / interval)
    this.recent = Math.ceil(exitTime(circuit.exit) / interval)
    const left = [],
      right = []
    this.calls = Array.from({ length: last + 1 }, (_, index) => {
      const main = open + index * interval
      // Extra shuttle service replaces private cars during the exodus.
      const bus = index % 3 === 0 || main >= shuttles
      const call = {
        index,
        main,
        bus,
        dwell,
        left: main - travel(west) - dwell,
        right: main + mainDwell + travel(east),
        market: [],
        off: 0,
        on: 0,
      }
      if (bus) {
        for (const [list, time] of [
          [left, call.left],
          [right, call.right],
        ]) {
          list.push({ index, time, close: time + dwell, on: 0, off: 0 })
        }
      }
      return call
    })
    this.walkers = []
    this.vehicles = []
    const random = rng(3193)
    const sideTrips = []
    for (const guest of guests) {
      const arrival = open + random() * arrivals
      const leaveEarly = arrival < early && random() < 0.08
      const departure = lastCall - random() * (leaveEarly ? 2800 : departures)
      const drop = this.calls[Math.floor((arrival - open) / interval)]
      const pickup = this.calls[Math.floor((departure - open) / interval)]
      const ride = random() < 0.49 && pickup.on < (pickup.bus ? 16 : 3) && drop.off < 3
      const lane = (random() - 0.5) * 1.75
      const route = routeTo(guest, ride, lane)
      const speed = ride ? 1.22 + random() * 0.48 : pace
      Object.assign(guest, { route, speed, ride, y: 0.04, style: Math.floor(random() * 2 ** 32) })
      if (ride) {
        guest.start = drop.main + 1 + drop.off++ * step
        guest.end = pickup.main + 1 + pickup.on++ * 0.5
      } else {
        const stops = guest.x < 0 ? left : right
        guest.start = reserve(stops, arrival, false, lastCall)
        sideTrips.push({ guest, stops, departure })
      }
    }
    // Market visitors also need seats on the side shuttles. Keep them
    // with their drop-off call so only nearby trips are evaluated per frame.
    for (const call of this.calls) {
      if (call.main > shuttles) break
      const count = Math.min(
        (call.bus ? 11 : 3) - call.off,
        Math.ceil(density * (call.bus ? 8 : 2)),
      )
      for (let k = 0; k < count; k++) {
        const id = call.index + k
        const route = marketRoutes[id % marketRoutes.length]
        const start = call.main + 1 + step * call.off++
        const booking = reserve(
          id % 2 ? right : left,
          start + route.length / pace + 7,
          true,
          lastCall,
        )
        const speed = (route.length - booking.spot) / (booking.waitAt - start)
        this.recent = Math.max(this.recent, Math.ceil((booking.end - call.main) / interval))
        call.market.push({
          ...booking,
          route,
          start,
          speed,
          y: 0.04,
          skin: id % 4,
          style: call.index * 79 + k,
        })
      }
    }
    for (const { guest, stops, departure } of sideTrips)
      Object.assign(guest, reserve(stops, departure, true, lastCall))
    this.guests = guests
  }

  update(t, setStanding) {
    const { walkers, vehicles, interval } = this
    const { open, lastCall } = this.circuit
    walkers.length = vehicles.length = 0
    this.present = 0
    for (const guest of this.guests) {
      const active = t >= guest.start && t < guest.end
      const out = t - guest.start > guest.end - t
      const distance =
        out && !guest.ride
          ? toDoor(guest, t)
          : (out ? guest.end - t : t - guest.start) * guest.speed
      const standing = active && distance >= guest.route.length
      if (standing !== guest.standing) {
        setStanding(guest, standing)
        guest.standing = standing
      }
      if (!active) continue
      this.present++
      if (!standing) {
        if (!out) guest.wait = false
        walkers.push(walk(guest.route, distance, out, guest))
      }
    }
    // Include the longest market walk and wait, plus buses still on approach.
    const current = Math.floor((t - open) / interval)
    for (
      let i = Math.max(0, current - this.recent);
      i <= Math.min(this.calls.length - 1, current + this.upcoming);
      i++
    ) {
      const call = this.calls[i]
      const vehicle = drive(call, t, this.circuit)
      if (vehicle) vehicles.push(vehicle)
      for (const visitor of call.market) {
        if (t >= visitor.start && t < visitor.end)
          walkers.push(walk(visitor.route, toDoor(visitor, t), true, visitor))
      }
    }
    this.finished = t > lastCall && !this.present && !walkers.length && !vehicles.length
  }
}
