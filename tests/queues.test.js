import assert from 'node:assert/strict'
import test from 'node:test'
import { cellAt } from '../src/occupancy.js'
import { roadInfo } from '../src/map.js'
import { graph, Traffic } from '../src/traffic.js'
import { BIKE, CAR } from '../src/vehicles.js'

const point = (id, x, z, tag) => ({ id, x, z, tag })
function road(way, a, b, highway = 'secondary') {
  return {
    way,
    a,
    b,
    length: Math.hypot(b.x - a.x, b.z - a.z),
    ...roadInfo({ highway, oneway: 'yes', lanes: highway === 'secondary' ? '3' : '1' }),
  }
}

// A divided road like Nguyễn Phong Sắc. Two short links and an easy bend
// precede the lights. The road turns sharply just beyond the stop line.
function approach({ active = false, tag, rail } = {}) {
  const a = point(1, 0, 500)
  const entry = point(2, 0, 64, tag)
  const bend = point(3, 0, 44)
  const median = point(4, -1, 32)
  const light = point(5, -6, 1, 'traffic_signals')
  const turn = point(6, -6.2, 0)
  const end = point(7, -219, -500)
  const roads = [a, entry, bend, median, light, turn].map((p, i) =>
    road(10, p, [entry, bend, median, light, turn, end][i]),
  )
  roads.push(road(11, point(8, active ? 500 : 12, 64), entry, 'service'))
  roads.push(road(12, median, point(9, -15, 32), 'secondary_link'))
  const sim = new Traffic(graph(roads, [], new Map([[entry.id, rail]])))
  const route = sim.paths.find((r) => r.path[0].a.id === a.id)
  return { sim, route }
}

test('queues reach the signal past unused side roads and a gentle bend', () => {
  const { sim, route } = approach()
  for (const kind of [CAR, BIKE]) {
    const track = sim.track(route, kind)
    if (kind === BIKE) assert.ok(track.lanes[0].filter)
    const gates = track.points.filter((p) => p.gate)
    assert.equal(gates.length, 1)
    const [p] = gates
    assert.ok(p.gate.signal)
    assert.ok(p.z < 20, 'leave the approach open to queuing')
    assert.ok(track.points[p.end].d > track.starts[5] + 2.25, 'reserve through the turn')
    if (kind === BIKE) assert.ok(p.z > 14, 'protect the start of the sharp bend')
    const v = sim.spawn({ ...route, kinds: [kind], modes: kind === CAR ? 1 : 2 }, 0.39)
    for (let i = 0; i < 300; i++) sim.step(0.05, 0)
    assert.equal(v.speed, 0)
    assert.equal(v.d, p.d)
    sim.reset()
    sim.time = 0
  }
})

test('an incoming route, a stop sign or a rail crossing keeps the side junction clear', () => {
  const rail = { y: 0 }
  for (const options of [{ active: true }, { tag: 'stop' }, { rail }]) {
    const { sim, route } = approach(options)
    if (options.active) assert.ok(sim.paths.some((r) => r.path[0].way === 11))
    const track = sim.track(route, CAR)
    const p = track.points.find((p) => p.gate)
    assert.ok(p.z > 64 && track.points[p.end].z < 64)
    if (options.tag) assert.ok(p.gate.stop)
    if (options.rail) assert.deepEqual(p.gate.rails, [rail])
  }
})

test('cars use every through lane of a major road and respect turn-only arrows', () => {
  const { sim, route } = approach()
  const lanes = () =>
    [0, 1, 2].map((variant) => sim.track({ ...route, variant }, CAR).lanes[0].lane)
  assert.deepEqual(lanes(), [0, 1, 2])
  route.path[0].arrows = ['through', 'through', 'right']
  assert.deepEqual(lanes(), [0, 1, 0])
})

test('a stopped car can reserve a merge once space opens in front of it', () => {
  const path = graph([road(1, point(1, 0, 0), point(2, 200, 0))])
  const sim = new Traffic([])
  const route = { path, modes: 1, kinds: [CAR] }
  const lead = sim.spawn(route, 0.56)
  lead.max = 0
  const car = sim.spawn(route, 0.45)
  const crossing = { walker: true, version: 0, claims: [] }
  const p = car.track.points[car.until]
  const { x, z } = p
  sim.space.claim(
    crossing,
    { x: x + 5, z, y: 0, c: 1, s: 0, h: 0.3, w: 0.3, cell: cellAt(x + 5, z) },
    1,
  )
  for (let i = 0; i < 80; i++) sim.step(0.05, 0)
  assert.equal(car.speed, 0)
  assert.equal(car.blocker, crossing)
  sim.space.release(crossing, Infinity)
  crossing.version++
  sim.step(0.05, 0)
  assert.equal(car.merge?.side, 1)
  assert.equal(car.track.lanes[0].lane, 1)
})
