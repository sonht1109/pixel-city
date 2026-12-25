import assert from 'node:assert/strict'
import test from 'node:test'
import { groundStyle, baseGround } from '../src/ground.js'
import { area, metres, overpassChunkQuery, remoteChunks, size, splitMap } from '../src/map.js'
import { scenery } from '../src/geometry.js'

test('parks away from the origin keep their trees and leave paved areas clear', () => {
  const rectangle = (x, width) => [
    [x, 3000],
    [x + width, 3000],
    [x + width, 3040],
    [x, 3040],
  ]
  const park = { polygon: rectangle(5000, 40), style: groundStyle({ leisure: 'park' }) }
  const plaza = { polygon: rectangle(5000, 20), style: groundStyle({ surface: 'paving_stones' }) }
  const render = (ground) => scenery({ shapes: [], trees: [], ground }).boxes
  const boxes = render([park, plaza])
  assert.ok(boxes.length > 0)
  assert.equal(boxes.length * 2, render([park]).length)
  assert.deepEqual(boxes, render([plaza, park]))
  for (let i = 0; i < boxes.length; i += 8) assert.ok(boxes[i] >= 5020)
})

test('mapped material overrides land use while grass, parks and water stay distinct', () => {
  assert.equal(
    groundStyle({ landuse: 'residential', surface: 'asphalt' }),
    groundStyle({ amenity: 'parking' }),
  )
  assert.equal(
    groundStyle({ landcover: 'grass', landuse: 'industrial' }),
    groundStyle({ landuse: 'meadow' }),
  )
  assert.ok(groundStyle({ leisure: 'park' }).trees)
  assert.ok(!groundStyle({ leisure: 'pitch' }).trees)
  assert.ok(!groundStyle({ leisure: 'park', surface: 'concrete' }).trees)
  assert.ok(groundStyle({ natural: 'water' }).y > groundStyle({ surface: 'asphalt' }).y)
  assert.equal(groundStyle({}), undefined)
})

test('base color follows development across the whole view and ignores tunnels and bridges', () => {
  const tile = (footprint, roads = []) => ({ detail: { footprint }, roads })
  const rural = baseGround([tile(0)], size)
  const dense = baseGround([tile(size ** 2 * 0.3)], size)
  assert.ok(((rural >> 8) & 255) > rural >> 16)
  assert.ok(((dense >> 8) & 255) <= dense >> 16)
  const road = { base: 8, width: 10, length: 700 }
  const mixed = baseGround([tile(0), tile(0, [road])], size)
  assert.notEqual(mixed, rural)
  assert.notEqual(mixed, dense)
  assert.equal(mixed, baseGround([tile(3500)], size))
  assert.equal(
    rural,
    baseGround(
      [
        tile(0, [
          { ...road, level: -1 },
          { ...road, bridge: true },
        ]),
      ],
      size,
    ),
  )
})

test('a paved area spans tiles even when its center is outside the rebuilt tile', () => {
  const origin = { lat: 0, lon: 0 }
  const region = area(origin, origin)
  const query = overpassChunkQuery(region, remoteChunks(region.tiles))
  assert.match(query, /way\[landcover\]/)
  assert.match(query, /way\[area=yes\]\[surface\]/)
  const point = (x, z) => [-z / metres, x / region.dx]
  const data = {
    nodes: { 1: point(-200, 10), 2: point(50, 10), 3: point(50, 100), 4: point(-200, 100) },
    ways: [[1, [1, 2, 3, 4, 1], { area: 'yes', surface: 'concrete' }]],
    turns: [],
  }
  const all = splitMap(data, region, region.tiles)
  for (const tile of region.tiles.filter((t) => t.j === 0 && [-1, 0].includes(t.i))) {
    const part = splitMap(data, region, [tile]).get(tile.id)
    assert.deepEqual(part.ground, all.get(tile.id).ground)
    assert.ok(part.ground.length)
    for (const { polygon } of part.ground)
      assert.ok(polygon.every(([x]) => x >= tile.i * size && x <= (tile.i + 1) * size))
    const detail = scenery(part)
    assert.ok(detail.surface.positions.length)
    assert.equal(detail.boxes.length, 0)
  }
})
