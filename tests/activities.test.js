import assert from 'node:assert/strict'
import test from 'node:test'
import { graph, green, Traffic } from '../src/traffic.js'
import { Walkers } from '../src/walkers.js'
import { cellAt, intersects } from '../src/occupancy.js'
import { atmosphere, defaultLook } from '../src/atmosphere.js'
import { raceLine } from '../src/race.js'
import { ride } from '../src/wardrobe.js'
import { taxiToFollow, taxiTrip } from '../src/taxis.js'
import { rng } from '../src/map.js'
import { scenery } from '../src/geometry.js'

function street({
  left = false,
  modes = 3,
  signal = false,
  rail,
  one = false,
  buildings = [],
  blockLength = 120,
} = {}) {
  const points = [-blockLength, 0, blockLength].map((x, id) => ({
    x,
    z: 0,
    id,
    tag: signal && x === 0 ? 'traffic_signals' : undefined,
  }))
  const roads = [0, 1].map((i) => ({
    a: points[i],
    b: points[i + 1],
    length: blockLength,
    base: 6,
    width: 7,
    modes,
    walk: true,
    way: 1,
    one,
    forward: { count: one ? 2 : 1, limit: 12 },
  }))
  const edges = graph(roads, [], new Map([[1, rail]]))
  const sim = new Traffic([], 0, 0, left, 721, ['VN'], { buildings })
  const route = { path: edges.filter((e) => e.dx > 0), modes }
  sim.paths = [route]
  return { sim, route, roads, edges }
}

test('both taxi fleets greet at the curb, carry one passenger and say goodbye at a different door', () => {
  for (const left of [false, true])
    for (const modes of [1, 2]) {
      const { sim, route, roads, edges } = street({ left, modes, blockLength: 320 })
      sim.mix = { ...sim.mix, cars: { taxi: 1 }, frames: { biketaxi: 1 } }
      const buildings = [-260, 260].map((x) => ({
        uses: ['home'],
        size: 1,
        h: 24,
        path: [
          [-5, 8],
          [5, 8],
          [5, 15],
          [-5, 15],
        ].map(([dx, z]) => ({ x: x + dx, z: z * sim.side })),
      }))
      const { doors } = new Walkers({ sim, roads, edges, buildings })
      assert.equal(doors.length, 2)
      const taxi = sim.spawn(route)
      assert.ok(taxi.stops[1].d - taxi.stops[0].d >= 500)
      assert.deepEqual(
        taxi.stops?.map((s) => doors.indexOf(s.door)),
        [0, 1],
      )
      const speech = new Set()
      const payment = []
      let aboard = false
      let waving
      const visited = new Set()
      for (let i = 0; i < 2000 && sim.cars.length; i++) {
        sim.step(0.05, 0)
        assert.equal(taxiToFollow(sim.cars, taxi), taxi.stops.length ? taxi : null)
        if (taxi.pillion) {
          assert.ok(speech.has('Hello!'))
          aboard = true
        }
        const stop = taxi.stops[0]
        const w = stop?.waiting ?? stop?.person
        if (!w) continue
        if (stop.waiting) {
          assert.ok(stop.pickup)
          assert.equal(w.claims.length, 0)
          if (w.wave && taxi.speed > 0) {
            assert.ok(w.wait && w.walked > stop.door.exit.points[1].d)
            waving = w
          }
        } else {
          assert.equal(taxi.speed, 0)
          if (stop.pickup) assert.equal(w, waving)
          else assert.ok(!w.wave)
        }
        assert.equal(Math.sign(w.z), sim.side)
        assert.equal(taxi.pillion, false)
        if (w.payment != null) {
          assert.ok(aboard && !stop.pickup)
          assert.equal(w.text, 'Thanks, bye!')
          assert.ok(w.payment > (payment.at(-1) ?? -1))
          payment.push(w.payment)
        }
        if (w.text) speech.add(w.text)
        if (Math.hypot(w.x - stop.door.inside.x, w.z - stop.door.inside.z) < 0.2)
          visited.add(stop.door)
        if (!stop.pickup) assert.ok(aboard)
      }
      assert.deepEqual([...speech], ['Hello!', 'Thanks, bye!'])
      assert.ok(payment[0] < 0.05 && payment.at(-1) > 0.95)
      assert.deepEqual(
        [...visited].map((d) => doors.indexOf(d)),
        [0, 1],
      )
      assert.equal(sim.finished, 1)
      for (const cell of sim.space.cells.values()) assert.equal(cell.size, 0)
    }
})

