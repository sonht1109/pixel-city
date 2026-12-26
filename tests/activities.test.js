import assert from 'node:assert/strict'
import test from 'node:test'
import { graph, green, Traffic } from '../src/traffic.js'
import { Walkers } from '../src/walkers.js'
import { cellAt } from '../src/occupancy.js'
import { ride } from '../src/wardrobe.js'
import { taxiTrip } from '../src/taxis.js'
import { rng } from '../src/map.js'
import { scenery } from '../src/geometry.js'

function street({
  left = false,
  modes = 3,
  signal = false,
  rail,
  one = false,
  buildings = [],
} = {}) {
  const points = [-120, 0, 120].map((x, id) => ({
    x,
    z: 0,
    id,
    tag: signal && x === 0 ? 'traffic_signals' : undefined,
  }))
  const roads = [0, 1].map((i) => ({
    a: points[i],
    b: points[i + 1],
    length: 120,
    base: 6,
    width: 7,
    modes,
    walk: true,
    way: 1,
    one,
    forward: { count: one ? 2 : 1, limit: 12 },
  }))
  const edges = graph(roads, [], new Map([[1, rail]]))
  const sim = new Traffic([], 0, 0, left, 721, ['VN'], { buildings })
  const route = { path: edges.filter((e) => e.dx > 0), modes }
  sim.paths = [route]
  return { sim, route, roads, edges }
}

test('both taxi fleets greet at the curb, carry one passenger and say goodbye at a different door', () => {
  for (const left of [false, true])
    for (const modes of [1, 2]) {
      const { sim, route, roads, edges } = street({ left, modes })
      sim.mix = { ...sim.mix, cars: { taxi: 1 }, frames: { biketaxi: 1 } }
      const buildings = [-60, 60].map((x) => ({
        uses: ['home'],
        size: 1,
        h: 24,
        path: [
          [-5, 8],
          [5, 8],
          [5, 15],
          [-5, 15],
        ].map(([dx, z]) => ({ x: x + dx, z: z * sim.side })),
      }))
      const { doors } = new Walkers({ sim, roads, edges, buildings })
      assert.equal(doors.length, 2)
      const taxi = sim.spawn(route)
      assert.deepEqual(
        taxi.stops?.map((s) => doors.indexOf(s.door)),
        [0, 1],
      )
      const speech = new Set()
      let aboard = false
      const visited = new Set()
      for (let i = 0; i < 1500 && sim.cars.length; i++) {
        sim.step(0.05, 0)
        if (taxi.pillion) {
          assert.ok(speech.has('Hello!'))
          aboard = true
        }
        const stop = taxi.stops[0]
        const w = stop?.person
        if (!w) continue
        assert.equal(taxi.speed, 0)
        assert.equal(Math.sign(w.z), sim.side)
        assert.equal(taxi.pillion, false)
        if (w.text) speech.add(w.text)
        if (Math.hypot(w.x - stop.door.inside.x, w.z - stop.door.inside.z) < 0.2)
          visited.add(stop.door)
        if (!stop.pickup) assert.ok(aboard)
      }
      assert.deepEqual([...speech], ['Hello!', 'Thanks, bye!'])
      assert.deepEqual(
        [...visited].map((d) => doors.indexOf(d)),
        [0, 1],
      )
      assert.equal(sim.finished, 1)
      for (const cell of sim.space.cells.values()) assert.equal(cell.size, 0)
    }
})

test('a tall entrance gets more rides and a taxi needs two reachable stops ahead', () => {
  const stops = [20, 60, 100].map((d, i) => ({ d, door: {}, weight: i === 1 ? 5 : 1 }))
  assert.equal(
    taxiTrip(stops, 55, () => 0),
    undefined,
  )
  const random = rng(125)
  let tall = 0
  for (let i = 0; i < 100; i++)
    if (taxiTrip(stops, 0, random).some((s) => s.door === stops[1].door)) tall++
  assert.ok(tall > 80 && tall < 100)
})

test('emergency calls pass red signals only after crossings and train tracks clear', () => {
  for (const model of ['ambulance', 'police']) {
    const rail = { y: 0, passes: [{ from: 30, to: 46, period: 120 }] }
    const { sim, route } = street({ signal: true, modes: 1, rail })
    sim.time = 30
    sim.nextCall = 30
    sim.events = () => (model === 'ambulance' ? 0 : 0.9)
    const v = sim.spawn(route)
    assert.equal(v.model, model)
    let fastest = 0
    for (let i = 0; i < 300; i++) {
      sim.step(0.05, 0)
      fastest = Math.max(fastest, v.speed)
    }
    assert.equal(v.speed, 0)
    assert.equal(v.index, 0)
    if (model === 'ambulance') assert.ok(fastest > 16)
    const person = { walker: true, claims: [], version: 0 }
    sim.space.claim(
      person,
      { x: 0, z: 1.75, y: 0, h: 1, w: 1, c: 1, s: 0, cell: cellAt(0, 1.75) },
      Infinity,
    )
    for (let i = 0; i < 60; i++) sim.step(0.05, 0)
    assert.equal(v.index, 0)
    sim.space.release(person, Infinity)
    person.version++
    for (let i = 0; i < 70; i++) sim.step(0.05, 0)
    assert.equal(green(route.path[0], sim.time), false)
    assert.equal(v.index, 1)
    assert.ok(sim.nextCall > sim.time)
  }
})

