import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  area,
  bridgeLevel,
  levelHeight,
  parsePin,
  samples,
  roadInfo,
  splitMap,
  decode,
  waterwayWidth,
} from '../src/map.js'
import { classifyBuilding, parseHeight, parseOsmColor, scenery, streets } from '../src/geometry.js'
import { graph, green, Traffic } from '../src/traffic.js'
import { phaseTime } from '../src/network.js'
import { Walkers } from '../src/walkers.js'
import { atmosphere, defaultLook, looks, pickLook } from '../src/atmosphere.js'
import { BUS, kinds } from '../src/vehicles.js'
import { tileKey, eviction, TileCache, REMOTE_TTL_MS } from '../src/cache.js'

const point = (id, x, z, tag) => ({ id, x, z, tag })
function road(way, a, b, one = true) {
  return { way, a, b, length: Math.hypot(b.x - a.x, b.z - a.z), modes: 1, width: 8, one }
}
function junction() {
  const a = point(1, 0, -42),
    b = point(2, 0, 0, 'traffic_signals'),
    c = point(3, 0, 140)
  const path = graph([road(1, a, b), road(2, b, c)])
  const sim = new Traffic([], 0, 0, false, 123)
  sim.paths = [{ modes: 1, path }]
  return sim
}
test('validates decimal pins before requesting data', () => {
  assert.deepEqual(parsePin(' 13.7246073, 100.5386843 '), { lat: 13.7246073, lon: 100.5386843 })
  for (const raw of ['', '0,', '12,13,14', '0,0xF', '91,0', '1,181', 'NaN,4', 'null,null'])
    assert.equal(parsePin(raw), undefined)
})

test('red forms a queue, green releases in order, higher demand extends the queue', () => {
  function run(demand) {
    const s = junction()
    const log = []
    for (let step = 0; step < phaseTime / 0.05 - 1; step++) {
      s.step(0.05, demand)
      for (const [index, v] of s.cars.entries()) {
        assert.equal(v.index, 0)
        assert.ok(v.s <= 42 - 3 - v.half + 0.001)
        if (index > 0) assert.ok(s.cars[index - 1].s - v.s >= 2 * v.half + 1.39)
      }
    }
    const queue = [...s.cars]
    for (let step = 0; step < 900; step++) {
      s.step(0.05, 0)
      for (const v of queue) if (v.index > 0 && !log.includes(v)) log.push(v)
    }
    assert.deepEqual(
      log.map((v) => queue.indexOf(v)),
      queue.map((v, i) => i),
    )
    return queue.length
  }
  const rush = run(95)
  assert.ok(rush > run(10))
  assert.equal(run(95), rush)
})
test('drivers honk deep in a jam, but not at the front or close to a traffic light', () => {
  // Stop one driver at this distance and let a queue grow behind.
  const jam = (at, size) => {
    const sim = junction()
    sim.time = phaseTime
    const lead = sim.spawn(sim.paths[0])
    const queue = [lead],
      honked = new Set()
    for (let i = 0; i < 1200 / 0.05; i++) {
      if (lead.d >= at) lead.max = 0
      if (queue.length < size) {
        const v = sim.spawn(sim.paths[0])
        if (v) queue.push(v)
      }
      sim.step(0.05, 0)
      for (const v of sim.cars) if (v.honk === sim.time) honked.add(queue.indexOf(v))
    }
    return { queue, honked }
  }
  const far = jam(150, 8)
  assert.ok(far.honked.size > 0)
  assert.ok(Math.min(...far.honked) >= 3, 'the front of the jam is quiet')
  for (const i of far.honked) assert.ok(far.queue[i].d > 60)
  const close = jam(75, 6)
  assert.equal(close.queue.length, 6)
  assert.equal(close.honked.size, 0, 'a queue around a traffic light is quiet')
})
test('a turn signal is on before and during a turn, and off on the way straight on', () => {
  const center = point(2, 0, 0)
  const roads = [
    road(1, point(1, 0, 60), center),
    road(2, center, point(3, 0, -60)),
    road(3, center, point(4, 60, 0)),
    road(4, center, point(5, -60, 0)),
  ]
  const [from, straight, right, left] = graph(roads)
  for (const [to, side] of [
    [straight, 0],
    [right, 1],
    [left, -1],
  ]) {
    const sim = new Traffic([])
    const v = sim.spawn({ path: [from, to], modes: 1 })
    const at = (d) => sim.signalSide({ ...v, d })
    assert.deepEqual([10, 35, 60, 90].map(at), [0, side, side, 0])
  }
})
test('a new hour fills the roads at once without overlaps or stops inside a junction', () => {
  const sim = junction()
  const [route] = sim.paths
  route.modes = 1
  for (let i = 0; i < 200; i++) sim.spawn(route, i / 200)
  assert.ok(sim.cars.length > 4)
  const spots = sim.cars.map((v) => v.d).sort((a, b) => a - b)
  spots.forEach((d, i) => {
    if (i) assert.ok(d - spots[i - 1] >= 4.5)
    assert.ok(d < 42 - 2.25 || d > 42 + 2.25, 'the junction stays free')
  })
  const count = sim.cars.length
  for (let i = 0; i < 2400; i++) sim.step(0.05, 0)
  assert.equal(sim.finished, count)

  sim.reset()
  assert.equal(sim.cars.length, 0)
  sim.fill(5)
  const quiet = sim.cars.length
  sim.reset()
  sim.fill(95)
  assert.ok(sim.cars.length > quiet)
})
test('a blocked exit stops the next vehicle even on green', () => {
  const sim = junction()
  const lead = sim.spawn(sim.paths[0])
  sim.time = phaseTime
  // Drive the lead vehicle into the exit so its occupied space is reserved.
  while (lead.index === 0 || lead.s < 6) sim.step(0.05, 0)
  lead.max = 0
  const follower = sim.spawn(sim.paths[0])
  sim.time = phaseTime
  for (let i = 0; i < 200; i++) sim.step(0.05, 0)
  assert.equal(follower.index, 0)
  assert.ok(Math.abs(follower.s - 36.75) < 0.01)
  assert.ok(follower.track.points[follower.until].gate)
  lead.max = 10
  for (let i = 0; i < 500; i++) sim.step(0.05, 0)
  assert.ok(follower.index > 0)
})
test('four simultaneous arrivals can drain a ring with one-car blocks', () => {
  // Each trip goes straight into the ring, turns at the next corner, then
  // exits straight ahead. Filling all four blocks would strand every driver.
  const corners = [point(0, 0, 0), point(1, 21, 0), point(2, 21, 21), point(3, 0, 21)]
  const roads = corners.flatMap((a, i) => {
    const b = corners[(i + 1) % 4]
    const dx = b.x - a.x,
      dz = b.z - a.z
    return [
      road(i, point(i + 4, a.x - dx, a.z - dz), a),
      road(i, a, b),
      road(i, b, point(i + 8, b.x + dx, b.z + dz)),
    ]
  })
  const edges = graph(roads)
  const sim = new Traffic([])
  const cars = corners.map((_, i) => {
    const j = ((i + 1) % 4) * 3
    const path = [edges[3 * i], edges[3 * i + 1], edges[j + 1], edges[j + 2]]
    return sim.spawn({ path, modes: 1 })
  })
  assert.equal(sim.cars.length, 4)
  for (let i = 0; i < 1200 && sim.cars.length; i++) sim.step(0.05, 0)
  assert.equal(sim.finished, 4)
  for (const car of cars) assert.equal(car.d, car.track.total)
})

