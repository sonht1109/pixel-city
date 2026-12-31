import test from 'node:test'
import assert from 'node:assert/strict'
import { OrthographicCamera } from 'three'
import { area } from '../src/map.js'
import { yiPeng, openingDate, venue } from '../src/yi-peng.js'
import { LanternFestival } from '../src/lanterns.js'

const region = area(venue)
const at = (hour, date = '2026-11-24') => yiPeng(region, { hour, date })

test('the two Yi Peng shows follow the local schedule and stay at the CAD grounds', () => {
  assert.equal(openingDate(2025), '2025-11-05')
  assert.equal(openingDate(2027), '2027-11-13')
  assert.match(openingDate(2030), /^2030-11-/)
  for (const date of ['2026-11-24', '2026-11-25', '2027-11-13', '2027-11-14']) {
    assert.equal(at(14, date), null)
    assert.ok(at(14.5, date))
    assert.equal(at(19.75, date).candles, true)
    assert.equal(at(20, date).release, false)
    assert.equal(at(20.25, date).release, true)
    assert.equal(at(20.74, date).release, true)
    assert.equal(at(20.75, date).release, false)
    assert.equal(at(20 + 50 / 60, date).leaving, true)
    assert.equal(at(21, date), null)
  }
  assert.equal(at(20.25, '2026-11-23'), null)
  assert.equal(at(20.25, '2026-11-26'), null)
  assert.equal(
    yiPeng(area({ lat: 18.7883, lon: 98.9853 }), { date: '2026-11-24', hour: 20.25 }),
    null,
  )
  assert.equal(at(20.25).x, region.x)
  assert.equal(at(20.25).z, region.z)
})

test('crowds respect pedestrian settings and lanterns rise with simulation time', () => {
  const camera = new OrthographicCamera()
  const event = new LanternFestival(at(20.25), 0.5, null)
  assert.ok(event.guests > 700)
  assert.ok(event.lanterns.count > 500)
  const positions = () => event.lanterns.instanceMatrix.array.slice()
  event.update(30, camera, true)
  const start = positions()
  event.update(30, camera, true)
  assert.deepEqual(positions(), start)
  event.update(31, camera, false)
  assert.equal(event.glow.visible, false)
  const end = positions()
  assert.ok(end.every(Number.isFinite))
  let rising = 0
  for (let i = 13; i < end.length; i += 16) if (end[i] > start[i]) rising++
  assert.ok(rising > event.lanterns.count * 0.9)
  event.dispose()
  const empty = new LanternFestival(at(18), 0, null)
  assert.equal(empty.guests, 0)
  assert.equal(empty.lanterns, undefined)
  empty.dispose()
})

test('most Yi Peng guests stand and cheer while a few watch from their mats', () => {
  const event = new LanternFestival(at(20), 0.5, null)
  const poses = event.field.instanceMatrix.array
  const height = (part) => poses[part * 16 + 13]
  const seated = poses.slice()
  const lift = (part) => height(part) - seated[part * 16 + 13]
  const guests = event.trips.guests.filter((g) => g.standing)
  event.seek(20.25)
  const camera = new OrthographicCamera()
  event.update(10, camera, true)
  const opening = poses.slice()
  event.update(12, camera, true)
  const crowd = guests.filter((g) => g.standing)
  const cheering = crowd.filter(
    ({ seat }) => lift(seat.head) > 0.2 && seat.limbs.some(({ arm }) => lift(arm) > 1),
  )
  assert.ok(cheering.length > crowd.length * 0.8)
  assert.ok(crowd.filter(({ seat }) => lift(seat.head) === 0).length > crowd.length * 0.05)
  assert.ok(cheering.some(({ seat }) => lift(seat.head) > 0.5))
  assert.ok(cheering.some(({ seat }) => height(seat.head) - opening[seat.head * 16 + 13] > 0.3))
  const waving = poses.slice()
  event.update(12, camera, false)
  assert.deepEqual(poses, waving)
  event.update(12.25, camera, false)
  assert.ok(
    cheering.every(({ seat }) =>
      seat.limbs.some(({ arm }) => height(arm) !== waving[arm * 16 + 13]),
    ),
  )
  event.seek(20)
  assert.deepEqual(poses, seated)
  assert.ok(!event.lanterns.visible && !event.glow.visible)
  event.seek(20.25)
  assert.deepEqual(poses, opening)
  event.dispose()
})

