// Long-running acceptance check. Use the same seed, maps and maximum time
// step as the interactive simulation. Inspect every vehicle, including the buffer.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { area, samples, splitMap } from '../src/map.js'
import { Traffic, graph } from '../src/traffic.js'
import { allowedTurn } from '../src/network.js'
import { cameraBounds } from '../src/view.js'

function checkTrips(sim, pin) {
  const angles = [-0.62, 1.51, 0, Math.PI / 4, Math.PI / 2]
  const pitch = pin.left ? 0.93 : 0.72
  const endpoints = new Set()
  for (const { path, modes } of sim.paths) {
    for (let i = 0; i < path.length; i++) {
      assert.ok(path[i].modes & modes)
      if (i) assert.ok(allowedTurn(path.slice(0, i), path[i]))
    }
    endpoints.add(path[0].a)
    endpoints.add(path.at(-1).b)
  }
  for (const rotation of angles)
    for (const [w, h] of [
      [1360, 850],
      [390, 844],
      [1920, 1080],
    ]) {
      const scale = Math.max(w / 450, h / 265) * 0.72
      const bounds = cameraBounds(w, h, scale, pitch, rotation)
      const c = Math.abs(Math.cos(rotation)),
        s = Math.abs(Math.sin(rotation))
      const halfX = w / (2 * scale),
        halfZ = h / (2 * scale * Math.sin(pitch))
      for (const p of endpoints)
        assert.ok(
          Math.abs(p.x) > bounds.x + c * halfX + s * halfZ + 10 ||
            Math.abs(p.z) > bounds.z + s * halfX + c * halfZ + 10,
        )
    }
}

// Independent projected extents of the rendered vehicle bodies. Check the
// four separating axes, without consulting the simulator's reservations.
function checkBodies(sim) {
  const bins = new Map()
  for (const v of sim.cars) {
    const { x, y, z, angle } = sim.position(v)
    assert.ok(Number.isFinite(x + z + angle))
    const a = {
      x,
      y,
      z,
      c: Math.cos(angle),
      s: Math.sin(angle),
      l: v.bike ? 1.2 : 2.325,
      w: v.bike ? 0.4 : 1.14,
    }
    const id = Math.floor(x / 6) * 1024 + Math.floor(z / 6)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const nearby = bins.get(id + 1024 * j + k)
        if (!nearby) continue
        for (const b of nearby) {
          if (y !== b.y) continue
          const dx = b.x - x,
            dz = b.z - z
          const c = Math.abs(a.c * b.c + a.s * b.s),
            s = Math.abs(a.s * b.c - a.c * b.s)
          if (
            Math.abs(dx * a.c + dz * a.s) >= a.l + c * b.l + s * b.w ||
            Math.abs(dx * a.s - dz * a.c) >= a.w + c * b.w + s * b.l ||
            Math.abs(dx * b.c + dz * b.s) >= b.l + c * a.l + s * a.w ||
            Math.abs(dx * b.s - dz * b.c) >= b.w + c * a.w + s * a.l
          )
            continue
          assert.fail('Overlapping vehicles at ' + [sim.time, x, z])
        }
      }
    if (!bins.has(id)) bins.set(id, [])
    bins.get(id).push(a)
  }
}

for (const pin of samples) {
  if (process.argv[2] && process.argv[2] !== pin.id) continue
  const region = area(pin)
  const parts = [
    ...splitMap(
      JSON.parse(readFileSync('public/data/' + pin.id + '.json')),
      region,
      region.tiles,
    ).values(),
  ]
  const edges = graph(
    parts.flatMap((t) => t.roads),
    parts.flatMap((t) => t.turns),
  )
  const sim = new Traffic(edges, 0, 0, pin.left)
  assert.ok(sim.paths.length)
  checkTrips(sim, pin)
  let completed = 0,
    peak = 0
  const dt = 0.05
  for (let i = 1; i <= 1800 / dt; i++) {
    sim.step(dt, 100)
    checkBodies(sim)
    peak = Math.max(peak, sim.cars.length)
    if (i % (300 / dt) === 0) {
      console.log(pin.id, i * dt, 'seconds', sim.finished, 'completed', sim.cars.length, 'active')
      assert.ok(sim.finished > completed, 'no trip completed in five minutes')
      completed = sim.finished
    }
  }
  assert.ok(peak > 100)
  const start = sim.time
  while (sim.cars.length && sim.time - start < 3600) {
    sim.step(dt, 0)
    checkBodies(sim)
  }
  assert.equal(sim.cars.length, 0, 'all trips must clear after demand ends')
  console.log(
    pin.id,
    sim.paths.length,
    'routes',
    peak,
    'peak',
    sim.finished,
    'trips',
    Math.round(sim.time - start),
    'seconds to drain',
  )
}
