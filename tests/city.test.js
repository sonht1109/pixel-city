import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { area, parsePin, samples, roadInfo, splitMap, decode } from '../src/map.js'
import { graph, Traffic } from '../src/traffic.js'
import { tileKey, eviction, TileCache } from '../src/cache.js'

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
    for (let step = 0; step < 239; step++) {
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
  assert.ok(rush > run(20))
  assert.equal(run(95), rush)
})
test('a blocked exit stops the next vehicle even on green', () => {
  const sim = junction()
  const lead = sim.spawn(sim.paths[0])
  Object.assign(lead, { index: 1, s: 6, max: 0 })
  const follower = sim.spawn(sim.paths[0])
  sim.time = 12
  for (let i = 0; i < 200; i++) sim.step(0.05, 0)
  assert.equal(follower.index, 0)
  assert.ok(Math.abs(follower.s - 36.75) < 0.01)
  assert.equal(sim.locks.size, 0)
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
    for (let i = 0; i < 520; i++) sim.step(0.125, 55)
    assert.ok(sim.cars.length > 20)
    for (let i = 0; i < 3500; i++) sim.step(0.125, 0)
    assert.equal(sim.cars.length, 0)
  })
test('a shift reuses 12 tiles, generator changes force misses, eviction keeps recent entries', async () => {
  const cache = new TileCache()
  const region = area(samples[0]),
    shifted = area({ ...samples[0], lon: 105.7926 })
  for (const tile of region.tiles) await cache.write(tileKey(region, tile), tile)
  let hits = 0
  for (const tile of shifted.tiles) {
    if (await cache.read(tileKey(shifted, tile), true)) hits++
    assert.equal(await cache.read(tileKey(shifted, tile, null, 999), true), undefined)
  }
  assert.equal(hits, 12)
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
  assert.deepEqual(data.ways[0][1], [4, 1])
  assert.deepEqual(data.turns, [[8, 1, 9, 'only_straight_on']])
  const region = area({ lat: 31, lon: -86 })
  for (const part of splitMap(decode([]), region, region.tiles).values())
    assert.deepEqual(part.roads, [])
})
