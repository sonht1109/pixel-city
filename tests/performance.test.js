import assert from 'node:assert/strict'
import test from 'node:test'
import { frameLimiter, loadPerformance, presetName, presets } from '../src/performance.js'
import { remember } from '../src/preferences.js'
import { vehicle } from '../src/models.js'
import { kinds, lampDepth } from '../src/vehicles.js'

test('Balanced fills in missing preferences and respects earlier graphics choices', () => {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
  }
  assert.equal(presetName(loadPerformance(storage)), 'balanced')
  remember('quality', 'high', storage)
  remember('show-bubbles', false, storage)
  remember('shadows', true, storage)
  remember('fps', '-30', storage)
  remember('traffic', 'invalid', storage)
  const saved = loadPerformance(storage)
  assert.deepEqual(saved, {
    ...presets.balanced,
    quality: 'high',
    'show-bubbles': false,
    shadows: true,
  })
  assert.equal(presetName(saved), 'custom')
  for (const [name, preset] of Object.entries(presets)) {
    for (const [key, value] of Object.entries(preset)) remember(key, value, storage)
    assert.equal(presetName(loadPerformance(storage)), name)
  }
})

test('frame caps work on different refresh rates without catch-up bursts', () => {
  for (const hz of [60, 90, 120, 144]) {
    for (const fps of [0, 15, 30, 60]) {
      const due = frameLimiter()
      let count = 0
      for (let i = 0; i < hz * 2; i++) if (due((i * 1000) / hz, fps)) count++
      assert.equal(count, (fps || hz) * 2)
      assert.ok(due(5000, fps))
      assert.equal(due(5001, fps), !fps)
      assert.ok(due(5002, 0))
    }
  }
})

test('simplified vehicles use few parts and stay in their reserved footprint', () => {
  for (const [kind, { half, width }] of kinds.entries()) {
    let count = 0
    function part(x, y, length, height, depth, color, side = 0) {
      assert.ok(Math.abs(x) + length / 2 <= half + lampDepth + 1e-6)
      assert.ok(Math.abs(side) + depth / 2 <= width + 1e-6)
      assert.ok(Number.isInteger(color))
      count++
    }
    const parts = { detailed: false, box: part, wheel: part, lamp: part, shadow() {}, pool() {} }
    vehicle(parts, { kind, color: 1, skin: 2, speed: 5 }, {}, 1)
    assert.ok(count > 0 && count <= 10)
  }
})
