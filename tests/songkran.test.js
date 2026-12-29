import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import { area } from '../src/map.js'
import { SceneEvents } from '../src/scene-events.js'
import { khaoSan, openToTraffic, songkran, streetAngle } from '../src/songkran.js'
import { Walkers } from '../src/walkers.js'
import { WaterFight } from '../src/water-fight.js'

const region = area(khaoSan)
const at = (hour, date = '2026-04-13') => songkran(region, { date, hour })

test('Songkran follows local dates on Khao San Road and leaves adjacent roads open', () => {
  for (const date of ['2026-04-13', '2026-04-14', '2026-04-15', '2027-04-13']) {
    assert.equal(at(11.99, date), null)
    assert.equal(at(12, date).kind, 'songkran')
    assert.equal(at(21.99, date).date, date)
    assert.equal(at(22, date), null)
  }
  assert.equal(at(15, '2026-04-12'), null)
  assert.equal(at(15, '2026-04-16'), null)
  assert.equal(songkran(area({ lat: 13.74, lon: 100.52 }), at(15)), null)
  assert.equal(at(15).x, region.x)
  assert.equal(at(15).z, region.z)
  assert.equal(openToTraffic({ way: 23610119 }), false)
  assert.equal(openToTraffic({ way: 648231368 }), true)
})

test('regular walkers cannot enter Khao San from the pavements or side paths during Songkran', () => {
  const c = Math.cos(streetAngle),
    s = Math.sin(streetAngle)
  const point = (id, x, z) => ({ id, x: region.x + c * x - s * z, z: region.z + s * x + c * z })
  const roads = [
    { a: point(1, -180, 4), b: point(2, 180, 4), walk: true },
    { a: point(3, 0, -100), b: point(4, 0, 100), walk: true },
    { a: point(5, -180, -15), b: point(6, 180, -15), walk: true },
  ]
  function routes(hour) {
    return new Walkers({
      roads,
      edges: [],
      sim: { paths: [] },
      cx: region.cx,
      cz: region.cz,
      pedestrianClosure: at(hour)?.pedestrianClosure,
      plan: { crowd: 0 },
    })
  }
  const during = routes(15)
  assert.ok(during.nodes.some((n) => n.key === '5'))
  const across = (p) => (p.z - region.z) * c - (p.x - region.x) * s
  assert.ok(during.nodes.every((p) => Math.abs(across(p)) > 7))
  assert.ok(during.links.every((link) => across(link.from) * across(link.to) > 0))
  for (const hour of [11, 22]) {
    const open = routes(hour)
    assert.ok(open.links.some((link) => link.from.key === '1' && link.to.key === '2'))
    assert.ok(open.links.some((link) => link.from.key === '3' && link.to.key === '4'))
  }
})

test('players turn to face nearby people, return fire, then move on to new encounters', () => {
  const fight = new WaterFight(at(15), 0.5)
  const players = new Set(fight.walkers)
  const sprayed = new Set(),
    shooting = new Set()
  const initial = fight.walkers.map((w) => w.walked)
  assert.equal(players.size, 384)
  assert.ok(fight.jets > 0)
  fight.update(30)
  fight.update(30)
  assert.deepEqual(
    fight.walkers.map((w) => w.walked),
    initial,
  )
  let replies = 0
  const outside = new Set(fight.walkers.filter((w) => Math.abs(w.z) > 6))
  const entering = new Set(),
    leaving = new Set()
  for (let i = 1; i <= 600; i++) {
    fight.update(30 + i / 20)
    for (const w of fight.walkers) {
      assert.ok(Math.abs(w.z) < 27 && Math.abs(w.x) < 190)
      if (Math.abs(w.z) > 6) {
        assert.ok(w.lane)
        assert.ok(Math.abs(w.x - w.lane.x - w.lane.slope * w.z) <= 0.851)
        if (!outside.has(w)) leaving.add(w)
      }
      if (outside.has(w) && !w.lane) entering.add(w)
      if (w.hit) sprayed.add(w)
      if (w.shot == null) continue
      assert.ok(!w.wait)
      shooting.add(w)
      assert.ok(players.has(w.target) && w.target !== w)
      const dx = w.target.x - w.x,
        dz = w.target.z - w.z
      assert.ok(Math.hypot(dx, dz) <= 7.5)
      assert.ok(dx * Math.cos(w.angle) + dz * Math.sin(w.angle) > 0)
      if (w.target.recent[0] === w) replies++
    }
  }
  assert.ok(entering.size && leaving.size)
  assert.ok(fight.walkers.filter((w) => !w.lane).length > players.size * 0.75)
  assert.ok(fight.walkers.some((w) => Math.abs(w.x) > 160))
  assert.ok(replies > 0)
  assert.ok(sprayed.size > players.size * 0.95)
  assert.equal(shooting.size, players.size)
  assert.ok(fight.walkers.every((w) => w.recent.length > 1))
  assert.ok(fight.walkers.every((w) => w.walked > 5))
  fight.seek(15)
  assert.deepEqual(
    fight.walkers.map((w) => w.walked),
    initial,
  )
  fight.dispose()
})

