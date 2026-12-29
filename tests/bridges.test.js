import assert from 'node:assert/strict'
import test from 'node:test'
import { scenery, streets } from '../src/geometry.js'
import { area, levelHeight, metres, splitMap } from '../src/map.js'

function boxes(scene) {
  return Array.from({ length: scene.fixedBoxes }, (_, i) => scene.boxes.slice(i * 8, i * 8 + 8))
}

test('Dragon Bridge has one continuous golden spine between the two carriageways', () => {
  const region = area({ lat: 16.0611, lon: 108.2277 })
  const tags = { highway: 'primary', name: 'Cầu Rồng', bridge: 'yes', oneway: 'yes', lanes: '3' }
  const data = {
    nodes: {
      1: [16.0609809, 108.224349],
      2: [16.0612092, 108.2314498],
      3: [16.0613629, 108.2314441],
      4: [16.0611394, 108.2245595],
    },
    ways: [
      [1, [1, 2], tags],
      [2, [3, 4], tags],
    ],
    turns: [],
  }
  const tiles = splitMap(data, region, region.tiles)
  const gold = []
  for (const tile of region.tiles) {
    const t = tiles.get(tile.id)
    const scene = streets(t.roads, t)
    const parts = boxes(scene).filter((b) => b[7] === 0xffbf12)
    if (!parts.length) continue
    const rebuilt = splitMap(data, region, [tile]).get(tile.id)
    assert.deepEqual(streets(rebuilt.roads, rebuilt).boxes, scene.boxes)
    gold.push(...parts)
  }
  const body = gold.filter((b) => Math.abs(b[3] - 4.3) < 0.01).sort((a, b) => a[0] - b[0])
  assert.equal(body.length, 125)
  for (let i = 1; i < body.length; i++) assert.ok(Math.abs(body[i][0] - body[i - 1][0] - 4) < 0.01)
  assert.ok(
    gold.some(([x, y, , w]) => x > body.at(-1)[0] && y > 25 && w === 15),
    'snout on the east bank',
  )
  assert.ok(body[62][1] > body[27][1] && body[62][1] > body[97][1])
  // A mapped sculpture in the median supersedes the custom decoration.
  const model = {
    ...data,
    nodes: {
      ...data.nodes,
      5: [16.06112, 108.227],
      6: [16.06112, 108.2271],
      7: [16.06116, 108.2271],
      8: [16.06116, 108.227],
    },
    ways: [
      ...data.ways,
      [3, [5, 6, 7, 8, 5], { artwork_type: 'sculpture', min_height: '7', height: '24' }],
    ],
  }
  const mapped = [...splitMap(model, region, region.tiles).values()]
  assert.ok(mapped.some((t) => t.roads.some((r) => r.mappedDragon)))
  for (const t of mapped) assert.ok(!boxes(streets(t.roads, t)).some((b) => b[7] === 0xffbf12))
  const art = scenery(mapped.find((t) => t.shapes.length))
  assert.equal(art.buildings.length, 0)
  assert.ok(art.surface.positions.includes(24))
  const elsewhere = area({ lat: 15, lon: 108.2277 })
  const other = {
    ...data,
    nodes: { 1: [15, 108.226], 2: [15, 108.229] },
    ways: data.ways.slice(0, 1),
  }
  for (const t of splitMap(other, elsewhere, elsewhere.tiles).values())
    assert.ok(t.roads.every((r) => !r.dragonBridge))
})

test('mapped bridge passages carry the roadway through towers without a duplicate deck', () => {
  const pin = { lat: 12, lon: 30 }
  const region = area(pin, pin)
  const point = (x, z) => [pin.lat - z / metres, pin.lon + x / region.dx]
  const road = { highway: 'trunk', lanes: '2', layer: '1' }
  const building = { 'building:part': 'yes', min_height: '9', height: '47' }
  const data = {
    nodes: {
      1: point(0, -95),
      2: point(0, -5),
      3: point(0, 5),
      4: point(0, 115),
      5: point(-10, -5),
      6: point(10, -5),
      7: point(10, 5),
      8: point(-10, 5),
    },
    ways: [
      [101, [1, 2], { ...road, bridge: 'movable' }],
      [102, [2, 3], { ...road, tunnel: 'building_passage' }],
      [103, [3, 4], { ...road, bridge: 'yes' }],
      [104, [5, 6, 7, 8, 5], building],
      [
        105,
        [5, 6, 7, 8, 5],
        { ...building, min_height: '7', height: '9', 'roof:material': 'asphalt' },
      ],
    ],
    turns: [],
  }
  const tiles = [...splitMap(data, region, region.tiles).values()]
  const roads = tiles.flatMap((t) => t.roads)
  assert.ok(roads.length >= 3)
  assert.ok(roads.find((r) => r.way === 101).movable)
  assert.ok(Math.abs(roads.find((r) => r.way === 102).deckWidth - 20) < 0.01)
  for (const r of roads) assert.ok(r.yA === levelHeight && r.yB === levelHeight)
  assert.deepEqual(
    tiles.flatMap((t) => t.shapes.map((s) => s.id)),
    [104],
  )
  const scene = scenery(tiles.find((t) => t.shapes.length))
  assert.ok(boxes(scene).some((b) => b[4] > 9 && Math.abs(b[0]) > 4))
  for (const [x, y, , w, h] of boxes(scene)) {
    if (Math.abs(x) - w / 2 < 3.6) assert.ok(y - h / 2 >= levelHeight + 5 - 1e-4)
  }
  for (const mesh of [scene.surface, scene.glass, scene.ribbon, scene.facade])
    assert.ok(mesh.positions.every((v, i) => i % 3 !== 1 || v >= levelHeight + 5 - 1e-4))
  assert.equal(building.min_height, '9')
  const isolated = { ...data, ways: [data.ways[1]] }
  const ground = [...splitMap(isolated, region, region.tiles).values()].flatMap((t) => t.roads)
  assert.ok(ground.length && ground.every((r) => !r.bridge && !r.yA && !r.yB))
})

test('suspension cables follow mapped supports and require the structure tag', () => {
  const pin = { lat: 0, lon: 0 }
  const region = area(pin, pin)
  const point = (x, z) => [-z / metres, x / region.dx]
  const nodes = { 1: point(0, 0), 2: point(150, 0) }
  const road = { highway: 'primary', lanes: '2', bridge: 'yes', 'bridge:structure': 'suspension' }
  const ways = [[11, [1, 2], road]]
  function wall(id, x1, x2, tags) {
    const refs = [id, id + 1, id + 2, id + 3, id]
    nodes[id] = point(x1, -9)
    nodes[id + 1] = point(x2, -9)
    nodes[id + 2] = point(x2, 9)
    nodes[id + 3] = point(x1, 9)
    ways.push([id, refs, tags])
  }
  wall(20, 0, 150, { 'building:part': 'bridge', height: '8', min_height: '6' })
  wall(30, 10, 20, { building: 'yes', height: '25' })
  const build = () =>
    [...splitMap({ nodes, ways, turns: [] }, region, region.tiles).values()].flatMap((t) => t.roads)
  assert.ok(build().every((r) => !r.suspension))
  wall(40, 130, 140, { building: 'yes', height: '37' })
  const roads = build()
  assert.equal(roads[0].suspension.from.h, 25)
  assert.equal(roads[0].suspension.to.h, 37)
  const scene = streets(roads)
  assert.ok(scene.surface.positions.every(Number.isFinite))
  assert.ok(scene.surface.positions.some((value, i) => i % 3 === 1 && value > 28))
  delete road['bridge:structure']
  assert.ok(build().every((r) => !r.suspension))
})
