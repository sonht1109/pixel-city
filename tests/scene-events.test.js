import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import { daNang, river } from '../src/da-nang.js'
import { area } from '../src/map.js'
import { SceneEvents } from '../src/scene-events.js'
import { venue, yiPeng } from '../src/yi-peng.js'

const fireworks = daNang(area(river), { date: '2026-05-30', hour: 20.5 })
const lanterns = yiPeng(area(venue), { date: '2026-11-24', hour: 20.25 })

function scene() {
  return { scene: new Scene(), pools: { material: { map: null } }, look: {} }
}

test('a reset invalidates both pending renderers before they attach meshes', async () => {
  const view = scene()
  const events = new SceneEvents(view)
  events.setFestival(lanterns, 0, 1)
  const pending = events.pending
  const bridge = events.setBridge([{ dragonStart: 0 }])
  events.reset()
  await Promise.all([pending, bridge])
  assert.equal(events.festival, null)
  assert.equal(events.dragon, null)
  assert.equal(view.scene.children.length, 0)
})

test('the latest venue and hour win during imports, including on a paused view', async () => {
  const view = scene()
  const events = new SceneEvents(view)
  events.setFestival(lanterns, 0, 1)
  const first = events.pending
  events.setFestival(fireworks, 0, 1)
  events.setFestival({ ...fireworks, hour: 21.25 }, 0, 1)
  view.dirty = false
  await Promise.all([first, events.pending])
  assert.equal(view.dirty, true)
  assert.equal(events.festival.phase.set, 2)
  assert.equal(view.scene.children.length, 2)
  const festival = events.festival
  events.setFestival(fireworks, 0, 1)
  assert.equal(events.festival, festival)
  assert.equal(festival.phase.set, 1)
  events.setFestival(null)
  assert.equal(view.scene.children.length, 0)
})