test('guests take turns sitting, lifting their next lantern and sitting again', () => {
  const event = new LanternFestival(at(20.25), 0.5, null)
  const poses = event.field.instanceMatrix.array
  const height = (part) => poses[part * 16 + 13]
  const start = 20.25 * 3600
  assert.equal(event.flights.length, event.trips.guests.length)
  event.play(start - 1)
  const before = poses.slice()
  const seated = ({ guest: { seat } }) =>
    height(seat.head) === before[seat.head * 16 + 13] &&
    seat.limbs.every(({ arm }) => height(arm) === before[arm * 16 + 13])
  // Track the same guests throughout, excluding arrivals and departures.
  const crowd = event.flights.filter(({ arrival, departure }) => arrival < -1 && departure > 120)
  const resting = new Set()
  for (let t = 2; t < 100; t += 3) {
    event.play(start + t)
    const sitting = crowd.filter(seated)
    assert.ok(sitting.length > crowd.length * 0.04 && sitting.length < crowd.length * 0.2)
    for (const flight of sitting) resting.add(flight)
  }
  assert.equal(resting.size, crowd.length)

  event.play(start + 2)
  const first = crowd.find(seated)
  const { seat } = first.guest
  const launch = start + 60 - first.offset
  event.play(launch)
  assert.ok(seat.limbs.every(({ arm }) => height(arm) > 1.8))
  const standing = height(seat.head)
  event.play(launch + 0.6)
  assert.ok(height(seat.head) > standing + 0.1)
  let satAgain = false
  for (let t = 3; t < 55; t += 3) {
    event.play(launch + t)
    if (seated(first)) satAgain = true
  }
  assert.ok(satAgain)
  event.play(launch + 60)
  assert.ok(seat.limbs.every(({ arm }) => height(arm) > 1.8))
  event.dispose()
})

test('lanterns lift on both hands, clear the fingertips and drift independently', () => {
  const event = new LanternFestival(at(20.25), 1, null)
  const i = event.flights.findIndex(
    ({ guest, offset }) => guest.standing && offset > 56 && offset < 57,
  )
  const { guest, offset } = event.flights[i]
  const launch = 20.25 * 3600 + 60 - offset
  const poses = event.field.instanceMatrix.array
  const paper = event.lanterns.instanceMatrix.array
  const base = () => paper[i * 16 + 13] - paper[i * 16 + 5] / 2
  const hand = (arm, axis) => poses[arm * 16 + 12 + axis] - poses[arm * 16 + 4 + axis] / 2
  function held() {
    for (const { arm, side } of guest.seat.limbs) {
      assert.ok(Math.abs(hand(arm, 0) - paper[i * 16 + 12] - side * 0.43) < 0.001)
      assert.ok(Math.abs(hand(arm, 1) - base()) < 0.001)
      assert.ok(Math.abs(hand(arm, 2) - paper[i * 16 + 14]) < 0.001)
    }
  }
  held()
  const low = base()
  event.play(launch)
  held()
  const high = base()
  assert.ok(high - low > 0.65)
  event.play(launch + 0.001)
  assert.ok(base() > high && base() - high < 0.005)
  event.play(launch + 1)
  assert.ok(base() > high + 1)
  assert.ok(paper.every(Number.isFinite))
  event.dispose()
})

test('departing guests leave their last lantern in flight without launching another', () => {
  const event = new LanternFestival(at(20.25), 0.5, null)
  const i = event.flights.findIndex(({ departure, offset }) => {
    const age = (departure + offset) % 60
    return departure > 60 && departure < 1600 && age > 5 && age < 40
  })
  const { guest, departure } = event.flights[i]
  const leave = 20.25 * 3600 + departure
  const poses = event.lanterns.instanceMatrix.array
  event.play(leave - 1)
  const high = poses[i * 16 + 13]
  event.play(leave + 1)
  assert.ok(event.walkers.includes(guest))
  assert.equal(event.field.instanceMatrix.array[guest.seat.head * 16 + 13], 0)
  assert.ok(poses[i * 16 + 13] > high)
  event.play(leave + 60)
  assert.equal(poses[i * 16], 0)
  event.dispose()
})

