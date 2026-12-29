import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import { area } from '../src/map.js'
import { SceneEvents } from '../src/scene-events.js'
import { khaoSan, openToTraffic, songkran } from '../src/songkran.js'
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
  for (let i = 1; i <= 200; i++) {
    fight.update(30 + i / 20)
    for (const w of fight.walkers) {
      assert.ok(Math.abs(w.z) < 4 && Math.abs(w.x) < 158)
      if (w.hit) sprayed.add(w)
      if (w.shot == null) continue
      shooting.add(w)
      assert.ok(players.has(w.target) && w.target !== w)
      const dx = w.target.x - w.x,
        dz = w.target.z - w.z
      assert.ok(Math.hypot(dx, dz) < 9)
      assert.ok(dx * Math.cos(w.angle) + dz * Math.sin(w.angle) > 0)
      if (w.target.recent[0] === w) replies++
    }
  }
  assert.ok(replies > 0)
  assert.ok(sprayed.size > players.size * 0.95)
  assert.equal(shooting.size, players.size)
  assert.ok(fight.walkers.every((w) => w.recent.length > 1))
  assert.ok(fight.walkers.some((w) => w.walked > 5))
  fight.seek(15)
  assert.deepEqual(
    fight.walkers.map((w) => w.walked),
    initial,
  )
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