test('follow a pickup through drop-off without switching rides or following a stale booking', () => {
  const booking = () => ({
    d: 0,
    stops: [
      { door: {}, d: 80, pickup: true },
      { door: {}, d: 580 },
    ],
  })
  const first = booking()
  const next = booking()
  first.d = 50
  const cars = [{ stops: [{ bin: {} }] }, next, first]
  assert.equal(taxiToFollow(cars), first)
  first.stops.shift()
  assert.equal(taxiToFollow(cars), next)
  assert.equal(taxiToFollow(cars, first), first)
  assert.equal(taxiToFollow([], first), null)
  next.stops.length = 0
  assert.equal(taxiToFollow(cars), first)
  first.stops.shift()
  assert.equal(taxiToFollow(cars, first), null)
  assert.ok(!taxiToFollow(cars))
})

test('taxi fares require at least 500 metres of driving after pickup', () => {
  const stops = [80, 579.9, 580].map((d) => ({ d, door: {}, weight: 1 }))
  assert.equal(taxiTrip(stops.slice(0, 2), 0, rng(1)), undefined)
  assert.deepEqual(
    taxiTrip(stops, 0, rng(1)).map((stop) => stop.d),
    [80, 580],
  )
})

test('a tall entrance gets more rides and a taxi needs two reachable stops ahead', () => {
  const stops = [20, 520, 1020].map((d, i) => ({ d, door: {}, weight: i === 1 ? 5 : 1 }))
  assert.equal(
    taxiTrip(stops, 515, () => 0),
    undefined,
  )
  const random = rng(125)
  let tall = 0
  for (let i = 0; i < 100; i++)
    if (taxiTrip(stops, 0, random).some((s) => s.door === stops[1].door)) tall++
  assert.ok(tall > 80 && tall < 100)
})

test('emergency calls pass red signals only after crossings and train tracks clear', () => {
  for (const model of ['ambulance', 'police']) {
    const rail = { y: 0, passes: [{ from: 30, to: 46, period: 120 }] }
    const { sim, route } = street({ signal: true, modes: 1, rail })
    sim.time = 30
    sim.nextCall = 30
    sim.events = () => (model === 'ambulance' ? 0 : 0.9)
    const v = sim.spawn(route)
    assert.equal(v.model, model)
    let fastest = 0
    for (let i = 0; i < 300; i++) {
      sim.step(0.05, 0)
      fastest = Math.max(fastest, v.speed)
    }
    assert.equal(v.speed, 0)
    assert.equal(v.index, 0)
    if (model === 'ambulance') assert.ok(fastest > 16)
    const person = { walker: true, claims: [], version: 0 }
    sim.space.claim(
      person,
      { x: 0, z: 1.75, y: 0, h: 1, w: 1, c: 1, s: 0, cell: cellAt(0, 1.75) },
      Infinity,
    )
    for (let i = 0; i < 60; i++) sim.step(0.05, 0)
    assert.equal(v.index, 0)
    sim.space.release(person, Infinity)
    person.version++
    for (let i = 0; i < 70; i++) sim.step(0.05, 0)
    assert.equal(green(route.path[0], sim.time), false)
    assert.equal(v.index, 1)
    assert.ok(sim.nextCall > sim.time)
  }
})

const skyline = [{ h: 42 }, { h: 45 }, { h: 60 }]

test('races need three tall buildings even on a clear motorbike route', () => {
  for (const buildings of [[], skyline.slice(1), [...skyline.slice(1), { h: 41.9 }]]) {
    const { sim } = street({ buildings })
    sim.raceNight(2)
    sim.reset()
    sim.raceNight(3)
    assert.equal(sim.race, null)
    assert.equal(sim.cars.length, 0)
  }
  const { sim } = street({ buildings: skyline })
  sim.reset()
  sim.raceNight(2)
  assert.ok(sim.race)
})