test('a residential street with layer=1 stays level with its junctions without a bridge tag', () => {
  // Phố Đại An joins Trần Phú and has side streets along the same way.
  const data = {
    nodes: { 1: [0, 0], 2: [0, 0.001], 3: [0, 0.002], 4: [0.001, 0], 5: [0.001, 0.001] },
    ways: [
      [10, [1, 2, 3], { highway: 'residential', layer: '1' }],
      [11, [4, 1], { highway: 'primary' }],
      [12, [2, 5], { highway: 'service' }],
    ],
    turns: [],
  }
  const region = area({ lat: 0, lon: 0 })
  const roads = [...splitMap(data, region, region.tiles).values()].flatMap((t) => t.roads)
  assert.ok(roads.some((r) => r.way === 10))
  assert.ok(roads.every((r) => !r.bridge && r.level === 0 && r.yA === 0 && r.yB === 0))
})

test('bridges, viaducts, layers, ramps, waterway widths and 3D bridge geometry work globally', () => {
  assert.deepEqual(bridgeLevel({ highway: 'trunk', bridge: 'yes', layer: '1' }), {
    bridge: true,
    level: 1,
  })
  assert.deepEqual(bridgeLevel({ highway: 'motorway', bridge: 'viaduct', layer: '2' }), {
    bridge: true,
    level: 2,
  })
  assert.deepEqual(bridgeLevel({ highway: 'cycleway', layer: '1' }), { bridge: false, level: 1 })
  assert.deepEqual(bridgeLevel({ highway: 'primary', bridge: 'no', layer: '1' }), {
    bridge: false,
    level: 0,
  })
  assert.deepEqual(bridgeLevel({ railway: 'subway', bridge: 'viaduct', layer: '2' }), {
    bridge: true,
    level: 2,
  })
  assert.deepEqual(bridgeLevel({ railway: 'rail', layer: '2' }), { bridge: false, level: 2 })
  assert.equal(waterwayWidth({ waterway: 'river' }), 28)
  assert.equal(waterwayWidth({ waterway: 'canal', width: '16' }), 16)

  const data = {
    nodes: {
      1: [0, 0],
      2: [0, 0.0005],
      3: [0, 0.0025],
      4: [0, 0.003],
      5: [-0.0005, 0.0015],
      6: [0.0005, 0.0015],
    },
    ways: [
      [10, [1, 2], { highway: 'trunk', oneway: 'yes', lanes: '2' }],
      [11, [2, 3], { highway: 'trunk', bridge: 'viaduct', layer: '1', oneway: 'yes', lanes: '2' }],
      [12, [3, 4], { highway: 'trunk', oneway: 'yes', lanes: '2' }],
      [13, [5, 6], { highway: 'secondary', lanes: '2' }],
    ],
    turns: [],
  }
  const region = area({ lat: 0, lon: 0 })
  const segments = [...splitMap(data, region, region.tiles).values()].flatMap((t) => t.roads)
  const span = segments.filter((r) => r.way === 11)
  assert.ok(span.length >= 3)
  assert.equal(span[0].yA, 0)
  assert.equal(span[0].yB, levelHeight)
  assert.equal(span.at(-1).yA, levelHeight)
  assert.equal(span.at(-1).yB, 0)

  const edges = graph(segments)
  const route = edges.filter((e) => [10, 11, 12].includes(e.way))
  const sim = new Traffic([])
  const car = sim.spawn({ path: route, modes: 1 })
  const midRamp = sim.position({ ...car, index: 1, s: route[1].length / 2 })
  assert.ok(midRamp.y > 0.5 && midRamp.y < levelHeight - 0.5)

  const built = streets(segments)
  let maxY = 0
  for (let i = 1; i < built.surface.positions.length; i += 3)
    if (built.surface.positions[i] > maxY) maxY = built.surface.positions[i]
  assert.ok(maxY > levelHeight + 0.8)
  assert.ok(built.boxes.length > 0)
})

