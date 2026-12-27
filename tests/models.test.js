import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars.js'
import { maxBoxes, pedestrian, signalPosition, trafficLight, vehicle } from '../src/models.js'
import { phaseTime } from '../src/network.js'
import { mixFor, skinWeightsFor, weighted } from '../src/regions.js'
import { Traffic } from '../src/traffic.js'
import { BIKE, BUS, CAR, CYCLO, TUKTUK, kinds, lampDepth, roomyModels } from '../src/vehicles.js'
import { dress, ride } from '../src/wardrobe.js'
import { featuresContaining } from '@rapideditor/country-coder'
import { samples } from '../src/map.js'
import { Walkers } from '../src/walkers.js'

const world = mixFor()
const vietnam = mixFor(['VN', '035'])
const thailand = mixFor(['TH', '035'])
const mixes = [world, vietnam, thailand]
const outfits = ['hot', 'mild', 'cool', 'cold'].flatMap((tier) =>
  [false, true].map((rain) => ({ tier, rain, sunny: !rain })),
)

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

test('regional presets change only looks and stay consistent across reloads', () => {
  function crowd(regionCodes) {
    const walkers = new Walkers({ roads: [], edges: [], sim: { paths: [] }, regionCodes })
    for (let i = 0; i < 240; i++) walkers.add(null)
    return walkers.people
  }
  const fallback = crowd()
  const eastAsia = crowd(['030'])
  const southAmerica = crowd(['005'])
  assert.deepEqual(crowd(['unknown']), fallback)
  assert.deepEqual(crowd(['030']), eastAsia)
  assert.notDeepEqual(eastAsia, southAmerica)
  const withoutLooks = ({ skin, mix, party, ...walker }) => walker
  for (const people of [eastAsia, southAmerica]) {
    assert.deepEqual(people.map(withoutLooks), fallback.map(withoutLooks))
    assert.deepEqual(new Set(people.map((w) => w.skin)), new Set([0, 1, 2, 3]))
  }
})

test('all vehicle variants fit the footprint reserved by traffic', () => {
  for (const [kind, { half, width }] of kinds.entries()) {
    let boxes = 0
    const check = (x, y, length, height, depth, color, side = 0, tilt = 0) => {
      const span = Math.abs(length * Math.cos(tilt)) + Math.abs(height * Math.sin(tilt))
      assert.ok(Math.abs(x) + span / 2 <= half + lampDepth + 1e-6)
      assert.ok(Math.abs(side) + depth / 2 <= width + 1e-6)
      assert.ok(Number.isInteger(color))
    }
    const parts = { wheel: check, cabin: check, lamp: check, pool() {}, shadow() {} }
    parts.box = (...args) => {
      boxes++
      check(...args)
    }
    for (const mix of mixes) {
      const models =
        kind === CAR
          ? { ...mix.cars, garbage: 1, ambulance: 1, police: 1 }
          : kind === BIKE
            ? mix.frames
            : { none: 1 }
      const { taxis: taxi, couriers: delivery, bikeTaxis: biketaxi } = mix.brands
      const fleets = { taxi, delivery, biketaxi }
      for (const model of Object.keys(models))
        for (const brand of kind === BUS ? mix.brands.buses : (fleets[model] ?? [null]))
          for (const pillion of roomyModels.includes(model) ? [false, true] : [false])
            for (const clothing of outfits)
              for (let i = 0; i < 20; i++) {
                boxes = 0
                const style = i * 104729
                const emergency =
                  ['ambulance', 'police'].includes(model) || (model === 'sport' && i % 3 === 0)
                const racer = model === 'sport' && i % 3 === 1
                vehicle(
                  parts,
                  {
                    kind,
                    model,
                    brand,
                    mix,
                    style,
                    pillion,
                    emergency,
                    racer,
                    skin: i % 4,
                    color: i % 8,
                    speed: 5,
                  },
                  clothing,
                  (i % 3) - 1,
                )
                assert.ok(boxes <= maxBoxes.vehicle, `${model} uses ${boxes} boxes`)
              }
    }
  }
})

