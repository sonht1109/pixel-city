import assert from 'node:assert/strict'
import test from 'node:test'
import { scenery, streets } from '../src/geometry.js'
import { area, levelHeight, splitMap } from '../src/map.js'
import { barrierLift, carLength, closed, headway, Metro, trainCars } from '../src/metro.js'
import { barrier, barrierPosition, maxBoxes, train } from '../src/models.js'
import { graph, Traffic } from '../src/traffic.js'
import { kinds } from '../src/vehicles.js'
import { Walkers } from '../src/walkers.js'

const region = area({ lat: 0, lon: 0 }, { lat: 0, lon: 0 })
// Places are metres to the east and to the south of the center.
const place = (x, z, tag) => [-z / 111320, x / region.dx, tag]
const subway = { railway: 'subway', bridge: 'viaduct', layer: '2', name: 'Line 1' }

function load(nodes, ways) {
  const tiles = [...splitMap({ nodes, ways, turns: [] }, region, region.tiles).values()]
  return { roads: tiles.flatMap((t) => t.roads), stations: tiles.flatMap((t) => t.stations) }
}
const metro = (nodes, ways, options) => new Metro({ ...load(nodes, ways), ...options })
const through = { 1: place(-560, 0), 2: place(0, 0), 3: place(560, 0) }
const front = (sim, time) => sim.cars(time).filter((car) => car.end === 1)

test('trains pass at regular intervals and keep to the driving side', () => {
  const pair = { ...through, 4: place(-560, 4.4), 5: place(560, 4.4) }
  // Both ways have the same direction and the track count of the whole line.
  const ways = [
    [1, [1, 2, 3], { ...subway, tracks: '2' }],
    [2, [4, 5], { ...subway, tracks: '2' }],
  ]
  assert.ok(load(pair, ways).roads.every((r) => r.tracks === 1))
  const single = [[1, [1, 2, 3], { ...subway, tracks: '2' }]]
  for (const [nodes, list] of [
    [pair, ways],
    [through, single],
  ])
    for (const left of [false, true]) {
      const sim = metro(nodes, list, { left })
      const seen = new Set()
      for (let t = 0; t < headway; t++) {
        assert.deepEqual(
          sim.cars(t).map((c) => c.x.toFixed(3)),
          sim.cars(t + headway).map((c) => c.x.toFixed(3)),
        )
        const cars = sim.cars(t)
        const middle = nodes === pair ? 2.2 : 0
        for (const car of cars) {
          assert.ok(Math.abs(car.y - 2 * levelHeight) < 0.3)
          const east = Math.cos(car.angle) > 0
          seen.add(east)
          // South is on the right on the way to the east.
          assert.equal(car.z > middle, east !== left)
        }
      }
      assert.equal(seen.size, 2)
    }
})

test('a train stops at a station and never touches the next train', () => {
  const nodes = { ...through, 9: place(30, 12, 'station') }
  const sim = metro(nodes, [[1, [1, 2, 3], { ...subway, tracks: '2' }]])
  let stopped = 0
  for (let t = 0; t < headway; t += 0.5) {
    const cars = sim.cars(t)
    const later = sim.cars(t + 0.5)
    for (const car of front(sim, t)) {
      const next = later.find((c) => c.end === 1 && c.line === car.line && c.angle === car.angle)
      if (next && Math.abs(next.x - car.x) < 1e-6) {
        stopped++
        const half = ((trainCars - 1) * (carLength + 0.8)) / 2
        assert.ok(Math.abs(car.x - Math.cos(car.angle) * half - 30) < 3)
      }
    }
    for (const [i, a] of cars.entries())
      for (const b of cars.slice(i + 1))
        assert.ok(Math.abs(a.z - b.z) > 3 || Math.abs(a.x - b.x) > carLength)
  }
  assert.ok(stopped > 40)
})

test('a train turns back at the end of a track, and one track holds one train', () => {
  const sim = metro({ 1: place(-560, 0), 2: place(100, 0) }, [[1, [1, 2], { railway: 'rail' }]])
  const [run] = sim.lines
  const directions = new Set()
  let last
  for (let t = 0; t < run.period; t += 0.25) {
    const cars = sim.cars(t)
    assert.ok(cars.length <= trainCars)
    if (cars.length) directions.add(Math.sign(Math.cos(cars[0].angle)))
    const x = cars.length === trainCars && cars.reduce((sum, c) => sum + c.x, 0) / trainCars
    if (x && last) assert.ok(Math.abs(x - last) < 6, 'the train does not jump')
    last = x
    for (const car of cars) assert.ok(car.x + carLength / 2 <= 100.1)
  }
  assert.equal(directions.size, 2)
})

