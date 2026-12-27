import assert from 'node:assert/strict'
import test from 'node:test'
import { busShelter, maxBoxes } from '../src/models.js'
import { Walkers } from '../src/walkers.js'
import { waitAt } from '../src/buses.js'
import {
  area,
  decode,
  overpassChunkQuery,
  remoteChunks,
  roadInfo,
  samples,
  sliceChunks,
  splitMap,
} from '../src/map.js'
import { combineChunks } from '../src/locations.js'
import { graph, Traffic } from '../src/traffic.js'
import { BIKE, BUS, CAR } from '../src/vehicles.js'
import { cellAt } from '../src/occupancy.js'

test('standalone bus platforms survive overlapping chunks and have one tile owner', () => {
  const region = area(samples[0])
  const chunks = remoteChunks(region.tiles)
  const query = overpassChunkQuery(region, chunks)
  assert.match(query, /node\[highway=bus_stop\]/)
  assert.match(query, /node\[public_transport=platform\]\[bus=yes\]/)
  const elements = [
    { highway: 'bus_stop', name: '34 Văn Cao' },
    { public_transport: 'platform', bus: 'yes' },
    { public_transport: 'platform', tram: 'yes' },
    { public_transport: 'stop_position', bus: 'yes' },
  ].map((tags, id) => ({ type: 'node', id, tags, lat: region.lat, lon: region.lon }))
  const data = combineChunks([...sliceChunks(decode(elements), region, chunks).values()])
  const parts = [...splitMap(data, region, region.tiles).values()]
  assert.deepEqual(
    parts.flatMap((t) => t.busStops).map((s) => s.name),
    ['34 Văn Cao', ''],
  )
})

function avenue(side, hour = 8) {
  const nodes = [-500, -160, 0, 500].map((x, id) => ({ x, z: 0, id }))
  const roads = nodes.slice(1).map((b, i) => ({
    way: 10,
    a: nodes[i],
    b,
    length: b.x - nodes[i].x,
    ...roadInfo({ highway: 'primary', lanes: '5', oneway: 'yes' }),
  }))
  const edges = graph(roads)
  edges[0].arrows = Array(5).fill('through')
  edges[0].arrows[side > 0 ? 4 : 0] = side > 0 ? 'right' : 'left'
  const busStops = [
    { id: 123, x: -50, z: side * (edges[0].width / 2 + 1.3), name: 'Park' },
    { id: 124, x: -40, z: -side * (edges[0].width / 2 + 1.3), name: 'Opposite' },
  ]
  const sim = new Traffic(edges, 0, 0, side < 0, 721, ['VN'], { busStops, hour })
  new Walkers({ roads, edges, sim })
  return sim
}

function passerby(sim, distance = 3, side = sim.side, size = 1) {
  const [stop] = sim.busStops
  const link = sim.walkers.links.find(
    (l) => l.from.z * side > 0 && l.from.x < stop.x - distance && l.to.x > stop.x,
  )
  const party = sim.walkers.add(link, { d: stop.x - distance - link.from.x, size })
  return party.members[0]
}

function tick(sim) {
  sim.step(0.05, 0)
  sim.walkers.step(0.05)
}

