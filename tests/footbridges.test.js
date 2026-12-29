import assert from 'node:assert/strict'
import test from 'node:test'
import { scenery, streets } from '../src/geometry.js'
import { area, levelHeight, metres, splitMap } from '../src/map.js'

const region = area({ lat: 0, lon: 0 }, { lat: 0, lon: 0 })
const point = (x, z) => [-z / metres, x / region.dx]
const street = { highway: 'primary', lanes: '6', oneway: 'yes' }
const deck = { highway: 'footway', bridge: 'yes', layer: '1' }
const steps = { highway: 'steps' }
const path = { highway: 'footway' }

test('a footbridge crosses a divided road below the metro and descends on both sidewalks', () => {
  // Royal City layout. Both stairways are inside the rendered six-lane roads.
  // One stairway runs in reverse and the other is long enough for a rest.
  const data = {
    nodes: {
      1: point(-60, -20),
      2: point(60, -20),
      3: point(-60, 20),
      4: point(60, 20),
      5: point(0, -28),
      6: point(0, 23),
      7: point(12, -28),
      8: point(-21, 23),
      9: point(40, -33),
      10: point(-40, 33),
      11: point(-60, 0),
      12: point(60, 0),
      13: point(-17, 39),
      14: point(-6, 39),
      15: point(-6, 50),
      16: point(-17, 50),
    },
    ways: [
      [1, [1, 2], street],
      [2, [4, 3], street],
      [3, [5, 6], deck],
      [4, [5, 7], steps],
      [5, [8, 6], steps],
      [6, [7, 9], path],
      [7, [8, 10], path],
      [8, [11, 12], { railway: 'subway', bridge: 'yes', layer: '2' }],
      [9, [13, 14, 15, 16, 13], { building: 'apartments', height: '26' }],
    ],
    turns: [],
  }
  const tiles = splitMap(data, region, region.tiles)
  const roads = [...tiles.values()].flatMap((t) => t.roads)
  const spans = roads.filter((r) => r.footbridge)
  assert.ok(spans.every((r) => !r.stationAccess))
  const bridge = roads.find((r) => r.way === 3)
  assert.deepEqual([bridge.yA, bridge.yB], [levelHeight, levelHeight])
  assert.equal(roads.find((r) => r.rail).yA, 2 * levelHeight)
  assert.equal(spans.filter((r) => r.steps && r.yA === 0).length, 2)
  const curb = 20 + roads.find((r) => r.base).width / 2
  const [bin] = [...tiles.values()].flatMap((tile) => scenery(tile).bins)
  assert.ok(bin.z > curb + 4, 'the curbside bin leaves the stairs clear')
  for (const r of spans.filter((r) => r.steps)) {
    for (const p of [r.a, r.b]) {
      assert.ok(Math.abs(p.z) - r.width / 2 > curb)
      assert.ok(Math.abs(p.z) < curb + 2.35)
    }
    if (!r.yA) assert.deepEqual(roads.find((o) => !o.level && o.a.id === r.a.id).a, r.a)
    if (r.yB === levelHeight) assert.deepEqual(r.b, r.way === 4 ? bridge.a : bridge.b)
  }
  for (const tile of region.tiles) {
    const part = splitMap(data, region, [tile]).get(tile.id)
    assert.deepEqual(part.roads, tiles.get(tile.id).roads)
    const { boxes, surface } = streets(part.roads, part)
    assert.ok(boxes.every(Number.isFinite) && surface.positions.every(Number.isFinite))
  }
})

test('a direct ramp sharing a street node ends on the far sidewalk without moving the road', () => {
  const data = {
    nodes: {
      1: point(-50, 0),
      2: point(0, 0),
      3: point(50, 0),
      4: point(0, -40),
      5: point(20, 13),
    },
    ways: [
      [1, [1, 2, 3], street],
      [2, [4, 2], { ...deck, highway: 'path' }],
      [3, [2, 5], path],
    ],
    turns: [],
  }
  const roads = [...splitMap(data, region, region.tiles).values()].flatMap((t) => t.roads)
  const ramp = roads.find((r) => r.way === 2 && r.yB === 0)
  const road = roads.find((r) => r.base)
  assert.equal(road.a.z, 0)
  assert.equal(road.b.z, 0)
  assert.ok(ramp.b.z - 1.35 > road.width / 2)
  assert.deepEqual(ramp.b, roads.find((r) => r.way === 3).a)
})

test('split winding stairs climb around every mapped bend to the bridge sidewalk', () => {
  // Like the riverside stairs at Cầu Rồng, the upper way is tagged as
  // a bridge while the lower one connects directly to a ground footpath.
  const data = {
    nodes: {
      1: point(10, 0),
      2: point(1, 0),
      3: point(-2, 1),
      4: point(-3, 4),
      5: point(0, 5),
      6: point(3, 4),
      7: point(4, 1),
      8: point(1, -1),
      9: point(1, -6),
      10: point(-3, 0),
      11: point(10, 20),
      12: point(-40, -6),
      13: point(40, -6),
    },
    ways: [
      [101, [1, 11], path],
      [102, [1, 2, 3, 4, 5], steps],
      [103, [8, 7, 6, 5], { ...steps, bridge: 'yes', layer: '1' }],
      [104, [10, 8, 9], deck],
      [105, [12, 9, 13], deck],
    ],
    turns: [],
  }
  const tiles = splitMap(data, region, region.tiles)
  const roads = [...tiles.values()].flatMap((t) => t.roads)
  const flight = roads.filter((r) => r.steps).sort((a, b) => a.yA - b.yA)
  assert.equal(flight.length, 7)
  assert.equal(flight[0].yA, 0)
  assert.equal(flight.at(-1).yB, levelHeight)
  for (const [i, span] of flight.entries()) {
    assert.ok(span.winding && span.yB > span.yA)
    assert.deepEqual([span.a.id, span.b.id], [i + 1, i + 2])
    if (i) assert.equal(span.yA, flight[i - 1].yB)
  }
  assert.ok(
    roads.filter((r) => r.way === 104).every((r) => r.yA === levelHeight && r.yB === levelHeight),
  )
  for (const tile of region.tiles) {
    const original = tiles.get(tile.id)
    if (!original.roads.some((r) => r.winding)) continue
    const part = splitMap(data, region, [tile]).get(tile.id)
    const scene = streets(part.roads, part)
    assert.deepEqual(scene, streets(original.roads, original))
    assert.ok(scene.boxes.every(Number.isFinite) && scene.surface.positions.every(Number.isFinite))
  }
})
