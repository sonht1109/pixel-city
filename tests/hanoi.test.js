import assert from 'node:assert/strict'
import test from 'node:test'
import { area, samples } from '../src/map.js'
import {
  countdownHour,
  crowdHour,
  hanoi,
  hanoiPhase,
  lake,
  clearBy,
  hanoiMoments,
  showEnd,
} from '../src/hanoi.js'
import { LakeShow } from '../src/lake-show.js'
import { liveDay, resolveDay } from '../src/day.js'

const region = area(lake)
const eve = { date: '2026-12-31', hour: countdownHour }

test('the Hoàn Kiếm show spans both sides of local midnight, only near the lake', () => {
  const at = (date, hour) => hanoi(region, { date, hour })
  assert.equal(at(eve.date, 17.99), null)
  assert.equal(at(eve.date, 18).openToTraffic({ way: 599200595 }), false)
  assert.equal(at(eve.date, 18).openToTraffic({ way: 123 }), true)
  assert.equal(at(eve.date, 20).year, 2027)
  assert.equal(at('2026-12-30', 23.99), null)
  assert.equal(at('2027-01-01', 0).year, 2027)
  assert.equal(at('2027-01-01', 9 / 60).year, 2027)
  assert.equal(at('2027-01-01', 0.5).year, 2027)
  assert.equal(at('2027-01-01', 0.55), null)
  assert.equal(at('2027-01-02', 0), null)
  assert.equal(at('2027-12-31', countdownHour).year, 2028)
  assert.ok(hanoi(area(samples[0]), eve))
  assert.equal(hanoi(area({ lat: 16.08, lon: 108.22 }), eve), null)
  assert.equal(hanoiPhase(-10.01, 2027).countdown, null)
})

test('live countdown uses Hanoi seconds even between minute ticks and rejoins after pause', (t) => {
  const midnight = Date.parse('2026-12-31T17:00:00Z')
  const context = { zone: 'Asia/Ho_Chi_Minh', pin: lake, codes: ['VN'] }
  const live = (stamp) => hanoi(region, resolveDay(liveDay, context, stamp), true)
  assert.equal(live(midnight).midnight, midnight)
  t.mock.method(Date, 'now', () => midnight - 1500)
  const scene = new LakeShow(live(Date.now()), 0)
  assert.equal(scene.phase.countdown, 2)
  Date.now.mock.mockImplementation(() => midnight + 300)
  scene.update(1, null, true, true)
  assert.equal(scene.phase.countdown, 2)
  scene.update(1, null, true, false)
  assert.equal(scene.phase.set, 1)
  assert.equal(scene.phase.greeting, true)
  scene.dispose()
})

test('preview plays 10 through 1, then a greeting and lake fireworks with lighting enabled', () => {
  const scene = new LakeShow(hanoi(region, eve), 0.5)
  assert.ok(scene.guests > 200)
  const at = (seconds, lighting = true) => scene.update(30 + seconds, null, lighting)
  for (let i = 0; i < 10; i++) {
    at(i)
    assert.equal(scene.phase.countdown, 10 - i)
    assert.equal(scene.phase.set, 0)
    assert.ok(scene.rockets.every((r) => !r.mesh.visible))
  }
  at(10)
  assert.equal(scene.phase.countdown, null)
  assert.ok(scene.phase.greeting)
  assert.equal(scene.value, 2027)
  assert.ok(scene.rockets.every((r) => r.mesh.visible))
  at(10.5)
  const rocket = scene.rockets[2].mesh
  const burst = rocket.instanceMatrix.array.slice()
  assert.ok(rocket.count > 100 && burst.every(Number.isFinite))
  at(10.5, false)
  assert.ok(!rocket.visible && !scene.reflections.visible)
  at(10.5)
  assert.deepEqual(rocket.instanceMatrix.array, burst)
  at(18)
  assert.ok(!scene.phase.greeting && scene.reflections.visible)
  at(610)
  assert.ok(scene.group.visible && scene.phase.leaving && !rocket.visible)
  scene.dispose()
})

test('the festival picker can visit both halves of a single show across the year boundary', () => {
  const context = { zone: 'Asia/Ho_Chi_Minh', pin: lake, codes: ['VN'], newYearEvent: true }
  for (const year of [2026, 2027]) {
    for (const moment of hanoiMoments(2027)) {
      const now = resolveDay({ ...moment, type: 'auto' }, context, Date.UTC(year, 4, 1))
      assert.equal(now.date, moment.date)
      assert.equal(hanoi(region, now).year, 2027)
    }
  }
})