test('outfits and rides follow the region', () => {
  const crowd = (mix, clothing) =>
    Array.from({ length: 600 }, (_, i) => dress({ style: i * 7919, mix }, clothing))
  const mild = { tier: 'mild', rain: false, sunny: true }
  const hot = { ...mild, tier: 'hot' }
  const wears = (mix, clothing, test) => crowd(mix, clothing).some(test)
  for (const [clothing, test] of [
    [mild, (o) => o.bottom === 'aodai'],
    [mild, (o) => o.hat === 'nonla'],
    [hot, (o) => o.cut === 'sun'],
  ]) {
    assert.ok(wears(vietnam, clothing, test))
    for (const mix of [world, thailand]) assert.ok(!wears(mix, clothing, test))
  }
  // Sun jackets and shades go away after dark.
  assert.ok(!wears(vietnam, { ...hot, sunny: false }, (o) => o.cut === 'sun' || o.shades))

  function trips(regionCodes) {
    const sim = new Traffic([], 0, 0, false, 721, regionCodes)
    // Leave each road empty, so every trip starts.
    sim.space.reserve = () => null
    const edge = { a: { x: 0, z: 0 }, b: { x: 60, z: 0 }, dx: 1, dz: 0, length: 60, limit: 9 }
    Object.assign(edge, { count: 1, laneWidth: 3.5, width: 7, level: 0 })
    return Array.from({ length: 600 }, () => sim.spawn({ path: [edge], modes: 3 }))
  }
  const share = (list, test) => list.filter(test).length / list.length
  const kindsOf = (list) => new Set(list.map((v) => v.kind))
  const twoWheels = (v) => v.kind === BIKE || v.kind === CYCLO
  for (const [code, bikes, own, foreign] of [
    ['VN', 0.75, CYCLO, TUKTUK],
    ['TH', 0.5, TUKTUK, CYCLO],
    ['FR', 0.32, CAR, TUKTUK],
  ]) {
    const list = trips([code])
    const { brands, cars: bodies } = mixFor([code])
    assert.ok(Math.abs(share(list, twoWheels) - bikes) < 0.06)
    assert.ok(kindsOf(list).has(own) && !kindsOf(list).has(foreign))
    assert.equal(
      list.some((v) => v.model === 'mini'),
      code === 'VN',
    )
    for (const v of list) {
      if (v.kind === CAR) assert.ok(bodies[v.model] && (cars[v.model] || v.model === 'taxi'))
      if (v.model === 'taxi') assert.ok(brands.taxis.includes(v.brand))
      if (v.model === 'delivery') assert.ok(brands.couriers.includes(v.brand))
      if (v.model === 'biketaxi') assert.ok(brands.bikeTaxis.includes(v.brand))
    }
  }
  assert.equal(vietnam.brands.buses.length, 1)
  assert.equal(weighted({ a: 0, b: 1 }, 0), 'b')
})

test('only walkers carry umbrellas and everyone dresses for the weather', () => {
  const render = (clothing) => {
    const riders = [],
      walkers = []
    let umbrellas = 0
    const parts = {
      shadow() {},
      pool() {},
      wheel() {},
      lamp() {},
      umbrella: () => umbrellas++,
      box: (...args) => riders.push(args),
    }
    for (const mix of [world, vietnam])
      for (let i = 0; i < 200; i++)
        vehicle(
          parts,
          { kind: BIKE, model: 'wave', mix, style: i * 7919, skin: 1, speed: 5, color: 0 },
          clothing,
        )
    assert.equal(umbrellas, 0)
    parts.box = (...args) => {
      assert.ok(Number.isInteger(args[5]))
      walkers.push(args)
    }
    for (const mix of [world, vietnam])
      for (let i = 0; i < 1000; i++) {
        const before = walkers.length
        const walker = { style: i * 7919, mix, skin: 1, speed: 1.2, walked: 1, wait: 0 }
        walker.role = [undefined, 'worker', 'student', 'shopper'][i % 4]
        pedestrian(parts, walker, clothing)
        assert.ok(walkers.length - before <= maxBoxes.walker)
      }
    if (clothing.rain) assert.ok(umbrellas > 400 && umbrellas < 1800)
    else assert.equal(umbrellas, 0)
    return { riders, walkers }
  }
  const drawn = outfits.map(render)
  for (const actors of ['walkers', 'riders'])
    for (let i = 1; i < drawn.length; i++)
      assert.notDeepEqual(drawn[i][actors], drawn[i - 1][actors])
})

test('a waiting passenger waves with one arm while keeping both feet still', () => {
  for (const clothing of outfits) {
    const w = { style: 7919, mix: vietnam, skin: 1, speed: 1.6, walked: 2, wait: true }
    const pose = (wave) => {
      const boxes = []
      pedestrian(
        { shadow() {}, umbrella() {}, box: (...args) => boxes.push(args) },
        { ...w, wave },
        clothing,
      )
      assert.ok(boxes.length <= maxBoxes.walker)
      return boxes
    }
    const start = pose(0.2)
    const end = pose(0.6)
    assert.deepEqual(
      start.filter((b) => b[1] < 0.7),
      end.filter((b) => b[1] < 0.7),
    )
    assert.notDeepEqual(start, end)
  }
})

