import assert from 'node:assert/strict'
import test from 'node:test'
import { collectionRun, collector } from '../src/collection.js'
import { cellAt } from '../src/occupancy.js'
import { graph, Traffic } from '../src/traffic.js'

function street(left = false) {
  const a = { id: 1, x: -100, z: 0 },
    b = { id: 2, x: 100, z: 0 }
  const [edge] = graph([{ a, b, way: 1, length: 200, modes: 1, width: 6 }])
  const sim = new Traffic([], 0, 0, left)
  sim.paths = [{ path: [edge], modes: 1 }]
  sim.bins = [
    { x: 1, z: 4.65, way: 1 },
    { x: 1, z: -4.65, way: 1 },
  ]
  return sim
}

test('live and preview runs need at least one reachable bin', () => {
  for (const preview of [false, true]) {
    const sim = street()
    const [bin] = sim.bins
    for (const bins of [[], [{ ...bin, way: null }], [{ ...bin, z: 20 }]]) {
      sim.bins = bins
      sim.midnight(preview)
      sim.step(0.05, 0)
      assert.equal(sim.collection, null)
      assert.equal(sim.cars.length, 0)
    }
    sim.bins = [bin]
    sim.midnight(preview)
    sim.step(0.05, 0)
    assert.equal(sim.collection.truck.model, 'garbage')
  }
})

test('one truck holds its lane while a worker collects the sack on the driving side', () => {
  for (const left of [false, true]) {
    const sim = street(left)
    const bin = sim.bins[Number(left)]
    sim.midnight()
    sim.step(0.05, 0)
    sim.midnight()
    assert.equal(sim.cars.length, 1)
    const [truck] = sim.cars
    assert.equal(sim.collection.truck, truck)
    assert.equal(truck.model, 'garbage')
    assert.equal(truck.stops[0].bin, bin)
    let follower, picked, loaded, visited, departing
    for (let i = 0; i < 1200 && sim.cars.length; i++) {
      sim.step(0.05, 0)
      if (sim.cars.includes(truck) && !truck.stops.length && truck.speed > 0) {
        assert.equal(sim.collection.truck, truck)
        departing = true
      }
      if (i === 50) follower = sim.spawn(sim.paths[0])
      if (truck.d < truck.track.total && follower) assert.ok(truck.d - follower.d >= 4.5)
      const worker = collector(truck, sim.position(truck))
      if (!worker) continue
      assert.equal(truck.speed, 0)
      assert.equal(truck.d, truck.stops[0].d)
      assert.equal(Math.sign(worker.z), sim.side)
      if (Math.hypot(worker.x - bin.x, worker.z - bin.z) < 1) visited = true
      if (worker.carrying) {
        assert.ok(visited && bin.empty)
        picked = true
        if (worker.lift > 0.9) loaded = true
      }
    }
    assert.ok(picked && loaded && departing)
    assert.equal(sim.collection, null)
    assert.equal(sim.finished, 2)
    assert.equal(sim.bins.filter((b) => b.empty).length, 1)
    for (const cell of sim.space.cells.values()) assert.equal(cell.size, 0)
    sim.midnight(true)
    assert.equal(sim.collection.truck, sim.cars[0])
    assert.ok(sim.cars[0].d > 0)
    assert.ok(sim.bins.every((b) => !b.empty))
    sim.reset()
    assert.equal(sim.collection, null)
    sim.step(1, 0)
    assert.equal(sim.cars.length, 0)
  }
})

test('a blocked curb stays full and the truck can leave', () => {
  const sim = street()
  const x = 1,
    z = 4
  sim.space.claim(
    { walker: true, claims: [] },
    { x, z, y: 0, c: 1, s: 0, h: 0.4, w: 0.4, cell: cellAt(x, z) },
    Infinity,
  )
  sim.midnight(true)
  for (let i = 0; i < 600; i++) sim.step(0.05, 0)
  assert.equal(sim.finished, 1)
  assert.ok(sim.bins.every((b) => !b.empty))
})

test('runs vary, are capped at five stops and require a drivable through route', () => {
  const sim = street()
  sim.bins = Array.from({ length: 10 }, (_, i) => ({ x: i * 15 - 75, z: 4.65, way: 1 }))
  const first = collectionRun(sim, () => 0.999)
  const last = collectionRun(sim, () => 0)
  assert.equal(first.stops.length, 5)
  assert.equal(first.stops[0].bin, sim.bins[0])
  assert.equal(last.stops[0].bin, sim.bins.at(-1))
  sim.paths[0].modes = 2
  assert.equal(collectionRun(sim), undefined)
  sim.paths[0].modes = 1
  sim.paths[0].path[0].level = 1
  assert.equal(collectionRun(sim), undefined)
  sim.paths = []
  sim.midnight()
  sim.step(1, 0)
  assert.equal(sim.cars.length, 0)
})

test('the crew skips the junction, empties successive bins and returns the lane to traffic', () => {
  const points = [
    { id: 1, x: -100, z: 0 },
    { id: 2, x: 0, z: 0, tag: 'traffic_signals' },
    { id: 3, x: 100, z: 0 },
  ]
  const edges = graph(
    [0, 1].map((i) => ({
      a: points[i],
      b: points[i + 1],
      way: 1,
      length: 100,
      modes: 1,
      width: 6,
    })),
  )
  // Only the first stop can be centered, so the run always starts there.
  const sim = new Traffic([], -200)
  sim.paths = [{ path: [edges[0], edges[2]], modes: 1 }]
  sim.bins = [-30, 0, 30].map((x) => ({ x, z: 4.65, way: 1 }))
  sim.midnight()
  const planned = sim.collection.stops.map((stop) => stop.bin)
  assert.deepEqual(planned, [sim.bins[0], sim.bins[2]])
  for (let i = 0; i < 2200; i++) sim.step(0.05, 0)
  assert.equal(sim.finished, 1)
  assert.deepEqual(
    sim.bins.filter((bin) => bin.empty),
    planned,
  )
  assert.equal(sim.space.active.size, 0)
})
