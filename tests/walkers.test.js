import assert from 'node:assert/strict'
import test from 'node:test'
import { activity } from '../src/day.js'
import { roadInfo } from '../src/map.js'
import { dog, maxBoxes } from '../src/models.js'
import { graph, Traffic } from '../src/traffic.js'
import { Walkers } from '../src/walkers.js'

function sidewalk(left = false, buildings = [], plan = { crowd: 0 }) {
  const roads = [
    {
      a: { id: 1, x: -80, z: 0 },
      b: { id: 2, x: 80, z: 0 },
      way: 1,
      length: 160,
      ...roadInfo({ highway: 'residential' }),
    },
  ]
  const edges = graph(roads)
  const sim = new Traffic(edges, 0, 0, left)
  return new Walkers({ roads, edges, sim, plan, buildings })
}

test('oncoming walkers step aside on the sidewalk and return to their paths', () => {
  for (const left of [false, true]) {
    const walkers = sidewalk(left)
    const link = walkers.links.find(
      (l) => !l.rects && l.from.z > 0 && l.from.x < 0 && l.length > 100,
    )
    const reverse = walkers.links.find((l) => l.from === link.to && l.to === link.from)
    const a = walkers.add(link, { d: 76 })
    const b = walkers.add(reverse, { d: 76 })
    for (const w of walkers.people) w.drift = 0
    for (let i = 0; i < 120; i++) {
      walkers.step(0.1)
      const [p, q] = walkers.people.map((w) => walkers.position(w))
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= 0.8)
      for (const { z } of [p, q]) assert.ok(z > 3 && z < 4.5)
    }
    assert.ok(a.d > 86 && b.d > 86)
    for (const w of walkers.people) assert.equal(walkers.position(w).z, link.from.z)
  }
})

test('a faster pedestrian passes a slower group without cutting through it', () => {
  const walkers = sidewalk()
  const link = walkers.links.find((l) => !l.rects && l.length > 100)
  const slow = walkers.add(link, { d: 50, size: 3 })
  const fast = walkers.add(link, { d: 46 })
  slow.speed = 1.1
  fast.speed = 1.6
  for (let i = 0; i < 160; i++) {
    walkers.step(0.1)
    const a = walkers.position(fast.members[0])
    for (const w of slow.members) {
      const b = walkers.position(w)
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 0.79)
    }
  }
  assert.ok(fast.d > slow.d + 2)
})

function building(x, use) {
  return {
    uses: [use],
    h: 9,
    size: 1,
    path: [
      [x - 4, 8],
      [x + 4, 8],
      [x + 4, 15],
      [x - 4, 15],
    ].map(([x, z]) => ({ x, z })),
  }
}

test('dogs accompany some casual morning strolls, never students or commuters', () => {
  const buildings = [building(-45, 'home'), building(25, 'work'), building(55, 'school')]
  for (const [hour, trip] of [
    [5.99, 'stroll'],
    [6, 'stroll'],
    [11.99, 'stroll'],
    [12, 'stroll'],
    [8, 'school'],
    [8, 'commute'],
  ]) {
    const walkers = sidewalk(false, buildings, {
      ...activity(hour, false),
      crowd: 0,
      trips: { [trip]: 1 },
    })
    for (let i = 0; i < 40; i++) assert.ok(walkers.start())
    const owners = walkers.people.filter((w) => w.dog)
    assert.equal(owners.length > 0, trip === 'stroll' && hour >= 6 && hour < 12)
    assert.ok(owners.length < walkers.people.length)
    for (const owner of owners) {
      assert.equal(owner.role, undefined)
      assert.equal(owner.party.tail, owner.dog.lag)
      assert.deepEqual(walkers.position(owner.dog), walkers.position(owner))
    }
  }
})

test('pedestrian settings preserve taxi stops and apply to new trips after resets', () => {
  const walkers = sidewalk(false, [building(0, 'home')], {
    crowd: 1,
    trips: { stroll: 1 },
    hour: 7,
  })
  const full = walkers.target()
  const stops = walkers.sim.taxiStops
  assert.equal(typeof stops, 'function')
  walkers.density = 0
  walkers.reset()
  walkers.step(1)
  assert.equal(walkers.people.length, 0)
  assert.equal(walkers.sim.taxiStops, stops)
  walkers.density = 0.5
  walkers.pets = false
  walkers.reset()
  assert.ok(walkers.people.length > 0)
  assert.equal(walkers.people.length, Math.round(full / 2))
  for (let i = 0; i < 40; i++) assert.ok(walkers.start())
  assert.ok(walkers.people.every((person) => !person.dog))
})

test('a dog follows the route around a corner and returns indoors with its owner', () => {
  const walkers = sidewalk(false, [building(0, 'home')], {
    crowd: 0,
    trips: { stroll: 1 },
    hour: 7,
  })
  for (let i = 0; i < 40 && !walkers.people.length; i++) {
    const p = walkers.start()
    if (!p.members[0].dog) walkers.remove(p)
  }
  const [owner] = walkers.people
  const party = owner.party
  party.stroll = 12
  let turned = false
  for (let i = 0; i < 3000 && walkers.people.length; i++) {
    walkers.sim.step(0.1, 0)
    walkers.step(0.1)
    const a = walkers.position(owner),
      b = walkers.position(owner.dog)
    if (a.angle !== b.angle) turned = true
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 2)
  }
  assert.ok(turned)
  assert.equal(walkers.people.length, 0)
  assert.deepEqual(walkers.position(owner.dog), walkers.position(owner))
  const draw = (walked) => {
    const boxes = []
    dog({ box: (...args) => boxes.push(args), shadow() {} }, { ...owner.dog, walked, wait: 0 })
    assert.ok(boxes.length + 1 <= maxBoxes.dog)
    assert.ok(boxes.flat().every(Number.isFinite))
    return boxes
  }
  assert.notDeepEqual(draw(0), draw(0.2))
})
