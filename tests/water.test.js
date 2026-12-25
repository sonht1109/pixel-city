import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { scenery, streets } from '../src/geometry.js'
import { combineChunks } from '../src/locations.js'
import {
  area,
  decode,
  metres,
  overpassChunkQuery,
  remoteChunks,
  samples,
  size,
  sliceChunks,
  splitMap,
} from '../src/map.js'
import { splitSea } from '../src/water.js'

// Clipping a triangle produces a convex polygon. A point inside is on the
// same side of every directed edge.
function wet(parts, x, z) {
  return parts.some(({ water }) =>
    water.some((ring) => {
      const sides = ring.map(([a, b], i) => {
        const [c, d] = ring[(i + 1) % ring.length]
        return (c - a) * (z - b) - (d - b) * (x - a)
      })
      return sides.some((v) => v > 1e-7) && sides.every((v) => v >= -1e-7)
    }),
  )
}

function trunks({ boxes }) {
  const points = []
  for (let i = 0; i < boxes.length; i += 8)
    if (boxes[i + 7] === 0x9c7355) points.push([boxes[i], boxes[i + 2]])
  return points
}

test('a park spanning a lake keeps trees on the bank and island only', () => {
  const origin = { lat: 0, lon: 0 }
  const region = area(origin, origin)
  const point = (x, z) => [-z / metres, x / region.dx]
  const square = (a, b) => [point(a, a), point(b, a), point(b, b), point(a, b)]
  const nodes = Object.fromEntries(
    [...square(10, 150), ...square(30, 130), ...square(60, 100)].map((p, i) => [i + 1, p]),
  )
  nodes[13] = [...point(40, 70), 'tree']
  nodes[14] = [...point(80, 80), 'tree']
  nodes[15] = [...point(20, 70), 'tree']
  const data = {
    nodes,
    ways: [
      [1, [1, 2, 3, 4, 1], { leisure: 'park' }],
      [2, [5, 6, 7, 8, 5], { natural: 'water' }, [[9, 10, 11, 12, 9]]],
    ],
    turns: [],
  }
  const part = splitMap(data, region, region.tiles).get('0,0')
  assert.deepEqual(trunks(scenery({ ...part, ground: [] })), [
    [80, 80],
    [20, 70],
  ])
  const park = { ...part, trees: [] }
  const dry = trunks(scenery({ ...park, water: [] }))
  const distance = ([x, z]) => Math.max(Math.abs(x - 80), Math.abs(z - 80))
  const expected = dry.filter((p) => distance(p) < 20 || distance(p) > 50)
  assert.ok(expected.length < dry.length && expected.some((p) => distance(p) < 20))
  assert.deepEqual(trunks(scenery(park)), expected)
})

test('roadside trees follow the shore across independently rebuilt tiles', () => {
  const origin = { lat: 0, lon: 0 }
  const region = area(origin, origin)
  const point = (x, z) => [-z / metres, x / region.dx]
  const data = {
    nodes: {
      1: point(3, 10),
      2: point(3, 230),
      3: point(-50, 0),
      4: point(0, 0),
      5: point(0, 120),
      6: point(-50, 120),
    },
    ways: [
      [1, [1, 2], { highway: 'primary' }],
      [2, [3, 4, 5, 6, 3], { natural: 'water' }],
    ],
    turns: [],
  }
  const tiles = region.tiles.filter((t) => t.j === 0 && (t.i === -1 || t.i === 0))
  const all = splitMap(data, region, tiles)
  for (const tile of tiles) {
    const part = splitMap(data, region, [tile]).get(tile.id)
    const trees = trunks(streets(part.roads, part))
    const dry = trunks(streets(part.roads, { ...part, water: [] }))
    assert.ok(dry.some(([, z]) => z < 120) && dry.some(([, z]) => z > 120))
    assert.ok(dry.every(([x]) => Math.floor(x / size) === tile.i))
    assert.deepEqual(
      trees,
      dry.filter(([x, z]) => x > 0 || z > 120),
    )
    const full = all.get(tile.id)
    assert.deepEqual(trunks(streets(full.roads, full)), trees)
  }
})

test('a dry trunk center is insufficient if the trunk overlaps a bank in a cached tile', () => {
  const origin = { lat: 0, lon: 0 }
  const region = area(origin, origin)
  const point = (x, z) => [-z / metres, x / region.dx]
  const data = {
    nodes: {
      1: point(-50, 10),
      2: point(-0.1, 10),
      3: point(-0.1, 90),
      4: point(-50, 90),
      5: [...point(0.1, 40), 'tree'],
      6: [...point(1, 60), 'tree'],
    },
    ways: [[1, [1, 2, 3, 4, 1], { natural: 'water' }]],
    turns: [],
  }
  const tile = region.tiles.find((t) => t.id === '0,0')
  for (const tiles of [[tile], region.tiles]) {
    const part = splitMap(data, region, tiles).get(tile.id)
    assert.equal(part.water.length, 0)
    assert.deepEqual(trunks(scenery(part)), [[1, 60]])
  }
})