test('elevated railway viaducts render tracks without joining the road graph', () => {
  const data = {
    nodes: { 1: [0, 0], 2: [0, 0.001], 3: [0, 0.002], 4: [0.0001, 0.0005, 'station'] },
    ways: [
      [
        20,
        [1, 2, 3],
        { railway: 'subway', bridge: 'viaduct', layer: '2', tracks: '2', name: 'Metro Line 2A' },
      ],
    ],
    turns: [],
  }
  const region = area({ lat: 0, lon: 0 })
  const parts = [...splitMap(data, region, region.tiles).values()]
  const segments = parts.flatMap((t) => t.roads)
  assert.ok(segments.length >= 2)
  assert.ok(segments.every((r) => r.rail && r.level === 2 && r.yA === 2 * levelHeight))
  const stationPart = parts.find((t) => t.stations.length)
  assert.ok(stationPart)
  assert.ok(scenery(stationPart).boxes.length > 0)
  assert.equal(graph(segments).length, 0)
  const built = streets(segments)
  let maxY = 0
  for (let i = 1; i < built.surface.positions.length; i += 3)
    if (built.surface.positions[i] > maxY) maxY = built.surface.positions[i]
  assert.ok(maxY > 2 * levelHeight + 1)
  assert.ok(built.boxes.length > 0)
})

test('named buildings and stations get a signboard on a wall', () => {
  const rect = [
    { x: -15, z: -10 },
    { x: 15, z: -10 },
    { x: 15, z: 10 },
    { x: -15, z: 10 },
  ]
  const out = scenery({
    trees: [],
    shapes: [
      {
        id: 1,
        x: 0,
        z: 0,
        path: rect,
        tags: { building: 'transportation', name: 'Ga La Thành', height: '18' },
      },
      {
        id: 2,
        x: 80,
        z: 0,
        path: rect.map((p) => ({ x: p.x + 80, z: p.z })),
        tags: { building: 'office', name: 'Tower' },
      },
    ],
  })
  // Both names come first. Then each large building repeats its name on the other side.
  assert.deepEqual(
    out.signs.map((s) => [s.name, s.kind]),
    [
      ['Ga La Thành', 'station'],
      ['Tower', 'building'],
      ['Ga La Thành', 'station'],
      ['Tower', 'building'],
    ],
  )
  const [station] = out.signs
  assert.ok(out.signs.every((s) => s.width > 2 && s.height >= 1 && s.depth > 0.2))
  assert.ok(station.y > 3 && station.y + station.height < 18)
  assert.ok(out.boxes.length >= 2 * 8 * 4)
})

test('OSM 3D building parts, roof shapes, colors and facade styles render cleanly', () => {
  assert.equal(parseOsmColor('white'), 0xf7f5ef)
  assert.equal(parseOsmColor('#4b6e94'), 0x4b6e94)
  assert.equal(parseOsmColor('#000'), (54 << 16) | (60 << 8) | 70)
  assert.equal(parseOsmColor('notacolor'), null)
  assert.ok(Math.abs(parseHeight('100 ft') - 30.48) < 0.01)
  assert.ok(Math.abs(parseHeight(`30'6"`) - 9.2964) < 0.01)

  const glassStyle = classifyBuilding(
    { building: 'office', 'building:material': 'glass', 'building:colour': '#8ec7e8' },
    60,
    18,
    () => 0.5,
  )
  assert.equal(glassStyle.style, 'glass')
  assert.equal(glassStyle.wall, 0x8ec7e8)
  assert.equal(classifyBuilding({ building: 'warehouse' }, 10, 2, () => 0.5).style, 'industrial')
  assert.equal(classifyBuilding({ building: 'temple' }, 12, 3, () => 0.5).roofShape, 'hipped')
  const station = classifyBuilding({ building: 'transportation' }, 22, 3, () => 0.5)
  assert.equal(station.style, 'ribbon')
  assert.equal(station.roof, 0x347b8e)

  const rect = (cx, cz, w, d) => [
    { x: cx - w / 2, z: cz - d / 2 },
    { x: cx + w / 2, z: cz - d / 2 },
    { x: cx + w / 2, z: cz + d / 2 },
    { x: cx - w / 2, z: cz + d / 2 },
  ]
  const out = scenery({
    trees: [],
    shapes: [
      {
        id: 1,
        x: 0,
        z: 0,
        path: rect(0, 0, 30, 30),
        tags: { building: 'office', height: '40', 'building:material': 'glass' },
      },
      {
        id: 2,
        x: 0,
        z: 0,
        path: rect(0, 0, 30, 30),
        tags: { 'building:part': 'retail', height: '12', 'building:material': 'concrete' },
      },
      {
        id: 3,
        x: 0,
        z: 0,
        path: rect(0, 0, 16, 16),
        tags: {
          'building:part': 'office',
          min_height: '12',
          height: '55',
          'roof:shape': 'pyramidal',
          'roof:height': '8',
        },
      },
      {
        id: 4,
        x: 40,
        z: 0,
        path: rect(40, 0, 14, 10),
        tags: { building: 'house', height: '10', 'roof:shape': 'gabled', 'roof:colour': 'red' },
      },
      {
        id: 5,
        x: 70,
        z: 0,
        path: rect(70, 0, 16, 12),
        tags: { building: 'warehouse', height: '9', 'roof:shape': 'skillion' },
      },
    ],
  })
  // Outline footprint is preserved with the tallest child part height.
  assert.equal(out.buildings.length, 3)
  assert.equal(out.buildings[0].h, 55)
  assert.ok(out.glass.indices.length > 0)
  assert.ok(out.ribbon.indices.length > 0)
  assert.ok(out.facade.indices.length > 0)
  assert.ok(out.industrial.indices.length > 0)
  let maxY = 0
  for (let i = 1; i < out.surface.positions.length; i += 3)
    if (out.surface.positions[i] > maxY) maxY = out.surface.positions[i]
  assert.ok(Math.abs(maxY - 55) < 0.01)
})