test('everyone on two wheels wears a raincoat in rain, in brand colors on a bike taxi', () => {
  const wet = outfits.filter((o) => o.rain)
  const dry = outfits.filter((o) => !o.rain)
  for (const mix of mixes)
    for (let i = 0; i < 200; i++) {
      const v = { style: i * 7919, mix }
      for (const clothing of wet)
        for (const o of ride(v, clothing)) assert.ok(o.raincoat && !o.skirt)
      for (const brand of [...mix.brands.couriers, ...(mix.brands.bikeTaxis ?? [])]) {
        const branded = { ...v, brand }
        for (const clothing of wet)
          for (const o of ride(branded, clothing)) assert.ok(o.raincoat && o.top === brand.color)
        for (const clothing of dry) {
          const [rider, passenger] = ride(branded, clothing)
          assert.equal(rider.top, brand.color)
          assert.equal(passenger.top, ride(v, clothing)[1].top)
          assert.ok(!rider.raincoat && !passenger.raincoat)
        }
      }
    }
})

test('workers wear office clothes with a bag and students wear a uniform with a backpack', () => {
  const crowd = (role, mix, clothing) =>
    Array.from({ length: 300 }, (_, i) => dress({ style: i * 7919, mix, role }, clothing))
  const cuts = (list) => new Set(list.map((o) => o.cut))
  for (const mix of mixes)
    for (const clothing of outfits) {
      const workers = crowd('worker', mix, clothing)
      assert.ok(workers.every((o) => ['briefcase', 'tote', 'backpack'].includes(o.bag)))
      const students = crowd('student', mix, clothing)
      if (clothing.rain)
        assert.ok(students.every((o) => o.bag === 'backpack' || o.cut === 'poncho'))
      else {
        assert.ok(students.every((o) => o.bag === 'backpack'))
        assert.equal(cuts(students).size, 1)
        assert.ok(crowd('shopper', mix, clothing).every((o) => o.bag === 'shopping'))
      }
    }
  const mild = { tier: 'mild', rain: false, sunny: true }
  assert.deepEqual(
    cuts(crowd('worker', vietnam, mild)),
    new Set(['blouse', 'vest', 'suit', 'office']),
  )
  assert.equal(crowd('student', vietnam, mild)[0].trim, 0xe5352b, 'pupils in Vietnam wear a scarf')
  assert.notEqual(crowd('student', thailand, mild)[0].trim, 0xe5352b)
})

test('a walker keeps the same hair and body as the weather changes', () => {
  for (let i = 0; i < 200; i++) {
    const worn = outfits.map((clothing) => dress({ style: i * 7919, mix: vietnam }, clothing))
    assert.equal(new Set(worn.map((o) => o.sex + o.hairColor)).size, 1)
    assert.deepEqual(worn[0], dress({ style: i * 7919, mix: vietnam }, outfits[0]))
  }
})

test('walkers swing their limbs in motion and stand still while waiting', () => {
  const pose = (walked, wait) => {
    const boxes = []
    pedestrian(
      { box: (...args) => boxes.push(args), shadow() {} },
      { style: 0, skin: 1, speed: 1.2, walked, wait },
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
    let reflected,
      boxes = 0
    trafficLight(
      {
        box: () => boxes++,
        shadow() {},
        lens: (x, y, l, h, d, color) => lenses.push({ y, l, h, d, color }),
        pool: (x, y, l, h, d, color) => {
          reflected = color
        },
      },
      edge,
      time,
    )
    assert.ok(boxes <= maxBoxes.signal)
    assert.ok(lenses.length <= 12)
    const lit = lenses.filter((lens) => lens.color === reflected)
    const front = lit.filter(({ l, d }) => l > d)
    const side = lit.find(({ l, d }) => d > l)
    assert.ok(new Set(front.map(({ h }) => h)).size > 1, 'stepped front lens')
    assert.ok(side && front.every(({ y }) => y === side.y), 'matching side light')
    return side.y
  }
  const red = phaseTime - edge.signal.offset
  const bottom = activeHeight(red - 2)
  const middle = activeHeight(red - 1)
  const top = activeHeight(red)
  assert.ok(top > middle && middle > bottom)
  assert.equal(activeHeight(red + phaseTime), bottom)
})
