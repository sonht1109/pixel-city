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
  const elsewhere = area({ lat: 15, lon: 108.2277 })
  const other = {
    ...data,
    nodes: { 1: [15, 108.226], 2: [15, 108.229] },
    ways: data.ways.slice(0, 1),
  }
  for (const t of splitMap(other, elsewhere, elsewhere.tiles).values())
    assert.ok(t.roads.every((r) => !r.dragonBridge))
})

test('Tower Bridge keeps one elevated road under an open arch with no duplicate slab', () => {
  const pin = { lat: 51.50517, lon: -0.07559 }
  const region = area(pin, pin)
  const point = (x, z) => [pin.lat - z / metres, pin.lon + x / region.dx]
  const road = { name: 'Tower Bridge', highway: 'trunk', lanes: '2', layer: '1' }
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
      [97440715, [1, 2], { ...road, bridge: 'movable' }],
      [153173957, [2, 3], { ...road, tunnel: 'building_passage' }],
      [153173959, [3, 4], { ...road, bridge: 'yes' }],
      [934056830, [5, 6, 7, 8, 5], building],
      [934056844, [5, 6, 7, 8, 5], { ...building, min_height: '7', height: '9' }],
    ],
    turns: [],
  }
  const tiles = [...splitMap(data, region, region.tiles).values()]
  const roads = tiles.flatMap((t) => t.roads)
  assert.ok(roads.length >= 3)
  for (const r of roads) assert.ok(r.yA === levelHeight && r.yB === levelHeight)
  assert.deepEqual(
    tiles.flatMap((t) => t.shapes.map((s) => s.id)),
    [934056830],
  )
  const scene = scenery(tiles.find((t) => t.shapes.length))
  assert.ok(boxes(scene).some((b) => b[4] > 10 && Math.abs(b[0]) > 4))
  for (const [x, y, , w, h] of boxes(scene)) {
    if (Math.abs(x) - w / 2 < 3.6) assert.ok(y - h / 2 > levelHeight + 5)
  }
  for (const mesh of [scene.surface, scene.glass, scene.ribbon, scene.facade])
    assert.ok(mesh.positions.every((v, i) => i % 3 !== 1 || v > levelHeight + 5))
  assert.equal(building.min_height, '9')
})