test('a bike stopped just onto a bridge protects the end of the approach', () => {
  const a = point(1, 0, 0),
    b = point(2, 22, 0),
    c = point(3, 80, 0)
  const path = graph([
    { ...road(1, a, b), modes: 2 },
    { ...road(2, b, c), modes: 2, level: 1 },
  ])
  const route = { path, modes: 2 }
  const sim = new Traffic([])
  const lead = sim.spawn(route)
  lead.max = 6
  for (let i = 0; i < 81; i++) sim.step(0.05, 0)
  assert.equal(lead.index, 1)
  lead.max = 0
  const follower = sim.spawn(route)
  for (let i = 0; i < 200; i++) sim.step(0.05, 0)
  assert.ok(follower.d > 15)
  assert.ok(lead.d - follower.d >= lead.half + follower.half)

  // Away from the ramp the road beneath the stopped bike is still usable.
  const under = graph([road(3, point(4, 24, 0), point(5, 24, 40))])
  assert.ok(sim.spawn({ path: under, modes: 1 }))
})

test('one-way, turn restriction, access and grade separation stay independent', () => {
  const a = point(1, -10, 0),
    b = point(2, 0, 0),
    c = point(3, 10, 0),
    d = point(4, 0, 10)
  const over = point(5, 0, 0)
  const roads = [road(1, a, b), road(2, b, c), road(3, b, d), road(4, over, d)]
  const es = graph(roads, [[1, 2, 3, 'no_right_turn']])
  assert.deepEqual(
    es[0].next.map((e) => e.way),
    [2],
  )
  assert.equal(es.length, 4)
  assert.equal(roadInfo({ highway: 'service', access: 'private' }).modes, 0)
  assert.equal(roadInfo({ highway: 'secondary', oneway: '-1' }).reverse, true)
  const both = graph([road(1, a, b, false), road(2, b, d, false)])
  const car = { index: 0, s: 5, path: [both[0], both[2]] }
  const right = new Traffic([]),
    left = new Traffic([], 0, 0, true)
  assert.ok(right.position(car).z > 0 && left.position(car).z < 0)
  const end = right.position({ ...car, s: 10 })
  assert.deepEqual(end, right.position({ ...car, index: 1, s: 0 }))
})

for (const pin of samples)
  test(pin.id + ' has connected cross-tile trips and drains after demand stops', () => {
    const data = JSON.parse(readFileSync('public/data/' + pin.id + '.json'))
    const region = area(pin)
    const parts = [...splitMap(data, region, region.tiles).values()]
    const roads = parts.flatMap((t) => t.roads)
    assert.equal(new Set(roads.map((e) => [e.way, e.a.id, e.b.id].join('/'))).size, roads.length)
    const sim = new Traffic(
      graph(
        roads,
        parts.flatMap((t) => t.turns),
      ),
      0,
      0,
      pin.left,
    )
    assert.ok(sim.paths.length > 0)
    for (const { path } of sim.paths) {
      assert.ok(Math.max(Math.abs(path.at(-1).b.x), Math.abs(path.at(-1).b.z)) >= 330)
      for (let i = 1; i < path.length; i++) assert.equal(path[i - 1].b, path[i].a)
    }
    const buses = new Set()
    for (let i = 0; i < 520; i++) {
      sim.step(0.125, 55)
      for (const v of sim.cars) if (v.kind === BUS) buses.add(v)
    }
    assert.ok(sim.cars.length > 20)
    assert.ok(buses.size > 0)
    for (const { path } of buses) assert.ok(path.every((e) => e.major))
    for (let i = 0; i < 3500; i++) sim.step(0.125, 0)
    assert.equal(sim.cars.length, 0)
  })
