import assert from 'node:assert/strict'
import test from 'node:test'
import { atmosphere, defaultLook } from '../src/atmosphere.js'
import { streets } from '../src/geometry.js'

test('streetlights follow the picked hour through midnight, regardless of sky and weather', () => {
  for (const time of ['auto', 'day', 'night']) {
    const lit = (hour) =>
      atmosphere({ ...defaultLook, time, weather: 'fog' }, { hour }).streetlights
    assert.equal(lit(17 + 59 / 60), false)
    assert.equal(lit(18), true)
    assert.equal(lit(23.75), true)
    assert.equal(lit(0), true)
    assert.equal(lit(5 + 59 / 60), true)
    assert.equal(lit(6), false)
  }
})

test('each tile owns its roadside poles even when their lamps extend across the boundary', () => {
  const road = {
    way: 1,
    a: { id: 1, x: 10, z: 4 },
    b: { id: 2, x: 70, z: 4 },
    length: 60,
    major: true,
    base: 10,
    width: 10,
    lanes: 2,
  }
  const nearby = [road]
  const north = { nearby, bounds: [0, -250, 250, 0] }
  const south = { nearby, bounds: [0, 0, 250, 250] }
  const first = streets([road], south).streetlights
  const second = streets([], north).streetlights
  assert.equal(first.length, 4)
  assert.equal(second.length, 4)
  assert.deepEqual([...first, ...second], [...streets([road]).streetlights])
  for (const [, height, z] of [first, second]) {
    assert.ok(height > 7)
    assert.ok(z > 0 && z < 9)
  }
  const water = [
    [
      [0, -10],
      [100, -10],
      [100, 0],
      [0, 0],
    ],
  ]
  assert.equal(streets([], { ...north, water }).streetlights.length, 0)
  assert.equal(streets([{ ...road, bridge: true }]).streetlights.length, 0)
  assert.equal(streets([{ ...road, level: -1 }]).streetlights.length, 0)
  assert.equal(streets([{ ...road, base: 0 }]).streetlights.length, 0)
})
