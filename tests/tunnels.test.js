import assert from 'node:assert/strict'
import test from 'node:test'
import { area, levelHeight, metres, placeName, splitMap } from '../src/map.js'
import { scenery, streets } from '../src/geometry.js'
import { graph, Traffic } from '../src/traffic.js'
import { intersects, swept } from '../src/occupancy.js'
import { CAR } from '../src/vehicles.js'

// A surface street crosses a tunnel split into two OSM ways. The entrance
// is just east of a tile boundary, with its approach in the western tile.
function crossing(pin, oneway) {
  const region = area(pin, pin)
  const point = (x, z) => [pin.lat - z / metres, pin.lon + x / region.dx]
  const road = { highway: 'primary', lanes: '2', oneway }
  const tunnel = { ...road, tunnel: 'yes', name: 'Underpass' }
  const data = {
    nodes: {
      1: point(-80, 10),
      2: point(2, 10),
      3: point(80, 10),
      4: point(158, 10),
      5: point(240, 10),
      6: point(80, -60),
      7: point(80, 80),
      8: [...point(-6, 15), 'tree'],
    },
    ways: [
      [10, [1, 2], road],
      [11, [2, 3], { ...tunnel, layer: '-1' }],
      [12, [3, 4], tunnel],
      [13, [4, 5], road],
      [14, [6, 7], { highway: 'secondary', name: 'Surface' }],
      [15, [6, 7], { highway: 'footway', tunnel: 'yes' }],
    ],
    turns: [],
  }
  return { data, region }
}

test('tunnel ways connect below a surface crossing with no extra turn or interior portal', () => {
  for (const [pin, direction] of [
    [{ lat: -33, lon: 151 }, 'yes'],
    [{ lat: 52, lon: -1 }, '-1'],
  ]) {
    const { data, region } = crossing(pin, direction)
    const tiles = splitMap(data, region, region.tiles)
    const roads = [...tiles.values()].flatMap((t) => t.roads)
    const buried = roads.filter((r) => r.level < 0)
    assert.ok(roads.every((r) => r.way !== 15))
    assert.equal(buried.filter((r) => r.yA === 0).length, 1)
    assert.equal(buried.filter((r) => r.yB === 0).length, 1)
    const interior = buried.filter((r) => r.yA < 0 && r.yB < 0)
    assert.ok(interior.length >= 2)
    assert.equal(streets(interior).surface.positions.length, 0)
    assert.equal(streets(interior).boxes.length, 0)
    assert.ok(streets(buried).boxes.length > 0)
    assert.equal(placeName(data, { ...region, x: 80, z: 0 }), 'Underpass')

    const edges = graph(roads)
    const start = direction === 'yes' ? 1 : 5
    const path = [edges.find((e) => e.a.id === start)]
    while (path.at(-1).next.length) {
      assert.equal(path.at(-1).next.length, 1)
      path.push(path.at(-1).next[0])
      assert.ok(path.length <= edges.length)
    }
    assert.equal(path.at(-1).b.id, start === 1 ? 5 : 1)
    const simulation = new Traffic([])
    const track = simulation.track({ path }, CAR)
    const i = track.points.findIndex((p) => Math.abs(p.x - 80) < 1.1)
    assert.equal(track.points[i].y, -levelHeight)
    const vehicle = swept(track.points[i], track.points[i + 1], CAR)
    const surface = edges.filter((e) => e.way === 14 && e.dz > 0).sort((a, b) => a.a.z - b.a.z)
    const crossingTrack = simulation.track({ path: surface }, CAR)
    const j = crossingTrack.points.findIndex((p) => Math.abs(p.z - 10) < 1.1)
    const over = swept(crossingTrack.points[j], crossingTrack.points[j + 1], CAR)
    assert.equal(intersects(vehicle, over), false)
    assert.equal(intersects({ ...vehicle, y: 0, top: 0 }, over), true)
  }
})

test('a tile rebuilt beside a tunnel keeps the approach clear of trees', () => {
  const { data, region } = crossing({ lat: 0, lon: 0 }, 'no')
  const tile = region.tiles.find((t) => t.id === '-1,0')
  const part = splitMap(data, region, [tile]).get(tile.id)
  assert.ok(part.roads.every((r) => r.level === 0))
  assert.equal(part.trees.length, 1)
  assert.equal(scenery(part).boxes.length, 0)
})

test('open approaches below grade keep both portals and through traffic at Thanh Xuân', () => {
  const { data, region } = crossing({ lat: 0, lon: 0 }, 'yes')
  // Only the covered part is tagged tunnel=yes. On the east side both
  // carriageways continue in the open with the same layer as the tunnel.
  const road = { highway: 'primary', oneway: 'yes', lanes: '2' }
  const approach = { ...road, layer: '-1' }
  const bore = { ...approach, tunnel: 'yes' }
  for (const id of [1, 2, 4, 5]) {
    const [lat, lon] = data.nodes[id]
    data.nodes[id + 10] = [lat - 16 / metres, lon]
  }
  data.ways = [
    [10, [1, 2], road],
    [11, [2, 4], bore],
    [12, [4, 5], approach],
    [13, [15, 14], approach],
    [14, [14, 12], bore],
    [15, [12, 11], road],
    [16, [6, 7], approach],
    [17, [4, 7], { ...approach, location: 'underground' }],
  ]
  const tiles = splitMap(data, region, region.tiles)
  const roads = [...tiles.values()].flatMap((t) => t.roads)
  assert.ok(roads.every((r) => r.way < 16))
  const edges = graph(roads)
  for (const [start, end, tunnel] of [
    [1, 5, 11],
    [15, 11, 14],
  ]) {
    const buried = roads.filter((r) => r.way === tunnel)
    const portals = buried.filter((r) => !r.yA || !r.yB)
    assert.equal(portals.length, 2)
    for (const r of portals) assert.ok(streets([r]).boxes.length)
    let edge = edges.find((e) => e.a.id === start)
    while (edge.b.id !== end) {
      assert.equal(edge.next.length, 1)
      assert.equal(edge.yB, edge.next[0].yA)
      edge = edge.next[0]
    }
    assert.equal(edge.yB, 0)
  }
})

test('two-way tunnels preserve changes in mapped depth without surfacing between ways', () => {
  const { data, region } = crossing({ lat: 35, lon: 139 }, 'no')
  data.ways[1][2].layer = '-2'
  const roads = [...splitMap(data, region, region.tiles).values()].flatMap((t) => t.roads)
  const deep = roads.filter((r) => r.way === 11)
  assert.equal(Math.min(...deep.map((r) => r.yB)), -2 * levelHeight)
  const edges = graph(roads).filter((e) => e.b.id === 3)
  assert.equal(edges.length, 2)
  for (const edge of edges) {
    assert.equal(edge.yB, -levelHeight)
    assert.equal(edge.next.length, 1)
    assert.equal(edge.next[0].yA, edge.yB)
  }
})