test('a shift reuses 12 tiles, generator changes force misses, eviction keeps recent entries', async () => {
  const cache = new TileCache()
  const region = area(samples[0]),
    shifted = area({ ...samples[0], lon: samples[0].lon + 250 / region.dx })
  for (const tile of region.tiles) await cache.write(tileKey(region, tile), tile)
  let hits = 0
  for (const tile of shifted.tiles) {
    if (await cache.read(tileKey(shifted, tile), true)) hits++
    assert.equal(await cache.read(tileKey(shifted, tile, null, 999), true), undefined)
  }
  assert.equal(hits, 12)

  // Remote pins share a fixed global zone even across 0.01-degree boundaries.
  const remoteA = area({ lat: 44.044, lon: -121.314 })
  const remoteB = area({ lat: 44.044 + 250 / 111320, lon: -121.314 })
  assert.equal(remoteA.zone, remoteB.zone)
  const baseTime = 1_700_000_000_000
  for (const tile of remoteA.tiles) await cache.write(tileKey(remoteA, tile, 'osm'), tile, baseTime)
  let remoteHits = 0
  for (const tile of remoteB.tiles) {
    const res = await cache.read(tileKey(remoteB, tile, 'osm'), false, baseTime + REMOTE_TTL_MS - 1)
    if (res) {
      assert.equal(res.stale, false)
      remoteHits++
    }
  }
  assert.equal(remoteHits, 12)
  const expired = await cache.read(
    tileKey(remoteA, remoteA.tiles[0], 'osm'),
    false,
    baseTime + REMOTE_TTL_MS + 1,
  )
  assert.equal(expired.stale, true)

  assert.deepEqual(
    eviction(
      [
        ['a', 9],
        ['b', 1],
        ['c', 7],
      ],
      2,
    ),
    ['b'],
  )
  await cache.clear()
  assert.equal(cache.memory.size, 0)
})
test('provider records keep node links, signal tags and via-node rules, sparse results stay empty', () => {
  const data = decode([
    { type: 'node', id: 1, lat: 2, lon: 3, tags: { highway: 'traffic_signals' } },
    { type: 'node', id: 2, lat: 2.001, lon: 3.001, tags: { railway: 'station', name: 'Central' } },
    { type: 'way', id: 8, nodes: [4, 1], tags: { highway: 'primary' } },
    {
      type: 'relation',
      tags: { restriction: 'only_straight_on' },
      members: [
        { role: 'from', ref: 8 },
        { role: 'via', ref: 1, type: 'node' },
        { role: 'to', ref: 9 },
      ],
    },
  ])
  assert.deepEqual(data.nodes[1], [2, 3, 'traffic_signals'])
  assert.deepEqual(data.nodes[2], [2.001, 3.001, 'station'])
  assert.deepEqual(data.ways[0][1], [4, 1])
  assert.deepEqual(data.turns, [[8, 1, 9, 'only_straight_on']])
  const region = area({ lat: 31, lon: -86 })
  for (const part of splitMap(decode([]), region, region.tiles).values())
    assert.deepEqual(part.roads, [])
})

test('lane arrows, road speeds and driving side affect the chosen track', async () => {
  const { lanePlan } = await import('../src/trajectory.js')
  const a = point(1, 0, 0),
    b = point(2, 40, 0),
    c = point(3, 40, 50),
    d = point(4, 90, 0)
  const first = {
    ...road(1, a, b),
    ...roadInfo({
      highway: 'primary',
      oneway: 'yes',
      lanes: '3',
      'turn:lanes': 'left|through|right',
      maxspeed: '36',
    }),
  }
  const edges = graph([first, road(2, b, c), road(3, b, d)])
  const right = lanePlan([edges[0], edges[1]], 0, 1, false)
  const straight = lanePlan([edges[0], edges[2]], 0, 1, false)
  assert.equal(right[0].lane, 2)
  assert.equal(straight[0].lane, 1)
  assert.equal(edges[0].limit, 10)
  assert.ok(right[0].offset > straight[0].offset)
  const twoWay = roadInfo({ highway: 'primary', lanes: '4', 'maxspeed:backward': '30 mph' })
  assert.equal(twoWay.forward.count, 2)
  assert.ok(Math.abs(twoWay.backward.limit - 13.4112) < 0.001)
})

test('a via-way restriction only applies to trips from the restricted approach', async () => {
  const { allowedTurn } = await import('../src/network.js')
  const nodes = Array.from({ length: 6 }, (_, i) => point(i, 10 * i, 0))
  const [start, via, next, exit, other] = graph(
    [
      road(1, nodes[0], nodes[1]),
      road(2, nodes[1], nodes[2]),
      road(3, nodes[2], nodes[3]),
      road(4, nodes[3], nodes[4]),
      road(5, nodes[5], nodes[1]),
    ],
    [[1, [2, 3], 4, 'no_left_turn']],
  )
  assert.equal(allowedTurn([start, via, next], exit), false)
  assert.equal(allowedTurn([other, via, next], exit), true)
})

test('only_straight_on constrains entry to a via way and the exit from it', async () => {
  const { allowedTurn } = await import('../src/network.js')
  const [a, b, c, d, e, f, g, h] = Array.from({ length: 8 }, (_, i) => point(i, 10 * i, 0))
  const [approach, start, via, continuation, exit, early, alternate, other, late] = graph(
    [
      road(1, a, b),
      road(1, b, c),
      road(2, c, d),
      road(2, d, e),
      road(3, e, f),
      road(4, b, g),
      road(5, c, g),
      road(6, h, c),
      road(7, e, g),
    ],
    [[1, [2], 3, 'only_straight_on']],
  )
  assert.ok(allowedTurn([approach], early))
  assert.ok(allowedTurn([start], via))
  assert.ok(!allowedTurn([start], alternate))
  assert.ok(allowedTurn([other], alternate))
  assert.ok(allowedTurn([start, via], continuation))
  assert.ok(allowedTurn([start, via, continuation], exit))
  assert.ok(!allowedTurn([start, via, continuation], late))
  assert.ok(allowedTurn([other, via, continuation], late))
})

