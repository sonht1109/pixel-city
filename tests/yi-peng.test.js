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
    assert.equal(at(21, date).leaving, true)
    assert.equal(at(21.25, date), null)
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
    event.update(930, camera, true)
    assert.ok(group.visible && trips.vehicles.length)
    if (density) assert.ok(event.guests < peak && trips.walkers.length)
    else assert.equal(trips.walkers.length, 0)
    event.update(1000, camera, true)
    assert.equal(event.guests, 0)
    assert.ok(group.visible && trips.vehicles.length && !trips.walkers.length)
    event.update(1110, camera, true)
    assert.ok(!group.visible && !trips.vehicles.length && !trips.walkers.length)
    event.seek(20.25)
    assert.ok(group.visible && event.phase.release)
    event.dispose()
  }
})

test('both side queues advance to the open door of successive buses, including market visitors', () => {
  const event = new LanternFestival(at(21), 0.5, null)
  const { trips } = event
  for (const sign of [-1, 1]) {
    const atSide = (actor) => Math.sign(actor.route.segments[0].x) === sign
    const riders = trips.guests.filter((g) => !g.ride && atSide(g))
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