test('lake guests follow the aisles from their rides and board stopped shuttles on both sides', () => {
  const show = new LakeShow(hanoi(region, eve), 0.5)
  const play = (seconds) => show.play(seconds, false)
  const people = show.trips.guests
  const house = []
  for (const hour of [18, 19, 20, 22, countdownHour]) {
    show.seek(hour)
    house.push(show.guests)
  }
  assert.equal(house[0], 0)
  assert.ok(house.every((count, i) => !i || count > house[i - 1]))
  assert.equal(house.at(-1), people.length)
  for (const side of [-1, 0, 1]) {
    const guest = people.find((g) =>
      side ? !g.ride && Math.sign(g.route.segments[0].x) === side : g.ride,
    )
    for (const time of [guest.start, guest.end - 0.001]) {
      play(time)
      assert.ok(show.walkers.includes(guest) && !guest.standing)
      const ride = show.vehicles.find((v) => {
        const doorX = v.x + (side ? 4.08 : v.stops ? 4 : 0)
        return v.speed === 0 && Math.abs(doorX - guest.x) < 0.01
      })
      assert.ok(ride)
      assert.ok(Math.abs(guest.z - ride.z + (side ? 0.9 : 1.2)) < 0.01)
    }
    play(guest.start + 2)
    assert.ok(guest.z < guest.route.segments[0].z)
    play(0)
    assert.ok(guest.standing && !show.walkers.includes(guest))
    if (side) {
      play(guest.waitAt + 1)
      assert.ok(guest.wait && show.walkers.includes(guest))
    }
    play(guest.end)
    assert.ok(!guest.standing && !show.walkers.includes(guest))
  }
  show.dispose()
})

test('the audience stays through the fireworks and the last shuttle clears before the stage closes', () => {
  for (const [density, traffic] of [
    [0, 0.5],
    [0.5, 0.75],
    [1, 0.5],
    [1, 1],
  ]) {
    const show = new LakeShow(hanoi(region, eve), density, traffic)
    const peak = show.guests
    show.play(showEnd, true)
    assert.equal(show.guests, peak)
    assert.ok(show.trips.guests.every((guest) => guest.standing))
    assert.ok(show.group.visible && !show.reflections.visible)
    show.seek(24.25)
    const positions = () => [...show.vehicles, ...show.walkers].map(({ x, z }) => [x, z])
    const before = positions()
    show.update(10, null, true)
    show.update(11, null, true, true)
    assert.deepEqual(positions(), before)
    show.update(12, null, true)
    assert.notDeepEqual(positions(), before)
    if (density) assert.ok(show.guests < peak && show.guests && show.walkers.length)
    else assert.equal(show.walkers.length, 0)
    show.seek(24.5)
    assert.ok(show.vehicles.length && show.group.visible)
    if (density) assert.ok(show.guests < peak / 4 && show.walkers.length)
    show.play(clearBy, true)
    assert.equal(show.guests + show.walkers.length + show.vehicles.length, 0)
    assert.ok(!show.group.visible)
    show.seek(countdownHour)
    assert.ok(show.group.visible && show.guests === peak && show.phase.countdown === 10)
    show.dispose()
  }
})

test('spectators stand in a wave, bounce on the count and jump highest together at midnight', () => {
  const show = new LakeShow(hanoi(region, eve), 1)
  const seats = show.trips.guests.map((g) => g.seat)
  const poses = show.field.instanceMatrix.array
  const height = (part) => poses[part * 16 + 13]
  show.seek(crowdHour)
  assert.equal(show.seconds, -11)
  const resting = poses.slice()
  const lift = (part) => height(part) - resting[part * 16 + 13]

  show.play(-9.6, true)
  assert.ok(seats.some(({ head }) => lift(head) > 0.25))
  assert.ok(seats.some(({ head }) => lift(head) === 0))
  show.play(-5.5, true)
  assert.ok(seats.every(({ head }) => lift(head) > 0.3))
  assert.ok(seats.every(({ limbs }) => limbs.some(({ arm }) => lift(arm) > 1)))
  const hands = poses.slice()
  show.play(-5, true)
  assert.ok(
    seats.some(({ limbs }) =>
      limbs.some(({ arm }) => hands[arm * 16 + 12] !== poses[arm * 16 + 12]),
    ),
  )
  const hops = seats.map(({ head }) => lift(head))
  assert.ok(Math.min(...hops) > 0.4 && Math.max(...hops) - Math.min(...hops) > 0.1)
  const highest = Math.max(...hops)
  show.play(0, true)
  assert.ok(
    seats.every(
      ({ head, limbs }) => lift(head) > highest && limbs.every(({ arm }) => lift(arm) > 1.5),
    ),
  )
  assert.ok(poses.every(Number.isFinite))
  assert.ok(show.sticks.visible && show.sticks.count === seats.length)
  assert.ok(show.sticks.instanceMatrix.array.every(Number.isFinite))
  show.play(14, true)
  assert.deepEqual(poses, resting)
  assert.ok(!show.sticks.visible)
  show.dispose()
})

test('cheers follow pause and replay without changing the attendance or boarding poses', () => {
  const show = new LakeShow(hanoi(region, eve), 0.5)
  const poses = show.field.instanceMatrix.array
  show.update(30, null, true)
  show.update(35, null, true)
  const cheering = poses.slice()
  const lights = show.sticks.instanceMatrix.array.slice()
  show.update(35, null, false, true)
  assert.deepEqual(poses, cheering)
  assert.ok(!show.sticks.visible)
  show.update(35, null, true, true)
  assert.deepEqual(show.sticks.instanceMatrix.array, lights)
  show.seek(24.25)
  const leaving = new LakeShow(hanoi(region, { date: '2027-01-01', hour: 0.25 }), 0.5)
  assert.deepEqual(poses, leaving.field.instanceMatrix.array)
  assert.ok(!show.sticks.visible)
  show.play(-5, true)
  assert.deepEqual(poses, cheering)
  const empty = new LakeShow(hanoi(region, eve), 0)
  empty.play(0, true)
  assert.equal(empty.sticks.visible, false)
  for (const event of [show, leaving, empty]) event.dispose()
})