test('mapped trees stay out of pools and canals that cross tile edges', () => {
  const origin = { lat: 0, lon: 0 }
  const region = area(origin, origin)
  const point = (x, z) => [-z / metres, x / region.dx]
  const data = {
    nodes: {
      1: point(-2, 10),
      2: point(-2, 90),
      3: point(30, 30),
      4: point(70, 30),
      5: point(70, 70),
      6: point(30, 70),
      7: [...point(2, 50), 'tree'],
      8: [...point(5, 50), 'tree'],
      9: [...point(50, 50), 'tree'],
      10: [...point(4.1, 65), 'tree'],
    },
    ways: [
      [1, [1, 2], { waterway: 'canal', width: '12' }],
      [2, [3, 4, 5, 6, 3], { leisure: 'swimming_pool' }],
    ],
    turns: [],
  }
  const tile = region.tiles.find((t) => t.id === '0,0')
  const part = splitMap(data, region, [tile]).get(tile.id)
  assert.deepEqual(trunks(scenery(part)), [[5, 50]])
})

test('Hoàn Kiếm Lake surrounds Turtle Isle and Jade Island', () => {
  assert.equal(samples.length, 1)
  const data = JSON.parse(readFileSync('public/data/hoan-kiem.json'))
  const region = area(samples[0])
  assert.equal(region.lat, data.lat)
  assert.equal(region.lon, data.lon)
  const parts = [...splitMap(data, region, region.tiles).values()]
  assert.equal(wet(parts, 0, 0), false)
  assert.equal(wet(parts, 40, 0), true)
  assert.equal(wet(parts, -40, 0), true)
  assert.equal(wet(parts, 0, -180), true)
  assert.equal(
    wet(parts, (105.85241 - region.lon) * region.dx, (region.lat - 21.03069) * metres),
    false,
  )
})

test('remote water preserves islands through chunk storage and independent tile rebuilds', () => {
  const region = area({ lat: 45, lon: -122 })
  const chunks = remoteChunks(region.tiles)
  assert.match(overpassChunkQuery(region, chunks), /rel\[type=multipolygon\]\[natural=water\]/)
  const points = [
    [-400, -400],
    [1600, -400],
    [1600, 400],
    [-400, 400],
    [-30, -30],
    [30, -30],
    [30, 30],
    [-30, 30],
  ]
  const elements = [
    {
      type: 'relation',
      id: 42,
      tags: { type: 'multipolygon', natural: 'water' },
      members: [
        { type: 'way', ref: 1, role: 'outer' },
        { type: 'way', ref: 3, role: 'inner' },
        { type: 'way', ref: 2, role: 'outer' },
        { type: 'way', ref: 4, role: 'inner' },
      ],
    },
    { type: 'way', id: 1, nodes: [1, 2, 3] },
    { type: 'way', id: 2, nodes: [1, 4, 3] },
    { type: 'way', id: 3, nodes: [7, 6, 5] },
    { type: 'way', id: 4, nodes: [7, 8, 5] },
    ...points.map(([x, z], i) => ({
      type: 'node',
      id: i + 1,
      lat: region.lat - (region.cz + z) / metres,
      lon: region.lon + (region.cx + x) / region.dx,
    })),
  ]
  const data = decode(elements)
  assert.equal(data.ways.length, 1)
  const sliced = sliceChunks(data, region, chunks)
  const merged = combineChunks([...sliced.values()])
  assert.deepEqual(merged, data)
  const parts = [...splitMap(merged, region, region.tiles).values()]
  assert.equal(wet(parts, region.cx, region.cz), false)
  assert.equal(wet(parts, region.cx + 55, region.cz), true)
  assert.equal(wet(parts, region.cx - 450, region.cz), false)
  const tile = region.tiles.find(({ i, j }) => i * 250 === region.cx && j * 250 === region.cz)
  const chunk = sliced.get(remoteChunks([tile])[0].id)
  const part = splitMap(chunk, region, [tile]).get(tile.id)
  // The island now also has a dry ground mesh. Measure water alone.
  assert.ok(part.ground.length)
  const { positions, indices } = scenery({ ...part, ground: [] }).surface
  let surface = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = Array.from(indices.slice(i, i + 3), (k) => 3 * k)
    surface +=
      ((positions[b + 2] - positions[a + 2]) * (positions[c] - positions[a]) -
        (positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2])) /
      2
  }
  assert.equal(surface, 250 * 250 - 30 * 30)
  // Neither a broken shore nor an incomplete island should become a solid fill.
  for (const id of [2, 4])
    assert.deepEqual(decode(elements.filter((e) => e.type !== 'way' || e.id !== id)).ways, [])
})

