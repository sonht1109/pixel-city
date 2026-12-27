import test from 'node:test'
import assert from 'node:assert/strict'
import { area, metres, splitMap } from '../src/map.js'
import { streets } from '../src/geometry.js'

// Extract mesh vertices at one paint elevation, preserving quad order.
function vertices(surface, height) {
  const result = []
  const p = surface.positions
  for (let i = 0; i < p.length; i += 3)
    if (Math.abs(p[i + 1] - height) < 1e-5) result.push([p[i], p[i + 2]])
  return result
}

test('a short bridge crest does not project round caps above the ramps', () => {
  const road = { way: 1, base: 10, major: true, bridge: true, level: 1, lanes: 4, width: 14.4 }
  const points = [-18, -2, 2, 18].map((x, id) => ({ id, x, z: 10 }))
  const heights = [0, 4.6, 4.6, 0]
  const roads = points.slice(1).map((b, i) => ({
    ...road,
    a: points[i],
    b,
    length: b.x - points[i].x,
    yA: heights[i],
    yB: heights[i + 1],
  }))
  const { surface } = streets(roads)
  for (const y of [4.76, 4.8]) {
    const crest = vertices(surface, y)
    assert.ok(crest.length)
    assert.ok(crest.every(([x]) => Math.abs(x) <= 2))
  }
  const p = surface.positions
  for (let i = 0; i < p.length; i += 3) {
    const run = Math.max(0, Math.abs(p[i]) - 2)
    const asphalt = 4.8 - (run * 4.6) / 16
    // Only the parapets, outside the lanes, may rise above the paint.
    if (Math.abs(p[i + 2] - 10) <= 7.2) assert.ok(p[i + 1] <= asphalt + 0.04)
  }
})

test('a curved crossing has one centered set of stripes even across separate tile builds', () => {
  const pin = { lat: 42, lon: -71 }
  const region = area(pin, pin)
  const point = (x, z) => [pin.lat - z / metres, pin.lon + x / region.dx]
  const tags = { highway: 'primary', lanes: '2' }
  const data = {
    nodes: {
      1: point(-30, 10),
      2: [...point(0, 10), 'traffic_signals'],
      3: point(10, 20),
      4: point(0, 30),
    },
    ways: [
      [1, [1, 2], tags],
      [2, [3, 2], tags],
      [3, [2, 4], { highway: 'footway' }],
    ],
    turns: [],
  }
  const stripes = []
  for (const id of ['-1,0', '0,0']) {
    const tile = region.tiles.find((t) => t.id === id)
    const part = splitMap(data, region, [tile]).get(id)
    const { surface } = streets(part.roads, part)
    stripes.push(...vertices(surface, 0.25))
    for (const y of [0.22, 0.233])
      for (const [x, z] of vertices(surface, y)) assert.ok(Math.hypot(x, z - 10) > 3)
    data.ways.reverse()
  }
  assert.equal(stripes.length, 6 * 4)
  const angle = Math.PI / 8
  for (let i = 0; i < stripes.length; i += 4) {
    const [x, z] = stripes[i],
      [endX, endZ] = stripes[i + 3]
    assert.ok(Math.abs((endZ - z) / (endX - x) - Math.tan(angle)) < 1e-5)
  }
  assert.ok(Math.abs(stripes.reduce((sum, [x]) => sum + x, 0)) < 1e-5)
  assert.ok(Math.abs(stripes.reduce((sum, [, z]) => sum + z - 10, 0)) < 1e-5)
})

test('a shallow fork leaves the joining lane clear and separates overlapping asphalt', () => {
  const pin = { lat: 0, lon: 0 }
  const region = area(pin, pin)
  const point = (x, z) => [-z / metres, x / region.dx]
  const data = {
    nodes: { 1: point(10, 20), 2: point(50, 20), 3: point(90, 20), 4: point(90, 40) },
    ways: [
      [1, [1, 2, 3], { highway: 'primary', lanes: '2' }],
      [2, [2, 4], { highway: 'primary_link', lanes: '2' }],
    ],
    turns: [],
  }
  const part = splitMap(data, region, region.tiles).get('0,0')
  const { surface } = streets(part.roads, part)
  assert.ok(vertices(surface, 0.16).length)
  assert.ok(vertices(surface, 0.2).length)
  const edges = vertices(surface, 0.22).filter(([x]) => x > 50)
  assert.ok(edges.some(([x, z]) => z < 20 && x < 55))
  assert.ok(edges.some(([x, z]) => z > 20 && x > 65))
  assert.ok(edges.every(([x, z]) => z < 20 || x > 64))
})

test('a right-angle crossing bisects the turn and clears lane paint on both sides', () => {
  const p = { id: 2, x: 0, z: 0, tag: 'crossing' }
  const road = { way: 1, base: 8, major: true, lanes: 2, width: 7.2, length: 20 }
  const { surface } = streets([
    { ...road, a: { id: 1, x: -20, z: 0 }, b: p },
    { ...road, a: p, b: { id: 3, x: 0, z: 20 } },
  ])
  const stripes = vertices(surface, 0.25)
  assert.equal(stripes.length, 24)
  const [x, z] = stripes[0],
    [u, v] = stripes[3]
  assert.ok(Math.abs(u - x - (v - z)) < 1e-5)
  const reach = Math.max(...stripes.map(([x, z]) => Math.max(-x, z)))
  for (const y of [0.22, 0.233])
    for (const [x, z] of vertices(surface, y)) assert.ok(Math.max(-x, z) > reach)
})
