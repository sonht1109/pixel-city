import assert from 'node:assert/strict'
import test from 'node:test'
import { pedestrian, signalPosition, trafficLight, vehicle } from '../src/models.js'
import { phaseTime } from '../src/network.js'
import { BIKE, kinds, lampDepth } from '../src/vehicles.js'
import { featuresContaining } from '@rapideditor/country-coder'
import { samples } from '../src/map.js'
import { Walkers, skinWeightsFor } from '../src/walkers.js'

test('pins select the most specific available preset across world regions', () => {
  const weightsAt = (lon, lat) =>
    skinWeightsFor(featuresContaining([lon, lat]).map((f) => f.properties.id))
  for (const [lon, lat, code] of [
    [139.7, 35.68, '030'], // Tokyo
    [77.21, 28.61, '034'], // Delhi
    [36.82, -1.29, '202'], // Nairobi
    [31.24, 30.04, '015'], // Cairo
    [-0.12, 51.51, '150'], // London
    [-73.98, 40.76, '021'], // New York
    [-46.63, -23.55, '005'], // São Paulo
    [-61.5, 16.2, '029'], // Guadeloupe
    [151.21, -33.87, '053'], // Sydney
  ]) {
    const weights = weightsAt(lon, lat)
    assert.deepEqual(weights, skinWeightsFor([code]))
    assert.notDeepEqual(weights, skinWeightsFor())
    assert.ok(weights.every((weight) => weight > 0))
  }
  for (const { lon, lat, regionCodes } of samples)
    assert.deepEqual(weightsAt(lon, lat), skinWeightsFor(regionCodes))
  assert.deepEqual(weightsAt(0, 0), [1, 1, 1, 1])
})

test('regional presets change only the skin mix and stay consistent across reloads', () => {
  function crowd(regionCodes) {
    const walkers = new Walkers({ roads: [], edges: [], sim: { paths: [] }, regionCodes })
    return Array.from({ length: 240 }, () => walkers.add(null))
  }
  const fallback = crowd()
  const eastAsia = crowd(['030'])
  const southAmerica = crowd(['005'])
  assert.deepEqual(crowd(['unknown']), fallback)
  assert.deepEqual(crowd(['030']), eastAsia)
  assert.notDeepEqual(eastAsia, southAmerica)
  const withoutSkin = ({ skin, ...walker }) => walker
  for (const people of [eastAsia, southAmerica]) {
    assert.deepEqual(people.map(withoutSkin), fallback.map(withoutSkin))
    assert.deepEqual(new Set(people.map((w) => w.skin)), new Set([0, 1, 2, 3]))
  }
})

test('all vehicle variants fit the footprint reserved by traffic', () => {
  for (const [kind, { half, width }] of kinds.entries()) {
    const check = (x, y, length, height, depth, color, side = 0, tilt = 0) => {
      const span = Math.abs(length * Math.cos(tilt)) + Math.abs(height * Math.sin(tilt))
      assert.ok(Math.abs(x) + span / 2 <= half + lampDepth + 1e-6)
      assert.ok(Math.abs(side) + depth / 2 <= width + 1e-6)
    }
    const parts = { box: check, wheel: check, cabin: check, lamp: check, pool() {}, shadow() {} }
    for (let color = 0; color < 8; color++)
      for (const clothing of [{}, { cold: true }, { rain: true }, { cold: true, rain: true }])
        vehicle(parts, { kind, color, speed: 5 }, clothing)
  }
})

test('only walkers carry umbrellas and both walkers and riders change outerwear', () => {
  const render = (clothing) => {
    const rider = [],
      walker = [],
      umbrellas = []
    const parts = {
      shadow() {},
      pool() {},
      wheel() {},
      lamp() {},
      umbrella: (...args) => umbrellas.push(args),
      box: (...args) => rider.push(args),
    }
    vehicle(parts, { kind: BIKE, speed: 5, color: 0 }, clothing)
    assert.equal(umbrellas.length, 0)
    parts.box = (...args) => walker.push(args)
    pedestrian(parts, { color: 0, skin: 1, speed: 1.2, walked: 1, wait: 0 }, clothing)
    assert.equal(umbrellas.length, clothing.rain ? 1 : 0)
    assert.ok(walker.length <= 26)
    return { rider, walker }
  }
  const warm = render({})
  const cold = render({ cold: true })
  const rain = render({ rain: true })
  const winterRain = render({ rain: true, cold: true })
  for (const actor of ['walker', 'rider']) {
    assert.notDeepEqual(cold[actor], warm[actor])
    assert.notDeepEqual(rain[actor], cold[actor])
    assert.notDeepEqual(winterRain[actor], rain[actor])
  }
})

test('walkers swing their limbs in motion and stand still while waiting', () => {
  const pose = (walked, wait) => {
    const boxes = []
    pedestrian(
      { box: (...args) => boxes.push(args), shadow() {} },
      { color: 0, skin: 1, speed: 1.2, walked, wait },
    )
    return boxes
  }
  assert.notDeepEqual(pose(1, 0), pose(1.3, 0))
  assert.deepEqual(pose(1, 1), pose(1.3, 1))
  assert.ok(pose(1, 1).every((part) => !part[7]))
})

test('signal lenses and reflected light follow the offset junction clock', () => {
  const edge = { b: { x: 3, z: 0 }, dx: 1, dz: 0, post: 4, yB: 5, phase: 0, signal: { offset: 3 } }
  assert.equal(signalPosition(edge, 1).z, 4)
  assert.equal(signalPosition(edge, -1).z, -4)
  assert.equal(signalPosition(edge, 1).y, 5)
  function activeHeight(time) {
    const lenses = []
    let reflected
    trafficLight(
      {
        box() {},
        shadow() {},
        lens: (x, y, l, h, d, color) => lenses.push({ y, color }),
        pool: (x, y, l, h, d, color) => {
          reflected = color
        },
      },
      edge,
      time,
    )
    return lenses.find((lens) => lens.color === reflected).y
  }
  const red = phaseTime - edge.signal.offset
  const bottom = activeHeight(red - 2)
  const middle = activeHeight(red - 1)
  const top = activeHeight(red)
  assert.ok(top > middle && middle > bottom)
  assert.equal(activeHeight(red + phaseTime), bottom)
})