const skyline = [{ h: 42 }, { h: 45 }, { h: 60 }]

test('races need three tall buildings even on a clear motorbike route', () => {
  for (const buildings of [[], skyline.slice(1), [...skyline.slice(1), { h: 41.9 }]]) {
    const { sim } = street({ buildings })
    sim.raceNight(2)
    sim.reset()
    sim.raceNight(3)
    assert.equal(sim.race, null)
    assert.equal(sim.cars.length, 0)
  }
  const { sim } = street({ buildings: skyline })
  sim.reset()
  sim.raceNight(2)
  assert.ok(sim.race)
})

test('a night race weaves, honks repeatedly, runs a red and clears its reservations', () => {
  for (const one of [false, true])
    for (const left of [false, true]) {
      const { sim, route } = street({ left, one, signal: true, buildings: skyline })
      sim.events = () => (one ? 0.9 : 0.1)
      sim.time = 30
      for (const hour of [undefined, 0, 1.99, 6, 23]) {
        sim.raceNight(hour)
        assert.equal(sim.race, null)
      }
      sim.raceNight(2)
      sim.raceNight(3)
      const pack = sim.race.riders
      assert.equal(sim.cars.length, one ? 3 : 4)
      const lead = pack[0]
      for (const v of pack)
        assert.equal(ride(v, { tier: 'mild' })[0].helmet, v.racer ? 'bare' : 'full')
      let honks = 0,
        change = false,
        ranRed = false
      for (let i = 0; i < 900 && sim.cars.length; i++) {
        sim.step(0.05, 0)
        if (lead.honk === sim.time) honks++
        if (lead.index === 1 && !green(route.path[0], sim.time)) ranRed = true
        const { z } = sim.position(lead)
        if (one ? z > 1 : z * sim.side < 0) change = true
      }
      assert.ok(change && ranRed && honks >= 2)
      assert.equal(sim.race, null)
      assert.equal(sim.finished, pack.length)
      assert.equal(sim.space.active.size, 0)
      for (const cell of sim.space.cells.values()) assert.equal(cell.size, 0)
      sim.raceNight(4)
      assert.equal(sim.race, null)
      sim.reset()
      sim.paths = [{ ...route, modes: 1 }]
      sim.raceNight(3)
      assert.ok(!sim.race)
    }
})

test('tree variations share a fixed box budget and are stable across rebuilds', () => {
  const trees = Array.from({ length: 60 }, (_, id) => ({ id, x: 10 * id, z: 5 }))
  const render = () => scenery({ trees, shapes: [] }).boxes
  const boxes = render()
  assert.deepEqual(boxes, render())
  assert.equal(boxes.length, trees.length * 4 * 8)
  const shapes = new Set()
  for (let i = 0; i < boxes.length; i += 32)
    shapes.add(Math.round((boxes[i + 11] / boxes[i + 3]) * 1000))
  assert.equal(shapes.size, 4)
})

test('a race stays on its side when the oncoming lane is occupied', () => {
  const { sim, edges } = street({ buildings: skyline })
  sim.events = () => 0.1
  sim.raceNight(3)
  const lead = sim.race.riders[0]
  const oncoming = sim.spawn({ path: edges.filter((e) => e.dx < 0).reverse(), modes: 1 }, 0.68)
  oncoming.max = 0
  for (let i = 0; i < 80; i++) {
    sim.step(0.05, 0)
    const { x, z } = sim.position(lead)
    if (x <= sim.position(oncoming).x + 4) assert.ok(z > 0)
  }
  assert.ok(sim.position(lead).x > sim.position(oncoming).x)
})

test('a blocked pickup cancels the trip without leaving a passenger or a parked taxi', () => {
  const { sim, route, roads, edges } = street({ modes: 1 })
  const buildings = [-60, 60].map((x) => ({
    uses: ['home'],
    size: 1,
    h: 10,
    path: [
      [-5, 8],
      [5, 8],
      [5, 15],
      [-5, 15],
    ].map(([dx, z]) => ({ x: x + dx, z })),
  }))
  new Walkers({ sim, roads, edges, buildings })
  const taxi = sim.spawn(route)
  assert.equal(taxi.stops.length, 2)
  const { x, z } = taxi.stops[0].door.node
  sim.space.claim(
    { walker: true, claims: [] },
    { x, z, y: 0, h: 0.35, w: 0.35, c: 1, s: 0, cell: cellAt(x, z) },
    Infinity,
  )
  for (let i = 0; i < 800 && sim.cars.length; i++) {
    sim.step(0.05, 0)
    assert.ok(!taxi.pillion && !taxi.stops[0]?.person)
  }
  assert.equal(sim.finished, 1)
})