test('a night race weaves, honks repeatedly, runs a red and clears its reservations', () => {
  for (const one of [false, true])
    for (const left of [false, true]) {
      const { sim, route } = street({ left, one, signal: true, buildings: skyline })
      sim.events = () => (one ? 0.9 : 0.1)
      sim.time = 30
      for (const hour of [undefined, 0, 1.99, 6, 23]) {
        sim.raceNight(hour)
        assert.equal(sim.race, null)
      }
      sim.raceNight(2)
      sim.raceNight(3)
      const pack = sim.race.riders
      assert.equal(sim.cars.length, one ? 9 : 7)
      assert.equal(pack.at(-1), sim.race.officer)
      assert.ok(pack.slice(0, -2).every((v) => v.racer))
      assert.ok(pack.slice(-2).every((v) => v.emergency && !v.racer))
      const lead = pack[0]
      for (const v of pack)
        assert.equal(ride(v, { tier: 'mild' })[0].helmet, v.racer ? 'bare' : 'full')
      let honks = 0,
        change = false,
        passed = false,
        paired = false,
        ranRed = new Set()
      for (let i = 0; i < 900 && sim.cars.length; i++) {
        sim.step(0.05, 0)
        if (lead.honk === sim.time) honks++
        for (const bike of sim.cars) {
          assert.ok(bike.speed > 0)
          if (bike.emergency) {
            const center = one ? -1.75 : 1.75 * sim.side
            assert.ok(Math.abs(sim.position(bike).z - center) < 1e-6)
          }
          if (bike.index === 1 && !green(route.path[0], sim.time)) ranRed.add(bike)
        }
        if (pack[1].d > lead.d) passed = true
        if (lead.index < lead.path.length && Math.abs(pack[1].d - lead.d) < 0.3) paired = true
        const order = sim.cars.map((v) => v.d).sort((a, b) => a - b)
        for (let j = 2; j < order.length; j++) assert.ok(order[j] - order[j - 2] > 3)
        const { z } = sim.position(lead)
        if (one ? z > 0 : z * sim.side < 0) change = true
      }
      assert.ok(change && honks >= 2)
      assert.ok(passed && paired)
      assert.equal(ranRed.size, pack.length)
      assert.equal(sim.race, null)
      assert.equal(sim.finished, pack.length)
      assert.equal(sim.space.active.size, 0)
      for (const cell of sim.space.cells.values()) assert.equal(cell.size, 0)
      sim.raceNight(4)
      assert.equal(sim.race, null)
      sim.reset()
      sim.paths = [{ ...route, modes: 1 }]
      sim.raceNight(3)
      assert.ok(!sim.race)
    }
})

test('rows choose different stretches to weave while police hold their lane', () => {
  const { sim } = street({ one: true, buildings: skyline })
  sim.events = () => 0.5
  sim.raceNight(2)
  const { riders } = sim.race
  const changes = riders.map((v) => v.track.points.findIndex((p) => p.z > 0))
  assert.ok(changes.slice(0, 6).every((index) => index > 0))
  assert.ok(changes[1] < changes[3] && changes[3] < changes[5])
  assert.deepEqual(changes.slice(-2), [-1, -1])
  const crossing = riders[0].track.points[changes[0]].rect
  assert.equal(sim.space.holder(crossing), sim.race.officer)
  sim.raceNight(3, true)
  assert.equal(sim.space.holder(crossing), null)
})

