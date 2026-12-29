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
  [122, 68],
  [141, 83],
  [146, 96],
  [145.7, 123.3],
  [142.6, 163],
  [133.6, 190.2],
  [107.6, 216.2],
  [88, 235],
  [98.5, 245.9],
  [142, 259],
  [210, 273],
  [297, 279],
]
function curve(points) {
  return new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)))
}
const incoming = curve(approach)
const outgoing = curve(exit)

function sidePath(side, lane = 0) {
  return [
    [side * 70, lane],
    [side * 91, 2 + lane],
    [side * 145, (side < 0 ? 10 : 32) + lane],
  ]
}

export function dropOffLane(box) {
  for (const [road, start, end] of [
    [incoming, incoming.getLength() - 100, incoming.getLength()],
    [outgoing, 0, 168],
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
    const path = sidePath(side)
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

// Vehicles stop for ten seconds. Integrate a three-second braking ramp
// backwards before the stop and the same acceleration after boarding.
const dwell = 10
function drive(index, age) {
  const bus = index % 3 === 0
  const moving = Math.max(-age, age - dwell, 0)
  const speed = Math.min(7, (moving * 7) / 3)
  const distance =
    (age < 0 ? -1 : 1) * (moving < 3 ? (speed * moving) / 2 : 7 * (moving - 1.5)) - (bus ? 4 : 0)
  const road = distance < 0 ? incoming : outgoing
  const u = (distance < 0 ? 1 : 0) + distance / road.getLength()
  if (u < 0 || u > 1) return
  const { x, z } = road.getPointAt(u)
  const tangent = road.getTangentAt(u)
  return {
    x,
    z,
    y: 0,
    angle: Math.atan2(tangent.z, tangent.x),
    speed,
    kind: bus ? BUS : CAR,
    model: index % 2 ? 'sedan' : 'suv',
    color: index % 8,
    brand: bus ? { color: index % 2 ? 0xd74430 : 0xffab24 } : null,
    stops: bus && !moving ? [{ group: true }] : null,
  }
}

function path(points) {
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
// Walk-ins use the side gates. Riders use the entrance between the stalls.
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

const open = 14.5 * 3600
const marketRoutes = Array.from({ length: 6 }, (_, i) => {
  const side = i % 2 ? 1 : -1
  const lane = side * (0.4 + (i % 3) * 0.45)
  return path([
    [0, 55.8],
    [lane, 51],
    [lane, 40 + lane],
    [side * 73, 40 + lane],
    ...sidePath(side, lane),
  ])
})
const lastCall = 21 * 3600 + 60
// Allow the last bus to clear the entire exit, including its four-metre
// door offset and the time lost accelerating out of the stop.
export const endHour = (lastCall + dwell + 1.5 + (outgoing.getLength() + 4) / 7) / 3600

export class FestivalTrips {
  constructor(guests, density, traffic) {
    this.interval = Math.round(16 / traffic)
    this.last = Math.floor((lastCall - open) / this.interval)
    this.walkers = []
    this.vehicles = []
    const random = rng(3193)
    // A call is the instant the vehicle stops at the central gate.
    const bookings = new Map()
    const book = (t, pickup) => {
      const i = Math.floor((t - open) / this.interval)
      const riders = bookings.get(i) ?? 0
      // Limit private pickups to a small party. Overflow takes the side gates.
      const capacity = i % 3 === 0 ? 36 : 3
      if (riders >= capacity) return null
      bookings.set(i, riders + 1)
      return open + i * this.interval + (pickup ? 5 : 1) + ((riders + random()) * 4) / capacity
    }
    for (const guest of guests) {
      const arrival = open + random() * 6 * 3600
      // A few leave during the show. Most make for the exits after 20:45.
      const early = arrival < 20 * 3600 && random() < 0.08
      const departure = lastCall - random() * (early ? 2800 : 920)
      const pickup = random() < 0.49 ? book(departure, true) : null
      const drop = pickup == null ? null : book(arrival, false)
      const ride = drop != null
      const lane = (random() - 0.5) * 1.75
      const route = routeTo(guest, ride, lane)
      const speed = 1.22 + random() * 0.48
      const start = ride ? drop : arrival
      const end = ride ? pickup : departure
      Object.assign(guest, {
        start,
        end,
        route,
        speed,
        ride,
        y: 0.04,
        style: Math.floor(random() * 2 ** 32),
      })
    }
    this.guests = guests
    this.density = density
  }

  update(t, setStanding) {
    const { walkers, vehicles, interval } = this
    walkers.length = vehicles.length = 0
    this.present = 0
    for (const guest of this.guests) {
      const active = t >= guest.start && t < guest.end
      const out = t - guest.start > guest.end - t
      const distance = (out ? guest.end - t : t - guest.start) * guest.speed
      const standing = active && distance >= guest.route.length
      if (standing !== guest.standing) {
        setStanding(guest, standing)
        guest.standing = standing
      }
      if (!active) continue
      this.present++
      if (!standing) walkers.push(walk(guest.route, distance, out, guest))
    }
    // Only consider trips close enough to be on the approach or exit.
    const current = Math.floor((t - open) / interval)
    for (let i = Math.max(0, current - 9); i <= Math.min(this.last, current + 7); i++) {
      const stop = open + i * interval
      const age = t - stop
      const vehicle = drive(i, age)
      if (vehicle) vehicles.push(vehicle)
      // Short visits to the lantern market keep the entrance busy even
      // while most of the audience is standing still during the release.
      if (stop > 20.65 * 3600 || age < 1 || age > 144) continue
      for (let k = 0; k < this.density * (i % 3 === 0 ? 8 : 2); k++) {
        const route = marketRoutes[(i + k) % marketRoutes.length]
        const d = (age - 1 - k * 0.86) * 1.45
        if (d >= 0 && d < route.length)
          walkers.push(
            walk(route, d, false, {
              y: 0.04,
              skin: (i + k) % 4,
              style: i * 79 + k,
              speed: 1.45,
            }),
          )
      }
    }
    this.finished = t > lastCall && !this.present && !walkers.length && !vehicles.length
  }
}