test('guests arrive in stages, walk from a stopped ride to their spot and board again', () => {
  const event = new LanternFestival(at(14.5), 0.5, null)
  const { trips } = event
  const counts = [14.5, 16, 18, 20.25].map((hour) => {
    event.seek(hour)
    return event.guests
  })
  assert.equal(counts[0], 0)
  assert.ok(counts[1] > 0 && counts[1] < counts[2] && counts[2] < counts[3])
  for (const guest of trips.guests) {
    assert.ok(guest.end - guest.start > (2 * guest.route.length) / guest.speed)
  }
  const rider = trips.guests.find((g) => g.ride)
  const stopped = () => trips.vehicles.some((v) => v.speed === 0 && Math.abs(v.x) <= 4.1)
  event.play(rider.start)
  assert.ok(stopped() && trips.walkers.includes(rider))
  assert.equal(rider.z, 55.8)
  event.play(rider.start + 1)
  assert.ok(rider.z < 55.8)
  event.play((rider.start + rider.end) / 2)
  assert.ok(rider.standing && !trips.walkers.includes(rider))
  event.play(rider.end - 0.1)
  assert.ok(stopped() && trips.walkers.includes(rider) && rider.z > 55)
  event.play(rider.end)
  assert.ok(!trips.walkers.includes(rider) && !rider.standing)
  event.dispose()
})

test('the last walkers and vehicles clear the grounds before the stage disappears', () => {
  const camera = new OrthographicCamera()
  for (const [density, traffic] of [
    [0, 0.5],
    [0.5, 0.75],
    [1, 1],
  ]) {
    const event = new LanternFestival(at(20.75), density, null, traffic)
    const { trips, group } = event
    const positions = () => [...trips.walkers, ...trips.vehicles].map(({ x, z }) => [x, z])
    event.update(30, camera, true)
    const initial = positions()
    const peak = event.guests
    event.update(30, camera, true)
    assert.deepEqual(positions(), initial)
    event.update(31, camera, true)
    assert.notDeepEqual(positions(), initial)
    event.update(330, camera, true)
    assert.ok(group.visible && trips.vehicles.length)
    if (density) assert.ok(event.guests < peak / 10 && trips.walkers.length)
    else assert.equal(trips.walkers.length, 0)
    event.update(400, camera, true)
    assert.equal(event.guests, 0)
    assert.ok(group.visible && trips.vehicles.length && !trips.walkers.length)
    event.update(490, camera, true)
    assert.ok(!group.visible && !trips.vehicles.length && !trips.walkers.length)
    event.seek(20.25)
    assert.ok(group.visible && event.phase.release)
    event.dispose()
  }
})

test('both side queues advance to the open door of successive buses, including market visitors', () => {
  const event = new LanternFestival(at(20 + 50 / 60), 0.5, null)
  const { trips } = event
  for (const sign of [-1, 1]) {
    const atSide = (actor) => Math.sign(actor.route.segments[0].x) === sign
    const riders = trips.guests.filter((g) => !g.ride && !g.home && atSide(g))
    const market = trips.calls.flatMap((call) => call.market).filter(atSide)
    assert.ok(riders.length && market.length)
    const queue = [...riders, ...market].sort((a, b) => a.end - b.end)
    const inDoor = (rider, boarding) => {
      assert.ok(trips.walkers.includes(rider))
      const stopped = trips.vehicles.filter((v) => v.stops && v.x * sign > 100)
      assert.equal(stopped.length, 1)
      const [bus] = stopped
      if (boarding) assert.equal(bus.index, rider.busIndex)
      assert.equal(bus.speed, 0)
      assert.ok(bus.stops[0].group)
      const dx = rider.x - bus.x,
        dz = rider.z - bus.z
      assert.ok(Math.abs(dx * Math.cos(bus.angle) + dz * Math.sin(bus.angle) - 4.08) < 0.02)
      assert.ok(Math.abs(dz * Math.cos(bus.angle) - dx * Math.sin(bus.angle) + 0.9) < 0.02)
    }
    for (const rider of riders.slice(0, 6)) {
      event.play(rider.start)
      inDoor(rider, false)
    }
    for (const rider of [...market.slice(-6), ...riders.slice(-16)]) {
      event.play(rider.waitAt + 1)
      assert.ok(trips.walkers.includes(rider) && rider.wait)
      event.play(rider.end - 0.001)
      inDoor(rider, true)
      event.play(rider.end)
      assert.ok(!trips.walkers.includes(rider))
    }
    let changes = 0
    for (let i = 1; i < queue.length; i++) {
      const a = queue[i - 1],
        b = queue[i]
      assert.ok(b.end - a.end >= 0.75)
      if (b.busIndex !== a.busIndex) {
        changes++
        assert.ok(b.busIndex > a.busIndex)
        assert.ok(b.end - a.end > 7)
      }
    }
    assert.ok(changes > 10)
  }
  event.dispose()
})