test('signal heads in one crossing share a clock and opposite approaches agree', async () => {
  const { green } = await import('../src/network.js')
  const b = point(1, 0, 0, 'traffic_signals'),
    d = point(2, 12, 0, 'traffic_signals')
  const [east, west, north] = graph([
    road(1, point(3, -50, 0), b),
    road(2, point(4, 60, 0), d),
    road(3, point(5, 10, 60), d),
  ])
  for (const t of [1, phaseTime + 1, 2 * phaseTime + 1]) {
    assert.equal(green(east, t), green(west, t))
    assert.notEqual(green(north, t), green(west, t))
  }
  assert.ok(phaseTime >= 25)
  assert.equal(green(east, 1), green(east, phaseTime - 0.01))
  assert.notEqual(green(east, 1), green(east, phaseTime))
})

test('motorbike can filter past a red queue in the space between wide lanes', () => {
  const a = point(1, 0, -50),
    b = point(2, 0, 0, 'traffic_signals'),
    c = point(3, 0, 100)
  const path = graph(
    [road(1, a, b), road(2, b, c)].map((r) => ({
      ...r,
      ...roadInfo({ highway: 'primary', lanes: '2', oneway: 'yes' }),
    })),
  )
  const sim = new Traffic([])
  const carRoute = { path, modes: 1 }
  const first = sim.spawn(carRoute)
  for (let i = 0; i < 135; i++) {
    sim.step(0.05, 0)
    if (i % 25 === 0) sim.spawn(carRoute)
  }
  const rear = sim.cars.at(-1)
  const bike = sim.spawn({ path, modes: 2 })
  assert.ok(bike && rear !== first)
  assert.ok(bike.track.lanes[0].filter)
  for (let i = 0; i < 100; i++) sim.step(0.05, 0)
  assert.equal(rear.speed, 0)
  assert.ok(bike.d > rear.d)
  assert.equal(bike.index, 0)
})

test('cars fill the two left lanes and merge smoothly past a queue only with room', () => {
  const path = graph([
    {
      ...road(1, point(1, 0, 0), point(2, 220, 0)),
      ...roadInfo({ highway: 'residential', lanes: '4', oneway: 'yes' }),
    },
  ])
  const route = { path, modes: 1, variant: 2 }
  const sim = new Traffic([])
  assert.equal(sim.spawn(route).track.lanes[0].lane, 0)
  assert.equal(sim.spawn(route).track.lanes[0].lane, 1)
  assert.equal(sim.spawn(route), undefined)
  for (const blocked of [true, false]) {
    sim.reset()
    const lead = sim.spawn(route, 0.45)
    lead.max = 0
    if (blocked) sim.spawn({ ...route, variant: 3 }, 0.45).max = 0
    const car = sim.spawn(route)
    let z = sim.position(car).z,
      blink = false
    for (let i = 0; i < 340; i++) {
      sim.step(0.05, 0)
      const next = sim.position(car).z
      assert.ok(Math.abs(next - z) < 0.25, 'no jump between lanes')
      z = next
      if (sim.signalSide(car) === 1) blink = true
    }
    assert.equal(blink, !blocked)
    assert.equal(car.d > lead.d, !blocked)
    assert.equal(car.track.lanes[0].lane, blocked ? 0 : 1)
    for (const v of sim.cars) v.max = 9
    for (let i = 0; i < 600 && sim.cars.length; i++) sim.step(0.05, 0)
    assert.equal(sim.finished, blocked ? 3 : 2)
    assert.equal(sim.space.active.size, 0)
  }
})

test('off-peak traffic accelerates on clear roads within the speed limit', () => {
  function drive(demand, limit) {
    const sim = new Traffic([])
    const segment = road(1, point(1, 0, 0), point(2, 300, 0))
    const path = graph([{ ...segment, forward: { count: 1, limit } }])
    const v = sim.spawn({ path, modes: 1 })
    for (let i = 0; i < 160; i++) sim.step(0.05, demand)
    return v.speed
  }
  assert.ok(drive(10, 22) > drive(95, 22))
  assert.equal(drive(10, 8), 8)
})

function crossing(tag) {
  const a = point(1, 0, -80),
    b = point(2, 0, 0, tag),
    c = point(3, 0, 80)
  const roads = [road(1, a, b), road(1, b, c)].map((r) => ({
    ...r,
    ...roadInfo({ highway: 'residential', oneway: 'yes', width: '6' }),
  }))
  const path = graph(roads)
  const sim = new Traffic([])
  const route = { path, modes: 1 }
  sim.paths = [route]
  const walkers = new Walkers({ roads, edges: path, sim, plan: { crowd: 0 } })
  const link = walkers.links.find((l) => l.rects && l.from.z === 0)
  return { sim, route, walkers, link }
}

test('a red light needs stopped traffic and enough time for the whole group', () => {
  const { sim, route, walkers, link } = crossing('traffic_signals')
  const party = walkers.add(link, { size: 3 })
  const car = sim.spawn(route)
  assert.equal(green(link.signal, sim.time), false)
  assert.equal(walkers.enter(party), false)
  for (let i = 0; i < 300 && !car.wait; i++) sim.step(0.05, 0)
  assert.ok(car.wait)
  const red = sim.time
  sim.time = phaseTime - 2
  assert.equal(walkers.enter(party), false)
  sim.time = phaseTime
  assert.equal(walkers.enter(party), false)
  sim.time = red
  assert.ok(walkers.enter(party))
})

