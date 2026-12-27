// Long-running acceptance check. Inspect every vehicle and walker, including the buffer.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { locate, packCells, combineChunks } from '../src/locations.js'
import { chunkMargin, decode, insideRing, samples, splitMap } from '../src/map.js'
import { Traffic, graph, routeKinds } from '../src/traffic.js'
import { allowedTurn, green } from '../src/network.js'
import { BIKE, BUS, CYCLO, TUKTUK } from '../src/vehicles.js'
import { Walkers } from '../src/walkers.js'
import { scenery } from '../src/geometry.js'
import { cameraBounds } from '../src/view.js'

// Rendered half lengths and half widths of a car, a bike, a bus, a cyclo and a tuk-tuk.
const bodies = [
  [2.325, 1.14],
  [1.26, 0.4],
  [5.23, 1.25],
  [1.47, 0.57],
  [1.47, 0.71],
]

function checkTrips(sim, pin, region) {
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
          Math.abs(p.x - region.cx) > bounds.x + c * halfX + s * halfZ + 10 ||
            Math.abs(p.z - region.cz) > bounds.z + s * halfX + c * halfZ + 10,
        )
    }
}

// Independent projected extents of the rendered vehicle bodies. Check the
// four separating axes, without consulting the simulator's reservations.
function checkBodies(sim, walkers) {
  const bins = new Map()
  const people = walkers.people
  for (const v of [...sim.cars, ...people]) {
    const { x, y, z, angle } = v.party ? walkers.position(v) : sim.position(v)
    const [l, w] = v.party ? [0.25, 0.25] : bodies[v.kind]
    assert.ok(Number.isFinite(x + z + angle))
    const a = {
      x,
      y,
      z,
      c: Math.cos(angle),
      s: Math.sin(angle),
      l,
      w,
    }
    const id = Math.floor(x / 12) * 1024 + Math.floor(z / 12)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const nearby = bins.get(id + 1024 * j + k)
        if (!nearby) continue
        for (const b of nearby) {
          if (Math.abs(y - b.y) >= 2.2) continue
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
          assert.fail(
            (v.party ? 'Walker inside a vehicle at ' : 'Overlapping vehicles at ') +
              [sim.time, x, z],
          )
        }
      }
    // Walkers may pass each other, so only vehicles count as obstacles.
    if (v.party) continue
    if (!bins.has(id)) bins.set(id, [])
    bins.get(id).push(a)
  }
}

const pins = [...samples]
if (process.env.TEST_PACKS === '1') {
  pins.push(
    { id: 'hanoi-pack', pack: 'hanoi', lat: 21.036, lon: 105.8542, left: false },
    { id: 'bangkok-pack', pack: 'bangkok', lat: 13.7467, lon: 100.5328, left: true },
  )
}
if (process.env.BEND_FIXTURE) pins.push({ id: 'bend', lat: 44.045, lon: -121.314, left: false })