for (const side of [1, -1]) {
  const driving = side === 1 ? 'right' : 'left'
  test(
    driving + ' traffic keeps bikes on the outside, cars inside, and buses merge to the curb',
    () => {
      const sim = avenue(side)
      const [platform, opposite] = sim.busStops
      assert.ok(platform.route)
      assert.equal(opposite.route, undefined)
      const { path } = platform.route
      const lanes = (kind) =>
        [
          ...new Set(
            sim.paths.flatMap((route) => sim.tracksFor(route, kind).map((t) => t.lanes[1].lane)),
          ),
        ].sort()
      assert.deepEqual(lanes(BIKE), side === 1 ? [2, 3, 4] : [0, 1, 2])
      assert.deepEqual(lanes(CAR), side === 1 ? [0, 1] : [3, 4])
      const track = sim.track(platform.route, BUS)
      assert.deepEqual(
        track.lanes.map((l) => l.lane),
        side === 1 ? [3, 4, 4] : [1, 0, 0],
      )
      const crossing = track.points.find((p) => p.x >= -151)
      assert.ok((crossing.z - track.lanes[0].offset) * side > 0)
      assert.ok((track.lanes[1].offset - crossing.z) * side > 0)
      assert.equal(track.turns[0].side, side)
      assert.ok(track.platforms[0].across * side > 0)
      assert.equal(track.platforms[0].platform, platform)
      assert.ok(path[0].major)
    },
  )

  test(
    driving + ' traffic waits, boards at the front, exits at the rear and releases the curb',
    () => {
      const sim = avenue(side)
      sim.busRandom = () => 1 // A requested pickup overrides a bus that would pass.
      const [stop] = sim.busStops
      const walker = passerby(sim)
      const start = sim.walkers.position(walker)
      const ride = waitAt(sim, stop)
      assert.equal(ride.passenger, walker)
      assert.equal(walker.x, start.x)
      assert.equal(walker.z, start.z)
      assert.ok(!walker.wait)
      tick(sim)
      assert.ok(walker.x > start.x && walker.x < stop.x)
      for (let i = 0; i < 70 && !walker.wait; i++) tick(sim)
      assert.ok(walker.wait)
      assert.ok(sim.walkers.people.includes(walker))
      assert.equal(ride.passenger.x, stop.x)
      assert.equal(ride.passenger.z, stop.z)
      for (let i = 0; i < 500 && !stop.active; i++) tick(sim)
      const bus = sim.cars[0]
      assert.equal(bus.kind, BUS)
      assert.equal(bus.speed, 0)
      const active = stop.active
      assert.ok(active)
      assert.equal(active.in, ride.passenger)
      assert.equal(sim.walkers.people.length, 0)
      assert.ok(active.in.x > active.out.x)
      const before = active.in.z
      for (let i = 0; i < 25; i++) tick(sim)
      assert.ok((before - active.in.z) * side > 0)
      assert.equal(active.group.claims.length, 1)
      for (let i = 0; i < 90; i++) tick(sim)
      assert.equal(ride.bus, bus)
      assert.equal(active.group.claims.length, 0)
      assert.ok(bus.speed > 0)
      for (let i = 0; i < 1600 && sim.ride; i++) tick(sim)
      assert.equal(sim.ride, null)
      assert.equal(sim.cars.length, 0)
    },
  )
}

test('empty stops do not dispatch a bus or slow down a scheduled one', () => {
  const sim = avenue(1)
  const [stop] = sim.busStops
  assert.equal(waitAt(sim, stop), undefined)
  tick(sim)
  assert.equal(sim.cars.length, 0)
  assert.equal(sim.ride, null)
  sim.busRandom = () => 0
  const bus = sim.spawn(stop.route, 0.39, true)
  const [{ d }] = bus.stops
  tick(sim)
  assert.equal(bus.stops.length, 0)
  for (let i = 0; i < 300 && bus.d <= d; i++) {
    tick(sim)
    assert.ok(bus.speed > 0)
    assert.equal(stop.waiting, null)
    assert.equal(stop.active, null)
  }
  assert.ok(bus.d > d)
})

test('passengers need a clear, short walk and enough time to reach the shelter', () => {
  const sim = avenue(1)
  const [stop] = sim.busStops
  passerby(sim, 1, -1) // Across traffic.
  passerby(sim, 2, 1, 2)
  passerby(sim, 32)
  assert.equal(waitAt(sim, stop), undefined)
  const walker = passerby(sim, 12)
  sim.busRandom = () => 0
  const bus = sim.spawn(stop.route, 0.41, true)
  tick(sim)
  assert.equal(bus.stops.length, 0)
  assert.equal(stop.waiting, null)
  assert.equal(waitAt(sim, stop).passenger, walker)
  sim.busHours(22)
  tick(sim)
  assert.ok(!walker.platform)
  sim.busHours(8)
  sim.walkers.density = 0
  assert.equal(waitAt(sim, stop), undefined)
  sim.walkers.density = 1
  sim.walkers.ground.build(
    [
      [-7, -2],
      [-6, -2],
      [-6, 2],
      [-7, 2],
    ].map(([x, z]) => ({ x: stop.x + x, z: stop.z + z })),
  )
  assert.equal(waitAt(sim, stop), undefined)
})