test('unsignalized crossings yield first, then let both curbs cross together', () => {
  const { sim, route, walkers, link } = crossing('crossing')
  const reverse = walkers.links.find((l) => l.from === link.to && l.to === link.from)
  const first = walkers.add(link)
  const second = walkers.add(reverse)
  const car = sim.spawn(route, 0.4)
  first.wait = 3
  assert.equal(walkers.enter(first), false, 'a moving car has priority')
  first.wait = 8
  assert.ok(walkers.enter(first), 'a long wait earns the next safe gap')
  assert.ok(walkers.enter(second), 'the other curb can join immediately')
  for (let i = 0; i < 80; i++) sim.step(0.05, 0)
  assert.ok(car.wait && car.index === 0)
  walkers.remove(first)
  walkers.remove(second)
  for (let i = 0; i < 100; i++) sim.step(0.05, 0)
  assert.equal(car.index, 1)
})

test('a crossing request lets committed traffic clear and expires if the road stays blocked', () => {
  for (const blocked of [false, true]) {
    const { sim, route, walkers, link } = crossing('crossing')
    walkers.due = 10
    const car = sim.spawn(route, 0.5)
    if (blocked) car.max = 0
    const party = walkers.add(link)
    party.wait = 8
    assert.equal(walkers.enter(party), false)
    assert.equal(walkers.requests.size, 1)
    for (let i = 0; i < 65; i++) {
      sim.step(0.05, 0)
      walkers.step(0.05)
    }
    assert.equal(walkers.requests.size, 0)
    assert.equal(party.crossing, !blocked)
  }
})

test('a minor approach yields to a simultaneous major road arrival', () => {
  const center = point(1, 0, 0)
  const [east, west, north, south] = graph([
    { ...road(1, point(2, -35, 0), center), base: 10 },
    road(2, center, point(3, 35, 0)),
    { ...road(3, point(4, 0, -35), center), base: 4 },
    road(4, center, point(5, 0, 35)),
  ])
  const sim = new Traffic([])
  const minor = sim.spawn({ path: [north, south], modes: 1 })
  const major = sim.spawn({ path: [east, west], modes: 1 })
  minor.max = major.max = 9
  for (let i = 0; i < 300 && major.index === 0; i++) sim.step(0.05, 0)
  assert.equal(major.index, 1)
  assert.equal(minor.index, 0)
  for (let i = 0; i < 300; i++) sim.step(0.05, 0)
  assert.equal(sim.finished, 2)
})

const block = (x, z, uses) => ({
  path: [
    { x: x - 6, z: z - 6 },
    { x: x + 6, z: z - 6 },
    { x: x + 6, z: z + 6 },
    { x: x - 6, z: z + 6 },
  ],
  h: 10,
  size: 30,
  uses,
})

test('walkers keep to quiet streets, cross on red and never meet a vehicle', () => {
  const street = (way, a, b, tags) => ({ ...road(way, a, b), ...roadInfo(tags) })
  const center = point(1, 0, 0, 'traffic_signals')
  const roads = [
    street(1, point(2, -150, 0), center, { highway: 'primary' }),
    street(1, center, point(3, 150, 0), { highway: 'primary' }),
    street(2, point(4, 0, -110), center, { highway: 'residential' }),
    street(2, center, point(5, 0, 110), { highway: 'residential' }),
    street(3, point(6, -150, 60), point(7, 150, 60), { highway: 'trunk' }),
    street(4, point(8, -100, 9), point(9, 100, 9), { highway: 'footway' }),
    { ...street(5, point(10, 60, -90), point(11, 60, 90), { highway: 'footway' }), level: 1 },
  ]
  const edges = graph(roads)
  const sim = new Traffic(edges, 0, 0, false, 5)
  const main = edges.find((e) => e.way === 1 && e.b.id === 1 && e.dx > 0)
  sim.paths = [{ path: [main, main.next.find((e) => e.way === 1 && e.dx > 0)], modes: 1 }]
  const buildings = [block(15, -70, ['home']), block(15, 70, ['work'])]
  const walkers = new Walkers({ roads, edges, sim, buildings })
  assert.ok(walkers.people.length > 0)
  for (const { points } of walkers.links)
    for (const { x, z } of points) {
      assert.ok(Math.abs(x) < 12, 'main road pavement and bridge stay empty')
      assert.ok(Math.abs(z - 60) > 5, 'the highway stays empty')
    }

  let crossed = 0
  for (let i = 0; i < 8000; i++) {
    const waiting = walkers.people.filter((w) => !w.party.crossing)
    sim.step(0.05, 70)
    walkers.step(0.05)
    for (const w of walkers.people) {
      const { crossing, link } = w.party
      if (!crossing || !link.signal) continue
      if (waiting.includes(w)) {
        assert.equal(green(link.signal, sim.time), false)
        crossed++
      }
      const p = walkers.position(w)
      for (const v of sim.cars) {
        const { x, z } = sim.position(v)
        assert.ok(Math.abs(p.x - x) > kinds[v.kind].half || Math.abs(p.z - z) > kinds[v.kind].width)
      }
    }
  }
  assert.ok(crossed > 5)
  assert.ok(sim.finished > 20)
})

