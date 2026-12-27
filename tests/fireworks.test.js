import assert from 'node:assert/strict'
import test from 'node:test'
import { OrthographicCamera } from 'three'
import { atmosphere, defaultLook } from '../src/atmosphere.js'
import { Fireworks } from '../src/fireworks.js'

test('fireworks follow the displayed night sky and the resolved holiday', () => {
  for (const theme of ['classic', 'christmas', 'new-year', 'tet']) {
    const night = ['new-year', 'tet'].includes(theme) ? theme : null
    const current = { holiday: theme, time: 'night', sunHeight: -12 }
    assert.equal(atmosphere(defaultLook, current).fireworks, night)
    for (const time of ['day', 'dusk'])
      assert.equal(atmosphere({ ...defaultLook, time, theme }, current).fireworks, null)
    assert.equal(
      atmosphere({ ...defaultLook, time: 'night', theme }, { time: 'day' }).fireworks,
      night,
    )
  }
})

test('a launch rises, bursts, freezes with the clock and leaves a quiet interval', () => {
  const camera = new OrthographicCamera(-150, 150, 100, -100, 1, 2800)
  camera.position.set(450, 700, 720)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const show = new Fireworks(() => 0.5)
  const { mesh } = show
  const at = (time, theme = 'tet') => show.update(theme, time, camera)
  at(0)
  assert.equal(mesh.visible, false)
  at(3.2)
  assert.ok(mesh.visible)
  const height = mesh.instanceMatrix.array[13]
  const rocket = mesh.count
  at(3.7)
  assert.ok(mesh.instanceMatrix.array[13] > height)
  at(4.5)
  assert.ok(mesh.count > rocket && mesh.count <= mesh.instanceMatrix.count)
  const burst = mesh.instanceMatrix.array.slice()
  assert.ok(burst.every(Number.isFinite))
  camera.position.x += 100
  camera.updateMatrixWorld()
  at(4.5)
  assert.deepEqual(mesh.instanceMatrix.array, burst)
  at(5)
  assert.notDeepEqual(mesh.instanceMatrix.array, burst)
  at(6)
  assert.equal(mesh.visible, false)
  at(18)
  assert.equal(mesh.visible, false)
  at(20.5)
  assert.ok(mesh.visible)
  at(20.5, 'new-year')
  assert.equal(mesh.visible, false)
  at(24.6, 'new-year')
  assert.ok(mesh.visible)
  at(24.6, null)
  assert.equal(mesh.visible, false)
})
