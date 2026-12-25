import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { scenery } from '../src/geometry.js'
import { area, decode, metres, samples, splitMap } from '../src/map.js'
import { graph, Traffic } from '../src/traffic.js'

function project(pin, nodes) {
  const dx = metres * Math.cos((pin.lat * Math.PI) / 180)
  return (id) => {
    const [lat, lon] = nodes[id]
    return { id, x: (lon - pin.lon) * dx, z: (pin.lat - lat) * metres }
  }
}

function tiles(data, pin) {
  const region = area(pin)
  return [...splitMap(data, region, region.tiles).values()]
}

// Compare every arm, including the two halves of a street that continues
// straight through a shared node. The buffer keeps clipped ends out of view.
function intersections(segments) {
  const arms = new Map()
  for (const { way, a, b } of segments) {
    for (const { id, x, z } of [a, b]) {
      if (Math.max(Math.abs(x), Math.abs(z)) >= 250) continue
      const key = [id, x.toFixed(3), z.toFixed(3)].join('/')
      if (!arms.has(key)) arms.set(key, [])
      arms.get(key).push(way)
    }
  }
  for (const [key, ways] of arms) {
    if (ways.length < 3) arms.delete(key)
    else ways.sort()
  }
  return arms
}

// The renderer may reverse a ring for outward-facing walls.
function outline(path) {
  const points = path.map(({ x, z }) => x.toFixed(3) + ',' + z.toFixed(3))
  return [points.join(' '), points.reverse().join(' ')].sort()[0]
}

for (const pin of samples) {
  const data = JSON.parse(readFileSync('public/data/' + pin.id + '.json'))
  const point = project(pin, data.nodes)
  const parts = tiles(data, pin)

  test(pin.id + ' street intersections match the source map', (t) => {
    const streets = new Set([
      'primary',
      'primary_link',
      'secondary',
      'secondary_link',
      'tertiary',
      'residential',
      'unclassified',
      'service',
    ])
    const source = []
    for (const [way, refs, tags] of data.ways) {
      if (
        !streets.has(tags.highway) ||
        tags.area === 'yes' ||
        tags.tunnel === 'yes' ||
        +tags.layer < 0
      )
        continue
      for (let i = 1; i < refs.length; i++)
        source.push({ way, a: point(refs[i - 1]), b: point(refs[i]) })
    }
    const expected = intersections(source)
    assert.ok(expected.size > 0)
    assert.deepEqual(intersections(parts.flatMap((p) => p.roads).filter((r) => r.base)), expected)
    t.diagnostic(expected.size + ' intersections')
  })

  test(pin.id + ' scenery preserves source building footprints across all tiles', (t) => {
    const buildings = parts.flatMap((part) => scenery(part).buildings)
    const actual = new Set(buildings.map(({ path }) => outline(path)))
    assert.equal(actual.size, buildings.length)
    for (const [id, refs, tags] of data.ways) {
      if (
        !tags.building ||
        tags.building === 'no' ||
        tags.location === 'underground' ||
        refs[0] !== refs.at(-1)
      )
        continue
      const path = refs.slice(0, -1).map(point)
      const mean = (key) => path.reduce((sum, p) => sum + p[key], 0) / path.length
      if (Math.max(Math.abs(mean('x')), Math.abs(mean('z'))) >= 500) continue
      assert.ok(
        actual.delete(outline(path)),
        'Missing or changed building ' + id + ' ' + (tags.name || ''),
      )
    }
    assert.equal(actual.size, 0)
    t.diagnostic(buildings.length + ' building footprints')
  })
}

test('explicitly underground buildings stay hidden regardless of layer', () => {
  const data = {
    nodes: { 1: [0, 0], 2: [0, 0.001], 3: [0.001, 0] },
    ways: [
      [10, [1, 2, 3, 1], { building: 'yes', location: 'underground' }],
      [11, [1, 2, 3, 1], { building: 'yes', layer: '-1' }],
      [12, [1, 2], { highway: 'service', layer: '-1' }],
    ],
    turns: [],
  }
  const parts = tiles(data, { lat: 0, lon: 0 })
  assert.deepEqual(
    parts.flatMap((p) => p.shapes.map((s) => s.id)),
    [11],
  )
  assert.deepEqual(
    parts.flatMap((p) => p.roads),
    [],
  )
})

test('Mekong Delta roads follow the two mapped banks without a crossing', () => {
  const pin = { lat: 10.11, lon: 105.49 }
  const data = decode(JSON.parse(readFileSync('tests/fixtures/mekong.json')).elements)
  const region = area(pin)
  const point = project(region, data.nodes)
  const parts = [...splitMap(data, region, region.tiles).values()]
  const segments = parts.flatMap((p) => p.roads)
  const roads = segments.filter((r) => !r.water)
  assert.deepEqual(new Set(roads.map((r) => r.way)), new Set([225076254, 225076255]))
  assert.deepEqual(new Set(segments.filter((r) => r.water).map((r) => r.way)), new Set([225077909]))
  assert.equal(parts.flatMap((p) => scenery(p).buildings).length, 0)

  // Both endpoints of each subdivision must lie on the same source segment.
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  for (const [way, refs] of data.ways) {
    const path = refs.map(point)
    for (const { a, b } of segments.filter((s) => s.way === way)) {
      assert.ok(
        path
          .slice(1)
          .some(
            (end, i) =>
              distance(path[i], a) + distance(a, b) + distance(b, end) <=
              distance(path[i], end) + 1e-6,
          ),
      )
    }
  }
  const sim = new Traffic(graph(segments), region.cx, region.cz)
  const routed = new Set()
  for (const { path } of sim.paths) {
    assert.ok(path.every((e) => e.way === path[0].way))
    routed.add(path[0].way)
  }
  assert.deepEqual(routed, new Set([225076254, 225076255]))
})