test('cancelling during the walk lets the same person return to their route', () => {
  const sim = avenue(1)
  const [stop] = sim.busStops
  const walker = passerby(sim, 8)
  const origin = sim.walkers.position(walker)
  waitAt(sim, stop)
  for (let i = 0; i < 30; i++) tick(sim)
  assert.ok(walker.x > origin.x + 1)
  sim.ride = stop.waiting = null
  for (let i = 0; i < 32 && walker.platform; i++) tick(sim)
  assert.ok(!walker.platform)
  assert.deepEqual(sim.walkers.position(walker), origin)
  tick(sim)
  assert.ok(sim.walkers.position(walker).x > origin.x)
  assert.equal(sim.cars.length, 0)
})

test('bus hours include 05:00 and end at 22:00 even during boarding', () => {
  const sim = avenue(1, 4.99)
  const [stop] = sim.busStops
  assert.equal(waitAt(sim, stop), undefined)
  sim.fill(100)
  assert.ok(sim.cars.every((v) => v.kind !== BUS))
  sim.reset()
  sim.busHours(5)
  passerby(sim)
  assert.ok(waitAt(sim, stop))
  sim.busHours(21.99)
  for (let i = 0; i < 500 && !stop.active; i++) tick(sim)
  const group = stop.active.group
  sim.busHours(22)
  assert.equal(sim.cars.length, 0)
  assert.equal(sim.space.active.size, 0)
  assert.equal(group.claims.length, 0)
  assert.equal(sim.ride, null)
  assert.equal(stop.active, null)
  assert.equal(waitAt(sim, stop), undefined)
})

test('a blocked curb holds passengers back and the bus moves on', () => {
  const sim = avenue(1)
  const [stop] = sim.busStops
  const walker = passerby(sim)
  const blocker = { claims: [], walker: true, version: 0 }
  const { x, z } = stop
  sim.space.claim(blocker, { x, z, y: 0, h: 0.4, w: 0.4, c: 1, s: 0, cell: cellAt(x, z) }, Infinity)
  sim.busRandom = () => 0
  const bus = sim.spawn(stop.route, 0.39, true)
  assert.equal(bus.stops.length, 1)
  for (let i = 0; i < 350; i++) {
    tick(sim)
    assert.ok(!stop.active)
  }
  assert.equal(bus.stops.length, 0)
  assert.ok(bus.d > 460)
  assert.equal(stop.waiting, null)
  assert.ok(sim.walkers.people.includes(walker))
  assert.ok(!walker.platform)
})

test('only some buses stop, and waiting can flag down a passing bus already on the road', () => {
  const sim = avenue(1)
  const [stop] = sim.busStops
  sim.busRandom = () => 1
  const passing = sim.spawn(stop.route, 0.39, true)
  assert.deepEqual(passing.stops, [])
  passerby(sim, 1)
  const ride = waitAt(sim, stop)
  for (let i = 0; i < 300 && !ride.bus; i++) tick(sim)
  assert.equal(ride.bus, passing)
  assert.equal(sim.cars.length, 1)

  sim.reset()
  sim.busRandom = () => 0
  const walker = passerby(sim)
  const scheduled = sim.spawn(stop.route, 0.39, true)
  for (let i = 0; i < 300 && !stop.active; i++) tick(sim)
  assert.equal(stop.active, scheduled.stops[0])
  assert.equal(stop.active.in, walker)
  assert.ok(stop.active.out)
  assert.equal(sim.ride, null)
})

test('roofed shelters leave standing and boarding space open on either driving side', () => {
  for (const side of [-1, 1])
    for (const dark of [false, true]) {
      const boxes = [],
        panes = [],
        lamps = []
      busShelter(
        {
          box: (...args) => boxes.push(args),
          pane: (...args) => panes.push(args),
          lamp: (...args) => lamps.push(args),
          pool() {},
        },
        side,
        dark,
      )
      assert.ok(boxes.length <= maxBoxes.shelter)
      assert.equal(panes.length, 5)
      assert.ok(panes.some(([, y, width, , depth]) => y > 2.5 && width >= 5 && depth >= 2))
      assert.equal(lamps.length, dark ? 5 : 0)
      for (const [x, y, w, h, d, , z] of [...boxes, ...panes]) {
        if (y - h / 2 > 2.1 || y + h / 2 < 0.08) continue
        if (Math.abs(x) - w / 2 < 0.5)
          assert.ok(z * side - d / 2 > 0.5, 'keep the path to the front door open')
        assert.ok(Math.abs(z) - d / 2 > 0.5, 'keep both ends open to the sidewalk')
        assert.ok(x - w / 2 > -5, 'keep the rear door clear')
      }
    }
})