test('walkers need a reachable building and return inside it after a stroll', () => {
  const street = road(1, point(1, -120, 0), point(2, 120, 0))
  const roads = [{ ...street, ...roadInfo({ highway: 'residential' }) }]
  const edges = graph(roads)
  const sim = new Traffic(edges)
  const plan = { crowd: 1, trips: { stroll: 1 } }
  for (const buildings of [[], [block(0, 50, ['home'])]]) {
    const walkers = new Walkers({ roads, edges, sim, buildings, plan })
    assert.ok(walkers.links.length)
    assert.equal(walkers.target(), 0)
    assert.equal(walkers.start(), undefined)
    walkers.step(1)
    assert.equal(walkers.people.length, 0)
  }

  const house = block(0, 15, ['home'])
  house.path.reverse()
  const walkers = new Walkers({ roads, edges, sim, buildings: [house], plan })
  const [door] = walkers.doors
  const inside = (w) => {
    const { x, z } = walkers.position(w)
    assert.ok(Math.abs(x) < 6 && Math.abs(z - 15) < 6)
  }
  assert.ok(walkers.people.length)
  for (const w of walkers.people) {
    assert.equal(w.party.link, door.exit)
    inside(w)
    w.party.stroll = 15
  }
  walkers.plan = { ...plan, crowd: 0 }
  const started = [...walkers.people]
  for (let i = 0; i < 4000 && walkers.people.length; i++) {
    sim.step(0.1, 0)
    walkers.step(0.1)
  }
  assert.equal(walkers.people.length, 0)
  for (const w of started) {
    assert.equal(w.party.link, door.entry)
    inside(w)
  }
})

test('people walk from door to door for the hour, and only to mapped schools', () => {
  const street = (way, a, b) => ({ ...road(way, a, b), ...roadInfo({ highway: 'residential' }) })
  const roads = [
    street(1, point(1, -200, 0), point(2, 0, 0)),
    street(1, point(2, 0, 0), point(3, 200, 0)),
    street(2, point(2, 0, 0), point(4, 0, 200)),
  ]
  const homes = [-160, -130, 130, 160].map((x) => block(x, -15, ['home']))
  const offices = [-100, 100].map((x) => block(x, 15, ['work']))
  const school = block(15, 150, ['school'])
  // This home stands behind an office, so it has no way to the street.
  const hidden = block(-100, 34, ['home'])
  const edges = graph(roads)
  function crowd(buildings, plan) {
    const sim = new Traffic(edges, 0, 0, false, 5)
    const walkers = new Walkers({ roads, edges, sim, buildings, plan: { crowd: 1, ...plan } })
    const seen = new Set(),
      arrived = new Set()
    for (let i = 0; i < 6000; i++) {
      walkers.step(0.05)
      for (const party of walkers.parties) {
        if (!seen.has(party)) assert.ok(walkers.doors.some((door) => door.exit === party.link))
        seen.add(party)
        if (party.link === party.goal?.entry) arrived.add(party)
      }
      for (const w of walkers.people) assert.ok(Number.isFinite(walkers.position(w).x))
    }
    return { walkers, seen: [...seen], arrived }
  }
  const all = [...homes, ...offices, school, hidden]
  const day = crowd(all, { trips: { commute: 1, school: 1 } })
  assert.equal(day.walkers.doors.length, all.length - 1, 'a hidden building has no door')
  assert.ok(day.arrived.size > 5)
  const roles = (list) => new Set(list.map((party) => party.members[0].role))
  assert.deepEqual(roles(day.seen), new Set(['worker', 'student']))
  for (const { goal, members } of day.seen) {
    if (!day.walkers.parties.includes(members[0].party)) {
      for (const w of members) {
        const { x, z } = day.walkers.position(w)
        assert.equal(x, goal.inside.x)
        assert.equal(z, goal.inside.z)
      }
    }
    if (members[0].role === 'student') assert.deepEqual(goal.uses, ['school'])
    assert.ok(members.length <= 3 && (members.length === 1 || members[0].role === 'student'))
  }
  assert.ok(day.seen.some((party) => party.members.length === 3))
  assert.ok(day.walkers.parties.length < day.seen.length, 'people leave at their destination')

  const plan = { trips: { commute: 1, school: 5 } }
  const noSchool = crowd([...homes, ...offices], plan)
  assert.deepEqual(roles(noSchool.seen), new Set(['worker']))

  // A quieter hour needs fewer people.
  const { walkers } = day
  const busy = walkers.people.length
  walkers.plan = { crowd: 0.2, trips: { commute: 1 } }
  walkers.reset()
  assert.ok(walkers.people.length > 0 && walkers.people.length < busy / 2)
})

test('looks fall back per setting and change light, weather and theme independently', () => {
  assert.deepEqual(
    pickLook((key) => ({ time: 'night', weather: 'hail' })[key]),
    {
      ...defaultLook,
      time: 'night',
    },
  )
  const look = (change) => atmosphere({ ...defaultLook, ...change })
  const [day, dusk, night] = ['day', 'dusk', 'night'].map((time) => look({ time }))
  assert.ok(day.sun.power > night.sun.power)
  assert.ok(dusk.sun.offset[1] < day.sun.offset[1], 'dusk shadows are longer')
  assert.equal(day.windows.power, 0)
  assert.ok(dusk.windows.power < night.windows.power && dusk.glow < night.glow)
  const [clear, rain, fog, snow] = ['clear', 'rain', 'fog', 'snow'].map((weather) =>
    look({ weather }),
  )
  assert.ok(!clear.fog && !clear.fall && rain.fall && snow.fall && !fog.fall)
  assert.ok(rain.wet === 1 && snow.snow > 0)
  assert.ok(fog.fog.far < rain.fog.far, 'fog is thicker than rain haze')

  const css = readFileSync('src/style.css', 'utf8')
  for (const theme of looks.theme.filter((name) => !['auto', 'classic'].includes(name))) {
    assert.ok(css.includes(`[data-theme='${theme}']`))
    assert.notDeepEqual(look({ theme }).grade, day.grade)
  }
})
