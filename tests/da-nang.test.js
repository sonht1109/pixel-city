import assert from 'node:assert/strict'
import test from 'node:test'
import { area } from '../src/map.js'
import { river, daNang, fireworksSchedule } from '../src/da-nang.js'
import { FireworksFestival } from '../src/grandstand.js'

const region = area(river)
const at = (hour, date = '2026-05-30') => daNang(region, { date, hour })

test('DIFF follows six local dates, skipping the Saturday before the final', () => {
  const dates = ['2026-05-30', '2026-06-06', '2026-06-13', '2026-06-20', '2026-06-27', '2026-07-11']
  assert.deepEqual(fireworksSchedule(2026), { dates, estimated: false })
  dates.forEach((date, night) => {
    assert.equal(at(16.75, date), null)
    assert.equal(at(17, date).night, night)
    assert.equal(at(20, date).set, 0)
    assert.equal(at(20.5, date).set, 1)
    assert.equal(at(20 + 50 / 60, date).set, 0)
    assert.equal(at(21.25, date).set, 2)
    assert.equal(at(21 + 35 / 60, date).set, 0)
    assert.equal(at(22, date).leaving, true)
    assert.equal(at(22.75, date), null)
  })
  assert.equal(at(20.5, '2026-07-04'), null)
  assert.equal(daNang(area({ lat: 16.0611, lon: 108.227 }), { date: dates[0], hour: 20.5 }), null)
  const estimated = fireworksSchedule(2027)
  assert.ok(estimated.estimated)
  assert.equal(estimated.dates.length, 6)
  for (const date of estimated.dates) {
    assert.equal(new Date(date).getUTCDay(), 6)
    assert.ok(at(20.5, date))
  }
})

test('spectators arrive before showtime and leave via both shuttle stops', () => {
  const event = new FireworksFestival(at(17), 0.5, 0.75)
  const { trips } = event
  assert.equal(event.guests, 0)
  event.seek(18)
  const arriving = event.guests
  assert.ok(arriving > 0 && trips.walkers.length && trips.vehicles.length)
  event.seek(20.5)
  const peak = event.guests
  assert.ok(peak > arriving && peak > 700)
  event.seek(22.25)
  assert.ok(event.guests < peak && trips.walkers.length && trips.vehicles.length)
  for (const sign of [-1, 1]) {
    const guest = trips.guests.find((g) => !g.ride && Math.sign(g.route.segments[0].x) === sign)
    for (const t of [guest.start, guest.end - 0.001]) {
      event.play(t)
      const bus = trips.vehicles.find((v) => v.stops && v.x * sign > 100)
      assert.ok(trips.walkers.includes(guest))
      assert.equal(bus.speed, 0)
      assert.ok(Math.abs(guest.x - bus.x - 4.08) < 0.01)
      assert.ok(Math.abs(guest.z - bus.z + 0.9) < 0.01)
    }
  }
  event.seek(22.5)
  assert.ok(event.group.visible && trips.vehicles.length)
  event.update(1, null, true)
  event.update(121, null, true)
  assert.equal(event.guests, 0)
  assert.equal(event.group.visible, false)
  assert.equal(trips.vehicles.length, 0)
  event.dispose()
})

test('river fireworks animate and pause independently of spectator density', () => {
  const event = new FireworksFestival(at(20.5), 0, 0.5)
  const positions = () =>
    event.rockets.filter((r) => r.mesh.visible).map((r) => r.mesh.instanceMatrix.array.slice())
  assert.equal(event.guests, 0)
  event.update(30, null, true)
  const start = positions()
  assert.ok(start.length >= 3 && start.every((buffer) => buffer.every(Number.isFinite)))
  event.update(30, null, true)
  assert.deepEqual(positions(), start)
  event.update(31, null, true)
  assert.notDeepEqual(positions(), start)
  event.update(31, null, false)
  assert.equal(positions().length, 0)
  assert.equal(event.shimmer.visible, false)
  event.update(1230, null, true)
  assert.equal(positions().length, 0)
  event.update(2730, null, true)
  assert.ok(positions().length)
  event.dispose()
})
