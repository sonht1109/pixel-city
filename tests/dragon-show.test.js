import assert from 'node:assert/strict'
import test from 'node:test'
import { DragonShow, showNight, showPhase } from '../src/dragon-show.js'
import { atmosphere, defaultLook } from '../src/atmosphere.js'

test('the dragon uses the local Friday through Sunday schedule and major holidays', () => {
  const friday = Date.parse('2026-07-10T14:00Z')
  for (let offset = -4; offset <= 3; offset++) {
    assert.equal(showNight(friday + offset * 86400000, 'auto'), offset >= 0 && offset <= 2)
  }
  for (const date of ['2026-01-01', '2026-02-17', '2026-04-30', '2026-05-01', '2026-09-02']) {
    assert.ok(showNight(Date.parse(date + 'T14:00Z'), 'auto'))
  }
  assert.equal(showNight(Date.parse('2026-07-09T16:59Z'), 'auto'), false)
  assert.equal(showNight(Date.parse('2026-07-09T17:00Z'), 'auto'), true)
  assert.ok(showNight(Date.parse('2026-07-07T14:00Z'), 'weekend'))
  assert.equal(showNight(friday, 'workday'), false)
})

test('two rounds of nine fire bursts, three water rounds, then lights until 21:15', () => {
  const starts = { fire: [], water: [] }
  let last
  for (let i = 0; i < 9000; i++) {
    const { kind, round } = showPhase(i / 10)
    if (kind !== last && kind !== 'lights') starts[kind].push(round)
    last = kind
  }
  assert.deepEqual(starts.fire, [...Array(9).fill(0), ...Array(9).fill(1)])
  assert.deepEqual(starts.water, [0, 1, 2])
  assert.equal(showPhase(-0.01), null)
  assert.equal(showPhase(0).kind, 'fire')
  assert.equal(showPhase(120).kind, 'water')
  assert.equal(showPhase(300).kind, 'lights')
  assert.equal(showPhase(899.99).kind, 'lights')
  assert.equal(showPhase(900), null)
})

function createShow() {
  return new DragonShow([
    {
      a: { x: 100, z: 80 },
      b: { x: 150, z: 80 },
      length: 50,
      width: 10.8,
      yA: 4.6,
      yB: 4.6,
      dragonStart: 475,
    },
  ])
}

test('the dragon follows streetlights except during the show, then returns to yellow', () => {
  const show = createShow()
  const { mesh, lamps } = show
  const light = (hour) => show.setStreetlights(atmosphere(defaultLook, { hour }).streetlights)
  const colors = () => mesh.instanceColor.array.slice(0, lamps.length * 3)
  light(17.99)
  assert.equal(mesh.visible, false)
  light(18)
  assert.ok(mesh.visible && !show.active)
  assert.equal(mesh.count, lamps.length)
  const yellow = colors()
  for (let i = 0; i < yellow.length; i += 3) {
    assert.ok(yellow[i] > yellow[i + 1] && yellow[i + 1] > yellow[i + 2] * 10)
  }
  for (const second of [1, 135, 899]) {
    show.update(second)
    light(21 + second / 3600)
    assert.ok(show.active)
    assert.notDeepEqual(colors(), yellow)
  }
  show.update(900)
  assert.ok(mesh.visible && !show.active)
  assert.equal(mesh.count, lamps.length)
  assert.deepEqual(colors(), yellow)
  light(0)
  light(5.99)
  assert.ok(mesh.visible)
  light(6)
  assert.equal(mesh.visible, false)
  show.dispose()
})

test('live playback joins at the local second, manual playback starts after warm-up and pauses', () => {
  const show = createShow()
  assert.equal(show.mouth.x, 141.5)
  assert.equal(show.mouth.z, 71.5)
  const { mesh, lamps } = show
  const friday = Date.parse('2026-07-10T14:00:00Z')
  const live = { hour: 'auto', type: 'auto' }
  show.play(live, 30, false, friday - 1)
  assert.equal(mesh.visible, false)
  show.play(live, 31, false, friday + 1500)
  assert.ok(mesh.visible && mesh.count > lamps.length)
  const fire = mesh.instanceColor.array.slice()
  show.play(live, 31, true, friday + 135000)
  assert.deepEqual(mesh.instanceColor.array, fire)
  show.play(live, 32, false, friday + 135000)
  assert.ok(mesh.count > lamps.length)
  assert.notDeepEqual(mesh.instanceColor.array, fire)
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
  show.play(live, 33, false, friday + 900000)
  assert.equal(mesh.visible, false)
  const manual = { hour: 21, type: 'weekend' }
  show.play(manual, 30, false, friday)
  show.play(manual, 31, false, friday)
  assert.ok(mesh.count > lamps.length)
  show.play(manual, 330, false, friday)
  assert.equal(mesh.count, lamps.length)
  show.play(manual, 930, false, friday)
  assert.equal(mesh.visible, false)
  show.dispose()
})
