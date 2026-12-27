import assert from 'node:assert/strict'
import test from 'node:test'
import { scenery, streets } from '../src/geometry.js'
import { area, levelHeight, metres, splitMap } from '../src/map.js'
import { graph, Traffic } from '../src/traffic.js'
import { Walkers } from '../src/walkers.js'

const region = area({ lat: 0, lon: 0 }, { lat: 0, lon: 0 })
const point = (x, z) => [-z / metres, x / region.dx]
const deck = { highway: 'footway', bridge: 'yes', layer: '2' }
const foot = { highway: 'footway' }
const steps = { highway: 'steps' }
// Two sets of steps, mapped in opposite directions, join a T over the curb.
// The station and both landings belong to different tiles.
const data = {
  nodes: {
    1: point(-100, 0),
    2: point(100, 0),
    3: point(-20, -25),
    4: point(20, -25),
    5: point(20, -10),
    6: point(0, -10),
    7: point(-20, -10),
    8: point(0, 4),
    9: point(0, 7),
    10: point(-7, 4),
    11: point(7, 4),
    12: point(-30, 4),
    13: point(30, 4),
    14: point(-110, 9),
    15: point(110, 9),
  },
  ways: [
    [1, [1, 2], { highway: 'primary', lanes: '3', oneway: 'yes' }],
    [2, [3, 4, 5, 6, 7, 3], { building: 'transportation', min_height: '8', height: '20' }],
    [3, [9, 8, 6], deck],
    [4, [10, 8], { ...deck, layer: '1' }],
    [5, [8, 11], deck],
    [6, [10, 12], steps],
    [7, [13, 11], steps],
    [8, [12, 14], foot],
    [9, [13, 15], foot],
  ],
  turns: [],
}
const all = [...splitMap(data, region, region.tiles).values()]
const roads = all.flatMap((t) => t.roads)
const access = roads.filter((r) => r.stationAccess)
const height = 2 * levelHeight

test('station stairs clear the street and meet one deck even across tile rebuilds', () => {
  const road = roads.find((r) => r.base)
  assert.equal(road.a.z, 0)
  assert.equal(road.width, 10.8)
  assert.equal(access.filter((r) => r.steps && !r.yA).length, 2)
  assert.equal(access.filter((r) => r.a.door).length, 1)
  const heights = new Map()
  for (const r of access) {
    for (const [p, y] of [
      [r.a, r.yA],
      [r.b, r.yB],
    ]) {
      if (heights.has(p.id)) assert.equal(y, heights.get(p.id))
      heights.set(p.id, y)
      if (r.steps) assert.ok(p.z - r.width / 2 > road.width / 2)
      else assert.equal(y, height)
    }
    if (r.steps && !r.yA) {
      const approach = roads.find((o) => !o.level && o.a.id === r.a.id)
      assert.deepEqual(approach.a, r.a)
    }
  }
  for (const tile of region.tiles) {
    const part = splitMap(data, region, [tile]).get(tile.id)
    assert.deepEqual(part.roads, all[region.tiles.indexOf(tile)].roads)
  }
  const { boxes, surface } = streets(access)
  assert.ok(surface.positions.every(Number.isFinite))
  assert.ok(boxes.every(Number.isFinite))
  const treads = []
  for (let i = 0; i < boxes.length; i += 8) if (boxes[i + 7] === 0xe2e5e4) treads.push(boxes[i + 1])
  assert.ok(new Set(treads).size > 30)
})

test('walkers climb and descend from the station door without stopping traffic below', () => {
  const edges = graph(roads)
  const sim = new Traffic(edges)
  const buildings = all.flatMap((tile) => scenery(tile).buildings)
  buildings.push({
    path: [
      { x: 74, z: 12 },
      { x: 82, z: 12 },
      { x: 82, z: 18 },
      { x: 74, z: 18 },
    ],
    uses: ['home'],
    size: 30,
  })
  const walkers = new Walkers({ roads, edges, sim, buildings, plan: { crowd: 0 } })
  const station = walkers.doors.find((d) => d.node.y)
  const house = walkers.doors.find((d) => !d.node.y)
  assert.equal(walkers.doors.length, 2)
  assert.equal(station.node.y, height)
  for (const [from, to, sign] of [
    [house, station, 1],
    [station, house, -1],
  ]) {
    const party = walkers.add(from.exit, { size: 2 })
    party.goal = to
    const [leader, tail] = party.members
    let last = walkers.position(leader).y
    let climbed = false,
      above = false
    for (let i = 0; i < 1800 && walkers.people.length; i++) {
      walkers.step(0.1)
      const p = walkers.position(leader)
      assert.ok((p.y - last) * sign >= -1e-6 && Math.abs(p.y - last) < 0.15)
      assert.ok((p.y - walkers.position(tail).y) * sign >= -1e-6)
      if (p.y > 0 && p.y < height - 0.001) climbed = true
      if (Math.abs(p.z) < 4) {
        assert.ok(Math.abs(p.y - height) < 1e-6)
        above = true
      }
      assert.equal(party.claims.length, 0)
      last = p.y
    }
    assert.ok(climbed && above)
    assert.equal(walkers.people.length, 0)
    assert.equal(last, to.node.y ?? 0)
  }
})

test('an incomplete entrance cannot generate trips on an isolated deck', () => {
  const clipped = roads.filter((r) => r.stationAccess || r.base)
  const edges = graph(clipped)
  const walkers = new Walkers({ roads: clipped, edges, sim: new Traffic(edges) })
  assert.equal(walkers.doors.length, 0)
  assert.equal(walkers.people.length, 0)
})

test('keep ordinary footbridges and blocked stair approaches out of station routing', () => {
  const sideStreet = [10, [16, 17], { highway: 'residential' }]
  for (const ways of [
    data.ways.filter(([id]) => id !== 2),
    [...data.ways, sideStreet],
    data.ways.map(([id, path, t]) => [id, path, t === steps ? { ...t, foot: 'no' } : t]),
  ]) {
    const nodes = { ...data.nodes, 16: point(18, 0), 17: point(18, 25) }
    const tiles = splitMap({ ...data, nodes, ways }, region, region.tiles)
    const spans = [...tiles.values()].flatMap((t) => t.roads)
    assert.ok(spans.some((r) => r.way === 3 && r.bridge))
    assert.ok(!spans.some((r) => r.stationAccess))
  }
})