test('both officers brake for bends and catch up without overlapping the pack', () => {
  for (const z of [-120, 120]) {
    const { sim, roads } = street({ buildings: skyline })
    roads[1].b = { x: 0, z, id: 2 }
    sim.paths = [{ path: graph(roads).filter((e) => e.a.id < e.b.id), modes: 3 }]
    sim.raceNight(2)
    const { riders } = sim.race
    const police = riders.slice(-2)
    const braking = new Set(),
      catching = new Set()
    while (sim.race) {
      const bodies = []
      for (const v of sim.cars) {
        const p = sim.position(v)
        const body = { ...p, c: Math.cos(p.angle), s: Math.sin(p.angle), h: 1.28, w: 0.4 }
        assert.ok(!bodies.some((b) => intersects(b, body)))
        bodies.push(body)
        if (!v.emergency) continue
        if (Math.abs(v.d - 120) < 10 && v.speed < 18) braking.add(v)
        if (v.d > 130 && v.speed > 24 && braking.has(v)) catching.add(v)
      }
      sim.step(0.05, 0)
    }
    assert.deepEqual([...catching], police)
    for (const v of police) assert.ok(Math.abs(v.speed - 22) < 1e-6)
    assert.equal(sim.finished, riders.length)
  }
})

test('tree variations share a fixed box budget and are stable across rebuilds', () => {
  const trees = Array.from({ length: 60 }, (_, id) => ({ id, x: 10 * id, z: 5 }))
  const render = () => scenery({ trees, shapes: [] }).boxes
  const boxes = render()
  assert.deepEqual(boxes, render())
  assert.equal(boxes.length, trees.length * 4 * 8)
  const shapes = new Set()
  for (let i = 0; i < boxes.length; i += 32)
    shapes.add(Math.round((boxes[i + 11] / boxes[i + 3]) * 1000))
  assert.equal(shapes.size, 4)
})

test('a race stays on its side when the oncoming lane is occupied', () => {
  const { sim, edges } = street({ buildings: skyline })
  sim.events = () => 0.1
  const oncoming = sim.spawn({ path: edges.filter((e) => e.dx < 0).reverse(), modes: 1 }, 0.68)
  oncoming.max = 0
  sim.raceNight(3)
  const lead = sim.race.riders[0]
  for (let i = 0; i < 80; i++) {
    sim.step(0.05, 0)
    const { x, z } = sim.position(lead)
    if (x <= sim.position(oncoming).x + 4) assert.ok(z > 0)
  }
  assert.ok(sim.position(lead).x > sim.position(oncoming).x)
})

for (const blocked of ['pickup', 'drop-off'])
  test(`a blocked ${blocked} ends the booking without a payment or a parked taxi`, () => {
    const { sim, route, roads, edges } = street({ modes: 1, blockLength: 320 })
    const buildings = [-260, 260].map((x) => ({
      uses: ['home'],
      size: 1,
      h: 10,
      path: [
        [-5, 8],
        [5, 8],
        [5, 15],
        [-5, 15],
      ].map(([dx, z]) => ({ x: x + dx, z })),
    }))
    new Walkers({ sim, roads, edges, buildings })
    const taxi = sim.spawn(route)
    assert.equal(taxi.stops.length, 2)
    const { x, z } = taxi.stops[blocked === 'pickup' ? 0 : 1].door.node
    sim.space.claim(
      { walker: true, claims: [] },
      { x, z, y: 0, h: 0.35, w: 0.35, c: 1, s: 0, cell: cellAt(x, z) },
      Infinity,
    )
    for (let i = 0; i < 1600 && sim.cars.length; i++) {
      sim.step(0.05, 0)
      const stop = taxi.stops[0]
      assert.ok(stop?.person?.payment == null)
      if (blocked === 'pickup') assert.ok(!taxi.pillion && !stop?.person)
    }
    assert.equal(taxi.pillion, blocked === 'drop-off')
    assert.equal(taxiToFollow(sim.cars, taxi), null)
    assert.equal(taxi.stops.length, 0)
    assert.equal(sim.finished, 1)
  })