test('trains use main tracks to the edge of the map or to a tunnel', () => {
  const run = (nodes, tags) => metro(nodes, [[1, [1, 2, 3], tags]]).lines.length
  assert.ok(run(through, { railway: 'rail' }))
  for (const tags of [{ railway: 'tram' }, { railway: 'rail', service: 'yard' }])
    assert.equal(run(through, tags), 0)

  // The straight track keeps its trains, and the branch from a switch has none.
  const branch = { ...through, 4: place(80, 20), 5: place(560, 200) }
  const lines = metro(branch, [
    [2, [2, 4, 5], { railway: 'rail' }],
    [1, [1, 2, 3], { railway: 'rail' }],
  ]).lines
  assert.ok(lines.length)
  for (const { points } of lines) assert.ok(points.every((p) => Math.abs(p.z) < 1e-6))

  const tunnel = metro(through, [
    [1, [1, 2], { railway: 'subway' }],
    [2, [2, 3], { railway: 'subway', tunnel: 'yes', layer: '-1' }],
  ])
  assert.ok(tunnel.lines.every((line) => !line.hold))
  assert.ok(tunnel.lines.length)
})

test('vehicles and people wait at a level crossing while a train passes', () => {
  const nodes = {
    ...through,
    4: place(0, -560),
    5: place(0, 560),
    6: place(-560, 40),
    7: place(0, 40),
    8: place(560, 40),
  }
  const { roads, stations } = load(nodes, [
    [1, [1, 2, 3], { railway: 'rail' }],
    [2, [4, 2, 7, 5], { highway: 'residential' }],
    [3, [6, 7, 8], { highway: 'residential' }],
  ])
  const trains = new Metro({ roads, stations })
  const edges = graph(roads, [], trains.crossings)
  const gates = edges.filter((e) => e.rail)
  assert.equal(gates.length, 2)
  const sim = new Traffic(edges)
  const buildings = [-60, 90].map((z) => ({
    path: [
      { x: 9, z },
      { x: 19, z },
      { x: 19, z: z + 10 },
      { x: 9, z: z + 10 },
    ],
    size: 20,
    uses: [z < 0 ? 'home' : 'work'],
  }))
  const walkers = new Walkers({ roads, edges, sim, metro: trains, buildings })
  assert.ok(walkers.people.length > 0)
  assert.ok(walkers.links.some((l) => l.rail))
  let passing = 0,
    waiting = 0
  for (let i = 0; i < 20 * 600; i++) {
    sim.step(0.05, 60)
    walkers.step(0.05)
    const cars = trains.cars(sim.time).filter((c) => Math.abs(c.x) < 20)
    if (!cars.length) continue
    passing++
    const hit = ({ x, z }, half) =>
      Math.abs(z) < 1.4 + half && cars.some((c) => Math.abs(c.x - x) < carLength / 2 + 0.3)
    for (const v of sim.cars) {
      assert.ok(!hit(sim.position(v), kinds[v.kind].width))
      if (v.wait > 1) waiting++
    }
    for (const w of walkers.people) assert.ok(!hit(walkers.position(w), 0.2))
  }
  assert.ok(passing && waiting && sim.finished > 20)

  // The barrier is down with a train on the road, and up again later.
  const [{ rail }] = gates
  const times = Array.from({ length: 700 }, (_, i) => i)
  const on = times.filter((t) => closed(rail, t, 0))
  assert.ok(on.length && on.every((t) => barrierLift(rail, t + 1) < 1))
  assert.ok(times.some((t) => barrierLift(rail, t) === 1))

  // A road on another level has no barrier.
  const raised = new Map([...trains.crossings].map(([id, c]) => [id, { ...c, y: levelHeight }]))
  assert.ok(graph(roads, [], raised).every((e) => !e.rail))
})

test('train and barrier models fit their space and their buffers', () => {
  let boxes = 0,
    widest = 0,
    longest = 0
  const count = (x, y, w, h, d, color, side = 0) => {
    boxes++
    assert.ok(Number.isInteger(color))
    widest = Math.max(widest, Math.abs(side) + d / 2)
    longest = Math.max(longest, Math.abs(x) + w / 2)
  }
  const parts = { box: count, lamp: (...args) => count(...args), pool() {}, shadow() {} }
  for (const end of [1, 0, -1])
    for (const dark of [false, true]) {
      boxes = 0
      train(parts, { line: 'Line 1', end }, dark)
      assert.ok(boxes <= maxBoxes.train)
    }
  assert.ok(widest <= 1.4 && longest <= carLength / 2 + 0.2)

  const a = { id: 1, x: -40, z: 0 },
    b = { id: 2, x: 0, z: 0, radius: 3 }
  const rail = { passes: [{ from: 0, to: 10, period: 80 }] }
  const edge = { a, b, dx: 1, dz: 0, yB: 0, post: 3.6, width: 6, length: 40, rail }
  for (const side of [1, -1]) {
    const position = barrierPosition(edge, side)
    assert.equal(Math.sign(position.z), side)
    // The arm points to the middle of the road.
    assert.ok(Math.abs(position.z + Math.sin(position.angle) * position.reach) < 1e-9)
    boxes = 0
    barrier(parts, position, 5)
    assert.ok(boxes <= maxBoxes.barrier + 2)
  }
})

