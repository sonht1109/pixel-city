import assert from 'node:assert/strict'
import test from 'node:test'
import { area, metres, splitMap } from '../src/map.js'
import { scenery } from '../src/geometry.js'
import { Walkers } from '../src/walkers.js'

const origin = { lat: 21, lon: 105 }
const region = area(origin, origin)
// Royal City's stepped outline, rotated across a tile boundary. One of the
// two passages runs backwards and the paths precede the outline in the data.
function entrance() {
  const nodes = {}
  function point(id, u, v) {
    const x = u * 0.8 - v * 0.6 + 2,
      z = 70 + u * 0.6 + v * 0.8
    nodes[id] = [origin.lat - z / metres, origin.lon + x / region.dx]
  }
  const outline = [
    [-16, -5],
    [-13, -5],
    [-10, -5],
    [-10, -7],
    [10, -7],
    [10, -5],
    [13, -5],
    [16, -5],
    [16, 5],
    [13, 5],
    [10, 5],
    [10, 7],
    [-10, 7],
    [-10, 5],
    [-13, 5],
    [-16, 5],
  ]
  outline.forEach(([u, v], i) => point(i + 1, u, v))
  point(17, -13, -40)
  point(18, -13, 40)
  point(19, 13, -40)
  point(20, 13, 40)
  const walk = { highway: 'pedestrian' }
  const ways = [
    [101, [2, 15], { ...walk, tunnel: 'yes' }],
    [102, [10, 7], { ...walk, tunnel: 'yes' }],
    [103, [17, 2], walk],
    [104, [15, 18], walk],
    [105, [19, 7], walk],
    [106, [10, 20], walk],
    [
      107,
      [...outline.map((_, i) => i + 1), 1],
      {
        building: 'yes',
        tourism: 'attraction',
        name: 'VCCA',
        'pixel:name': 'foursquare',
        'pixel:shops': [['Shop', 'shop', origin.lat, origin.lon, 1]],
      },
    ],
  ]
  return { nodes, ways, turns: [] }
}

test('a gate has clear archways on both pedestrian routes and no shop fronts or destinations', () => {
  const data = entrance()
  const tiles = splitMap(data, region, region.tiles)
  const tile = tiles.get('0,0')
  const roads = [...tiles.values()].flatMap((t) => t.roads)
  const detail = scenery(tile)
  assert.equal(detail.buildings.length, 1)
  assert.equal(detail.buildings[0].path.length, 16)
  assert.deepEqual(detail.buildings[0].uses, [])
  assert.deepEqual(detail.signs, [])
  assert.deepEqual(detail.bins, [])
  assert.equal(detail.facade.positions.length, 0)
  const walkers = new Walkers({ roads, edges: [], sim: { paths: [] }, buildings: detail.buildings })
  assert.equal(walkers.ground.at(2, 70), 2)
  for (const id of [101, 102]) {
    const road = roads.find((r) => r.way === id)
    assert.ok(road.walk && !road.level && !road.modes)
    const { a, b } = road
    assert.ok(
      walkers.links.some(
        ({ from, to }) => from.x === a.x && from.z === a.z && to.x === b.x && to.z === b.z,
      ),
    )
    // A line through the arch at head height must be clear, with stone above.
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2
    let overhead = false
    for (let i = 0; i < detail.boxes.length; i += 8) {
      const [bx, by, bz, w, h, d, angle] = detail.boxes.subarray(i, i + 8)
      assert.ok(w > 0 && h > 0 && d > 0)
      const u = (x - bx) * Math.cos(angle) + (z - bz) * Math.sin(angle)
      if (Math.abs(u) > w / 2 + 0.01) continue
      assert.ok(by - h / 2 > 2)
      overhead = true
    }
    assert.ok(overhead)
  }
  const west = region.tiles.find((t) => t.id === '-1,0')
  assert.deepEqual(splitMap(data, region, [west]).get(west.id).roads, tiles.get(west.id).roads)
})

test('a single passage, a basement, or a mapped building use keeps the normal facade', () => {
  for (const change of [
    (ways) => ways.shift(),
    (ways) => (ways[0][2].layer = '-1'),
    (ways) => (ways[0][1] = [2, 10]),
    (ways) => (ways.at(-1)[2].building = 'apartments'),
    (ways) => (ways.at(-1)[2]['building:levels'] = '6'),
    (ways) => (ways.at(-1)[2].shop = 'mall'),
  ]) {
    const data = entrance()
    change(data.ways)
    const tiles = splitMap(data, region, region.tiles)
    const detail = scenery(tiles.get('0,0'))
    assert.ok(!detail.buildings[0].piers)
    assert.ok(detail.signs.some((s) => s.name === 'VCCA'))
    assert.ok([...tiles.values()].every((t) => t.roads.every((r) => r.way > 102)))
  }
})

test('a closed historic city gate needs no inferred passages and respects mapped height', () => {
  const data = entrance()
  data.ways = [[108, [4, 5, 12, 13, 4], { historic: 'city_gate', height: '12' }]]
  const detail = scenery(splitMap(data, region, region.tiles).get('0,0'))
  assert.equal(detail.buildings[0].h, 12)
  assert.equal(detail.buildings[0].piers.length, 2)
})