test('two walkers trade repeated bursts on the move until they separate', () => {
  const fight = new WaterFight(at(15), 2 / 768)
  const [a, b] = fight.walkers
  for (const [w, z] of [
    [a, -2],
    [b, 2],
  ]) {
    Object.assign(w, { x: 0, z, dir: 1, speed: 1.5, water: 20, cooldown: 0, walked: 0 })
  }
  for (let i = 0; i < 80; i++) fight.step(0.05)
  for (const w of [a, b]) {
    assert.ok(w.water <= 17)
    assert.ok(w.x > 5)
    assert.ok(w.recent.includes(w === a ? b : a))
  }
  b.dir = -1
  for (let i = 0; i < 80; i++) fight.step(0.05)
  assert.equal(fight.jets, 0)
  assert.ok(!a.target && !b.target)
  fight.dispose()
})

test('empty guns refill at the nearest rim on either side before returning to play', () => {
  const fight = new WaterFight(at(15), 2 / 768)
  const [a, b] = fight.walkers
  for (const [w, z] of [
    [a, -2],
    [b, 2],
  ]) {
    Object.assign(w, { x: 3.5, z, dir: 1, speed: 1.5, water: 1, cooldown: 0, walked: 0 })
  }
  const pumped = new Set(),
    returned = new Set()
  for (let i = 0; i < 200; i++) {
    fight.step(0.05)
    for (const w of [a, b]) {
      assert.ok(w.water >= 0)
      if (w.pump) {
        pumped.add(w)
        assert.equal(w.water, 0)
        assert.equal(w.shot, null)
        assert.equal(w.refill.side, w === a ? -1 : 1)
        assert.ok(Math.abs(w.z) > 3.5)
        assert.ok(Math.hypot(w.x - w.refill.x, w.z - w.refill.z) <= 0.23)
      }
      if (pumped.has(w) && Math.abs(w.z) < 3 && w.water > 1 && w.shot != null) returned.add(w)
    }
  }
  assert.equal(pumped.size, 2)
  assert.equal(returned.size, 2)
  assert.ok(fight.spots.every((spot) => !spot.busy))
  fight.dispose()
})

test('full crowd and splashes fit their buffers and disabling pedestrians removes both', async () => {
  const view = { scene: new Scene() }
  const events = new SceneEvents(view)
  events.setFestival(at(15), 1, 1)
  await events.pending
  const fight = events.festival
  let boxes = 0
  fight.drawGuests(
    () => true,
    () =>
      (...args) => {
        assert.ok(args.every(Number.isFinite))
        boxes++
      },
    { shadow() {} },
  )
  assert.equal(fight.guests, 768)
  assert.ok(boxes > fight.guests * 20 && boxes <= fight.people.instanceMatrix.count)
  events.setFestival(at(15), 0, 1)
  await events.pending
  assert.equal(fight.group.parent, null)
  assert.equal(events.festival.guests, 0)
  assert.equal(events.festival.jets, 0)
  events.setFestival(null)
  assert.equal(view.scene.children.length, 0)
})
