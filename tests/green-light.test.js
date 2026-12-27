import assert from 'node:assert/strict'
import test from 'node:test'
import { roadInfo } from '../src/map.js'
import { phaseTime } from '../src/network.js'
import { cellAt } from '../src/occupancy.js'
import { graph, Traffic } from '../src/traffic.js'
import { BIKE, CAR, kinds } from '../src/vehicles.js'

function signal(kind) {
  const nodes = [
    { id: 1, x: 0, z: 0 },
    { id: 2, x: 0, z: 100, tag: 'traffic_signals' },
    { id: 3, x: 0, z: 210 },
  ]
  const path = graph(
    nodes.slice(1).map((b, i) => ({
      way: 1,
      a: nodes[i],
      b,
      length: b.z - nodes[i].z,
      ...roadInfo({ highway: 'primary', lanes: '3', oneway: 'yes' }),
    })),
  )
  const sim = new Traffic([])
  const route = { path, modes: kind === BIKE ? 2 : 1, variant: kind === BIKE ? 3 : 1 }
  const tracks = sim.tracksFor(route, kind)
  const [track, other] = tracks
  // Start everyone in the same lane, including riders who could have picked
  // an empty lane at the edge of the map.
  const add = (d) =>
    sim.enter(
      {
        path,
        kind,
        track,
        other,
        bikeTracks: kind === BIKE ? tracks : null,
        half: kinds[kind].half,
        cruise: 12,
        max: 12,
      },
      d / track.total,
    )
  return { sim, add, light: track.lights[0] }
}

for (const kind of [BIKE, CAR]) {
  const name = kind === BIKE ? 'bike' : 'car'
  test('a ' + name + ' moves beside a red queue and can go first on a clear green', () => {
    const { sim, add, light } = signal(kind)
    const lead = add(80)
    for (let i = 0; i < 120; i++) sim.step(0.05, 0)
    assert.equal(lead.d, light.before)
    lead.max = 0
    const next = add(kind === BIKE ? 84 : 78)
    const start = next.d
    for (let i = 0; i < 120; i++) {
      sim.step(0.05, 0)
      const a = sim.position(lead),
        b = sim.position(next)
      assert.ok(
        Math.abs(a.z - b.z) > lead.half + next.half || Math.abs(a.x - b.x) > 2 * kinds[kind].width,
      )
      assert.ok(next.d <= light.before)
    }
    assert.ok(next.merge)
    assert.ok(next.d > start)
    assert.equal(next.d, light.before)
    assert.equal(next.speed, 0)
    sim.time = phaseTime
    sim.step(0.05, 0)
    assert.ok(next.speed > kinds[kind].accel * 0.05)
    for (let i = 0; i < 100; i++) sim.step(0.05, 0)
    assert.equal(lead.d, light.before)
    assert.ok(next.d > light.after)
  })

  test('a ' + name + ' keeps its speed on an open green but stops if the green is ending', () => {
    for (const ending of [false, true]) {
      const { sim, add, light } = signal(kind)
      sim.time = ending ? 2 * phaseTime - 0.5 : phaseTime
      const v = add(76)
      v.speed = 12
      for (let i = 0; i < 100; i++) {
        sim.step(0.05, 0)
        if (ending) assert.ok(v.d <= light.before)
        else assert.equal(v.speed, 12)
      }
      if (ending) assert.equal(v.speed, 0)
      else assert.ok(v.d > light.after)
    }
  })
}

test('a green light cannot release a vehicle through an occupied crosswalk', () => {
  const { sim, add, light } = signal(CAR)
  const pedestrian = { walker: true, claims: [], version: 0 }
  sim.space.claim(
    pedestrian,
    { x: 0, z: 100, y: 0, c: 1, s: 0, h: 6, w: 0.5, cell: cellAt(0, 100) },
    Infinity,
  )
  sim.time = phaseTime
  const v = add(70)
  for (let i = 0; i < 120; i++) sim.step(0.05, 0)
  assert.equal(v.d, light.before)
  assert.equal(v.speed, 0)
  sim.space.release(pedestrian, Infinity)
  pedestrian.version++
  for (let i = 0; i < 100; i++) sim.step(0.05, 0)
  assert.ok(v.d > light.after)
})

test('a rider waits when the turn out of the queue would clip the bike ahead', () => {
  const { sim, add } = signal(BIKE)
  const lead = add(80)
  for (let i = 0; i < 120; i++) sim.step(0.05, 0)
  const v = add(87)
  for (let i = 0; i < 120; i++) sim.step(0.05, 0)
  assert.equal(v.merge, undefined)
  assert.equal(v.speed, 0)
  assert.ok(lead.d - v.d > v.half + lead.half)
})

test('a stopped rider checks for a new opening even when the leader stays still', () => {
  const { sim, add, light } = signal(BIKE)
  const lead = add(80)
  for (let i = 0; i < 120; i++) sim.step(0.05, 0)
  lead.max = 0
  const rider = add(84)
  rider.speed = rider.max = 0
  const blocked = { claims: [], version: 0 }
  for (const x of [-3.6, 1.8, 3.6])
    sim.space.claim(
      blocked,
      { x, z: 90, y: 0, c: 0, s: 1, h: 2, w: 0.5, cell: cellAt(x, 90) },
      Infinity,
    )
  for (let i = 0; i < 30; i++) sim.step(0.05, 0)
  assert.equal(rider.merge, undefined)
  sim.space.release(blocked, Infinity)
  rider.max = 12
  sim.time = phaseTime
  for (let i = 0; i < 120; i++) sim.step(0.05, 0)
  assert.equal(lead.d, light.before)
  assert.ok(rider.merge)
  assert.ok(rider.d > light.after)
})