const seed = Number(process.env.SEED ?? 721)
const demand = Number(process.env.DEMAND ?? 100)
// Try the traffic mix of another country on the sample streets, for example TH.
if (process.env.REGION) for (const pin of pins) pin.regionCodes = [process.env.REGION]
const selected = pins.filter((pin) => !process.argv[2] || process.argv[2] === pin.id)
assert.ok(selected.length, 'Unknown pin or missing TEST_PACKS / BEND_FIXTURE')
for (const pin of selected) {
  const dir = 'public/packs.local/' + pin.pack
  const pack = pin.pack && JSON.parse(readFileSync(dir + '/index.json'))
  const region = locate(pin, pack ? [pack] : [])
  let data
  if (pack) {
    assert.equal(region.pack, pack)
    data = combineChunks(
      packCells(pack, region.tiles, chunkMargin).map((id) =>
        JSON.parse(gunzipSync(readFileSync(dir + '/' + id + '.json.gz'))),
      ),
    )
  } else if (pin.id === 'bend')
    data = decode(JSON.parse(readFileSync(process.env.BEND_FIXTURE)).elements)
  else data = JSON.parse(readFileSync('public/data/' + pin.id + '.json'))
  const parts = [...splitMap(data, region, region.tiles).values()]
  const roads = parts.flatMap((t) => t.roads)
  const edges = graph(
    roads,
    parts.flatMap((t) => t.turns),
  )
  const sim = new Traffic(edges, region.cx, region.cz, pin.left, seed, pin.regionCodes, {
    busStops: parts.flatMap((t) => t.busStops),
  })
  const walkers = new Walkers({
    roads,
    edges,
    sim,
    buildings: parts.flatMap((t) => scenery(t).buildings),
    cx: region.cx,
    cz: region.cz,
    seed,
    regionCodes: pin.regionCodes,
  })
  assert.ok(walkers.people.length > 50)
  // Check the actual position of each member at both ends of every trip.
  const exits = new Map(walkers.doors.map((d) => [d.exit, d]))
  function checkDoor(party, door) {
    assert.ok(door, 'every trip needs a doorway')
    for (const person of party.members) {
      const { x, z } = walkers.position(person)
      assert.ok(insideRing(x, z, door.footprint), 'walker outside at trip endpoint')
    }
  }
  for (const party of walkers.parties) checkDoor(party, exits.get(party.link))
  const depart = walkers.start.bind(walkers)
  walkers.start = () => {
    const party = depart()
    if (party) checkDoor(party, exits.get(party.link))
    return party
  }
  const remove = walkers.remove.bind(walkers)
  walkers.remove = (party) => {
    const [person] = party.members
    if (person.platform) {
      assert.equal(person.platform.waiting, person)
      assert.ok(person.wait)
      assert.equal(person.x, person.platform.x)
      assert.equal(person.z, person.platform.z)
    } else checkDoor(party, party.goal)
    remove(party)
  }
  let started = 0,
    buses = 0,
    bikes = 0,
    cyclos = 0,
    tuktuks = 0,
    crossed = 0,
    groups = 0
  const spawn = sim.spawn.bind(sim)
  sim.spawn = (route, progress) => {
    const vehicle = spawn(route, progress)
    if (vehicle) started++
    if (vehicle?.kind === BUS) buses++
    if (vehicle?.kind === BIKE) bikes++
    if (vehicle?.kind === CYCLO) cyclos++
    if (vehicle?.kind === TUKTUK) tuktuks++
    return vehicle
  }
  const enter = walkers.enter.bind(walkers)
  walkers.enter = (w) => {
    const entered = enter(w)
    if (entered && w.link.signal) {
      assert.ok(!green(w.link.signal, sim.time))
      assert.ok(sim.stoppedAt(w.link.signal))
    }
    if (entered) crossed++
    if (entered && w.members.length > 1) groups++
    return entered
  }
  assert.ok(sim.paths.length)
  checkTrips(sim, pin, region)
  let completed = 0,
    queuedSeconds = 0,
    peak = 0
  const dt = 0.05
  sim.fill(demand)
  checkBodies(sim, walkers)
  for (let i = 1; i <= 1800 / dt; i++) {
    sim.step(dt, demand)
    queuedSeconds += sim.queued * dt
    walkers.step(dt)
    checkBodies(sim, walkers)
    peak = Math.max(peak, sim.cars.length)
    if (i % (300 / dt) === 0) {
      console.log(pin.id, i * dt, 'seconds', sim.finished, 'completed', sim.cars.length, 'active')
      assert.ok(sim.finished > completed, 'no trip completed in five minutes')
      completed = sim.finished
    }
  }
  if (demand === 100) assert.ok(peak > Math.min(100, sim.capacity / 2))
  const start = sim.time
  while (sim.cars.length && sim.time - start < 3600) {
    sim.step(dt, 0)
    walkers.step(dt)
    checkBodies(sim, walkers)
  }
  assert.equal(sim.cars.length, 0, 'all trips must clear after demand ends')
  assert.equal(sim.finished, started, 'every admitted vehicle must finish')
  assert.ok(crossed > 0 && groups > 0)
  assert.equal(
    buses > 0,
    sim.paths.some((route) => routeKinds(route).includes(BUS)),
  )
  console.log(
    pin.id,
    sim.paths.length,
    'routes',
    peak,
    'peak',
    (queuedSeconds / 1800).toFixed(1),
    'queued on average',
    sim.finished,
    'trips',
    buses,
    'buses',
    bikes,
    'bikes',
    cyclos,
    'cyclos',
    tuktuks,
    'tuk-tuks',
    walkers.people.length,
    'walkers',
    crossed,
    'crossings',
    groups,
    'by groups',
    Math.round(sim.time - start),
    'seconds to drain',
  )
}
