import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { scenery } from '../src/geometry.js'
import { combineChunks } from '../src/locations.js'
import {
  area,
  decode,
  metres,
  overpassChunkQuery,
  remoteChunks,
  samples,
  sliceChunks,
  splitMap,
} from '../src/map.js'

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