test('a tagged shoreline cannot paint over an island in a multi-shore relation', () => {
  const nodes = [
    [0, 0],
    [0, 1],
    [1, 0],
    [3, 3],
    [3, 4],
    [4, 3],
    [3.1, 3.1],
    [3.2, 3.1],
    [3.1, 3.2],
  ]
  const elements = [
    ...nodes.map(([lat, lon], id) => ({ type: 'node', id: id + 1, lat, lon })),
    { type: 'way', id: 10, nodes: [1, 2, 3, 1] },
    { type: 'way', id: 11, nodes: [4, 5, 6, 4], tags: { natural: 'water' } },
    { type: 'way', id: 12, nodes: [7, 8, 9, 7], tags: { place: 'islet' } },
    {
      type: 'relation',
      id: 11,
      tags: { type: 'multipolygon', natural: 'water' },
      members: [
        { type: 'way', ref: 10, role: 'outer' },
        { type: 'way', ref: 11, role: 'outer' },
        { type: 'way', ref: 12, role: 'inner' },
      ],
    },
  ]
  const { ways } = decode(elements)
  assert.deepEqual(
    ways.map(([id]) => id),
    ['r11/0', 'r11/1', 12],
  )
  assert.deepEqual(ways[0][3], [])
  assert.deepEqual(ways[1][3], [[7, 8, 9, 7]])
})

test('Phuket sea follows the split coastline, leaving the pin and offshore islet dry', () => {
  const region = area({ lat: 7.81285116, lon: 98.296146 })
  const data = decode(JSON.parse(readFileSync('tests/fixtures/phuket.json')).elements)
  const chunks = sliceChunks(data, region, remoteChunks(region.tiles))
  const tiles = splitMap(combineChunks([...chunks.values()]), region, region.tiles)
  for (const [lat, lon, sea] of [
    [7.809, 98.293, true], // Fully offshore chunk, no shoreline nodes
    [7.81285, 98.293, true],
    [7.81285, 98.2955, true],
    [7.81285, 98.296146, false],
    [7.812, 98.29584, false],
    [7.812, 98.29589, true],
    [7.816, 98.298, true],
    [7.816, 98.299, false],
    [7.809, 98.297, true],
    [7.809, 98.299, false],
  ]) {
    const x = (lon - region.lon) * region.dx
    const z = (region.lat - lat) * metres
    const tile = region.tiles.find(
      (t) => t.i === Math.floor(x / size) && t.j === Math.floor(z / size),
    )
    const chunk = chunks.get(remoteChunks([tile])[0].id)
    const rebuilt = splitMap(chunk, region, [tile]).get(tile.id)
    for (const part of [tiles.get(tile.id), rebuilt]) {
      assert.equal(wet([part], x, z), sea, `${lat}, ${lon}`)
      const trees = [{ id: 1, x, z }]
      assert.equal(trunks(scenery({ ...part, trees })).length, sea ? 0 : 1)
    }
  }
})

test('sea stays on the right for horizontal shores and opposite channel banks', () => {
  const tile = { water: [] }
  const tiles = [{ bounds: [0, 0, size, size], tile }]
  splitSea(
    [
      [
        [-10, 100],
        [300, 100],
      ],
    ],
    tiles,
  )
  assert.equal(wet([tile], 100, 50), false)
  assert.equal(wet([tile], 100, 150), true)

  tile.water = []
  splitSea(
    [
      [
        [50, 300],
        [50, -10],
      ],
      [
        [200, -10],
        [200, 300],
      ],
    ],
    tiles,
  )
  assert.deepEqual(tile.water, [
    [
      [50, 0],
      [200, 0],
      [200, size],
      [50, size],
    ],
  ])
})

test('a pointed island leaves water beyond its tip and around its sides', () => {
  const tile = { water: [] }
  const island = [
    [25, 100],
    [20, 190],
    [30, 190],
    [25, 100],
  ]
  splitSea([island], [{ bounds: [0, 0, size, size], tile }])
  assert.equal(wet([tile], 125, 50), true)
  assert.equal(wet([tile], 25, 150), false)
  assert.equal(wet([tile], 15, 150), true)
  assert.equal(wet([tile], 35, 150), true)
})