test('race horns continue between police orders, taunts and the occasional laugh', () => {
  const { sim } = street({ buildings: skyline })
  sim.events = () => 0.5
  sim.raceNight(2)
  const race = sim.race
  assert.equal(race.riders.length, 8)
  const order = raceLine(race, 0)
  assert.equal(order.owner, race.officer)
  assert.match(order.text, /Pull over/)
  assert.match(raceLine(race, 8).text, /under arrest/)
  const replies = Array.from({ length: 10 }, (_, i) => raceLine(race, i * 8 + 3))
  assert.ok(replies.every((line) => line.owner.racer))
  assert.match(replies[0].text, /officer/)
  assert.match(replies[1].text, /gear/)
  assert.notEqual(replies[0].owner, replies[1].owner)
  assert.equal(replies.filter((line) => /haha|hehe/i.test(line.text)).length, 2)
  assert.equal(raceLine(race, 6), undefined)
  assert.equal(raceLine({ ...race, riders: race.riders.slice(-2) }, 3), undefined)
  for (let i = 0; i < 55; i++) sim.step(0.05, 0)
  assert.ok(race.riders.every((v) => !v.racer || v.honk > 0))
  assert.equal(raceLine(race, sim.time), undefined)
})

test('the whole line must clear the rail crossing before the train', () => {
  const rail = { y: 0, passes: [{ from: 4, to: 12, period: 60 }] }
  const { sim } = street({ buildings: skyline, rail })
  sim.raceNight(3)
  assert.ok(!sim.race)
  assert.equal(sim.cars.length, 0)
  assert.equal(sim.space.active.size, 0)
  sim.reset()
  sim.time = 15
  sim.raceNight(3)
  assert.ok(sim.race)
})

test('cross traffic and pedestrians wait until the officer clears their crossing', () => {
  const { sim } = street({ buildings: skyline, signal: true })
  sim.events = () => 0.1
  sim.raceNight(2)
  const { officer } = sim.race
  const crossing = { x: 0, z: 0, c: 0, s: 1, y: 0, h: 5, w: 0.5, cell: cellAt(0, 0), end: 10 }
  const walker = { walker: true, walked: 0, claims: [] }
  const [edge] = graph([
    {
      a: { id: 7, x: 0, z: -45 },
      b: { id: 8, x: 0, z: 90 },
      length: 135,
      width: 4,
      one: true,
      modes: 1,
    },
  ])
  const car = sim.spawn({ path: [edge], modes: 1 })
  assert.ok(car)
  let passed = false
  for (let i = 0; i < 300; i++) {
    sim.step(0.05, 0)
    if (sim.position(officer).x < 2) {
      assert.ok(sim.position(car).z < 0)
      assert.equal(sim.space.cross(walker, [crossing]), false)
    } else if (sim.position(car).z > 5) passed = true
  }
  assert.ok(passed)
  assert.ok(sim.space.cross(walker, [crossing]))
})

test('an occupied race lane prevents a partial start and leaves the original claims intact', () => {
  const { sim, route } = street({ buildings: skyline })
  const car = sim.spawn({ ...route, modes: 1 }, 0.5)
  const claims = car.claims.length
  sim.raceNight(2)
  assert.ok(!sim.race)
  assert.equal(sim.cars.length, 1)
  assert.equal(car.claims.length, claims)
  for (let i = 0; i < 400; i++) sim.step(0.05, 0)
  for (const cell of sim.space.cells.values()) assert.equal(cell.size, 0)
})

test('rain prevents starts and releases the whole chase without resetting traffic', () => {
  const { sim, route } = street({ buildings: skyline })
  const car = sim.spawn({ ...route, modes: 1 })
  const weather = (weather, live) => {
    const scene = atmosphere({ ...defaultLook, weather }, { weather: live })
    sim.raceNight(3, scene.clothing.rain)
  }
  for (const wet of ['lightRain', 'rain', 'heavyRain', 'storm']) {
    weather(wet, 'clear')
    assert.ok(!sim.race)
    weather('auto', wet)
    assert.ok(!sim.race)
  }
  for (const dry of ['clear', 'partlyCloudy', 'cloudy', 'fog']) {
    weather(dry, 'storm')
    const { officer } = sim.race
    const before = officer.version
    assert.ok(officer.claims.length)
    weather('auto', 'rain')
    assert.equal(sim.race, null)
    assert.equal(officer.claims.length, 0)
    assert.ok(officer.version > before)
    assert.equal(sim.cars.length, 1)
    assert.equal(sim.cars[0], car)
    assert.ok(car.claims.length)
  }
  weather('auto', 'cloudy')
  assert.ok(sim.race)
})