test('a station has a hall with free space for the trains', () => {
  const nodes = {
    ...through,
    4: place(-560, 4.4),
    5: place(560, 4.4),
    // A crossover between the two tracks.
    6: place(100, 0),
    7: place(130, 4.4),
    11: place(-60, -12),
    12: place(60, -12),
    13: place(60, 16),
    14: place(-60, 16),
  }
  const build = (tags) => {
    const ways = [
      [1, [1, 2, 6, 3], subway],
      [2, [4, 7, 5], subway],
      [3, [6, 7], { ...subway, service: 'crossover' }],
      [4, [11, 12, 13, 14, 11], { building: 'train_station', name: 'Central', ...tags }],
    ]
    const tiles = [...splitMap({ nodes, ways, turns: [] }, region, region.tiles).values()]
    const scenes = tiles.map((t) => scenery(t))
    return {
      boxes: [...scenes, ...tiles.map((t) => streets(t.roads, t))].flatMap((d) =>
        Array.from({ length: d.boxes.length / 8 }, (_, i) => d.boxes.slice(i * 8, i * 8 + 8)),
      ),
      solids: [...scenes.flatMap((d) => [d.surface, d.facade, d.glass, d.ribbon, d.industrial])],
      decks: tiles.map((t) => streets(t.roads, t).surface),
      heights: scenes.flatMap((d) => d.buildings.map((b) => b.h)),
    }
  }
  const rail = 2 * levelHeight
  const { boxes, solids, decks, heights } = build({})
  // Cars are 2.8 m wide. Walls, columns, platforms, poles and railings stay outside.
  const blocks = (x0, x1, y0, y1, z0, z1) =>
    y1 > rail + 0.5 &&
    y0 < rail + 3.6 &&
    x1 > -400 &&
    x0 < 400 &&
    [0, 4.4].some((z) => z1 > z - 1.4 && z0 < z + 1.4)
  for (const [x, y, z, w, h, d, angle] of boxes) {
    const c = Math.abs(Math.cos(angle)),
      s = Math.abs(Math.sin(angle))
    const [u, v] = [(w * c + d * s) / 2, (w * s + d * c) / 2]
    assert.ok(
      !blocks(x - u, x + u, y - h / 2, y + h / 2, z - v, z + v),
      `a box at ${x}, ${y}, ${z}`,
    )
  }
  for (const { positions, indices } of [...solids, ...decks])
    for (let i = 0; i < indices.length; i += 3) {
      const points = [0, 1, 2].map((k) =>
        positions.slice(indices[i + k] * 3, indices[i + k] * 3 + 3),
      )
      const range = (axis) => {
        const list = points.map((p) => p[axis])
        return [Math.min(...list), Math.max(...list)]
      }
      assert.ok(!blocks(...range(0), ...range(1), ...range(2)))
    }
  // Platforms and a roof above the trains.
  assert.ok(boxes.some(([, y, , , h]) => Math.abs(y + h / 2 - rail - 1.1) < 1e-3))
  assert.ok(heights[0] > rail + 5 && heights[0] < rail + 9)

  // A mapped height stays, and a building below the tracks is not cut.
  assert.deepEqual(build({ height: '30' }).heights, [30])
  assert.deepEqual(build({ height: '8' }).heights, [8])
})

test('an elevated Shibuya-style building part spans the yard on supports clear of the trains', () => {
  const nodes = {
    1: place(-80, 0),
    2: place(80, 0),
    3: place(-35, -12),
    4: place(35, -12),
    5: place(35, 12),
    6: place(-35, 12),
  }
  const ways = [
    [1, [1, 2], { railway: 'subway', layer: '1', service: 'yard', tunnel: 'building_passage' }],
    [2, [3, 4, 5, 6, 3], { building: 'retail' }],
    [
      3,
      [3, 4, 5, 6, 3],
      { 'building:part': 'yes', 'building:levels': '21', 'building:min_level': '5' },
    ],
  ]
  const tiles = [...splitMap({ nodes, ways, turns: [] }, region, region.tiles).values()]
  const scene = scenery(tiles.find((t) => t.shapes.length))
  let columns = 0
  for (let i = 0; i < scene.fixedBoxes * 8; i += 8) {
    const [, y, z, , h] = scene.boxes.slice(i, i + 5)
    if (y - h / 2 >= 17 - 1e-4) continue
    assert.ok(Math.abs(z) > 4)
    if (h === 17) columns++
  }
  assert.ok(columns >= 4)
  const faces = [scene.glass, scene.facade, scene.ribbon].flatMap((m) => [...m.positions])
  assert.equal(Math.min(...faces.filter((_, i) => i % 3 === 1)), 17)
})

test('train sides clear a wall even when the track centreline misses it', () => {
  const nodes = {
    1: place(-60, 0),
    2: place(60, 0),
    3: place(-20, 1),
    4: place(20, 1),
    5: place(20, 15),
    6: place(-20, 15),
  }
  const ways = [
    [1, [1, 2], { railway: 'rail' }],
    [2, [3, 4, 5, 6, 3], { building: 'yes', height: '15' }],
  ]
  const tiles = [...splitMap({ nodes, ways, turns: [] }, region, region.tiles).values()]
  const scene = scenery(tiles.find((t) => t.shapes.length))
  for (const mesh of [scene.glass, scene.facade, scene.ribbon])
    assert.ok(mesh.positions.every((v, i) => i % 3 !== 1 || v >= 5))
})
