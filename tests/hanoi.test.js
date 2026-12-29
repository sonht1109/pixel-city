import assert from 'node:assert/strict'
import test from 'node:test'
import { area, samples } from '../src/map.js'
import { countdownHour, hanoi, hanoiPhase, lake } from '../src/hanoi.js'
import { LakeShow } from '../src/lake-show.js'
import { liveDay, resolveDay } from '../src/day.js'

const region = area(lake)
const eve = { date: '2026-12-31', hour: countdownHour }

test('the Hoàn Kiếm show spans both sides of local midnight, only near the lake', () => {
  const at = (date, hour) => hanoi(region, { date, hour })
  assert.equal(at(eve.date, 19.99), null)
  assert.equal(at(eve.date, 20).year, 2027)
  assert.equal(at('2026-12-30', 23.99), null)
  assert.equal(at('2027-01-01', 0).year, 2027)
  assert.equal(at('2027-01-01', 9 / 60).year, 2027)
  assert.equal(at('2027-01-01', 10 / 60), null)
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
  assert.ok(!scene.group.visible && !rocket.visible)
  scene.dispose()
})
