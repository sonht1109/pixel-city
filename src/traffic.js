import { rng } from './map.js'
import { tallBuildingHeight } from './places.js'
import { routes, green, phaseTime } from './network.js'
import { closed } from './metro.js'
import { makeTrack, interpolate, laneChange, lanePlan } from './trajectory.js'
import { Occupancy, swept } from './occupancy.js'
import { moveRider, startRace } from './race.js'
import { exchange, hail, taxiTrip } from './taxis.js'
import { board, busNetwork, queuePassenger, requestBus } from './buses.js'
import { collect, collectionRun } from './collection.js'
import { mixFor, pickBrand, skinTone, skinWeightsFor, weighted } from './regions.js'
import { BIKE, BUS, CAR, CYCLO, TUKTUK, kinds, roomyModels, slowModels } from './vehicles.js'
export { graph, green, routes } from './network.js'

const speedLimit = (limit, fast) => (fast && limit > 5 ? limit * 1.65 : limit)
const busShare = 0.16
const fleets = { taxi: 'taxis', delivery: 'couriers', biketaxi: 'bikeTaxis' }

// Cyclos and tuk-tuks keep to the lanes of cars and are narrower, so the space for
// cars covers them.
export function routeKinds({ path, modes }) {
  const list = []
  if (modes & 1) list.push(CAR)
  if (modes & 2) list.push(BIKE)
  if (modes & 1 && path.every((e) => e.major)) list.push(BUS)
  return list
}

// New trips per second.
const arrivalRate = (demand) => 0.05 + Math.pow(demand / 100, 1.9) * 4.87

// No vehicle can stop between a gate and the far side of its junction.
function insideJunction(points, i) {
  if (points[i].gate) return true
  for (let k = i - 1; k >= 0; k--) if (points[k].gate) return points[k].end > i
  return false
}

// Seconds of standing still before a honk, seconds between two honks of one
// vehicle, and honks per second of an impatient driver.
const patience = 10
const honkGap = 40
const honkRate = 0.005

// At least three stopped vehicles stand between this one and the start of the queue.
function deepInQueue(v) {
  let ahead = v.blocker
  for (let i = 0; i < 3; i++, ahead = ahead.blocker)
    if (!(ahead?.wait > 1) || ahead.walker) return false
  return true
}

const nearLight = ({ track, d }) =>
  track.lights.some(({ before, after }) => before - d < 25 && d - after < 10)

// Don't commit from braking distance if the green will expire on approach.
// Include bends and leave a simulation step of margin at the line.
function enoughGreen(v, gate, time) {
  const distance = gate.before - v.d
  if (distance <= 0) return true
  let speed = Math.min(v.speed, v.max, v.cruise)
  for (let i = v.point; i <= v.until; i++) speed = Math.min(speed, v.track.points[i].limit)
  const remaining = phaseTime - ((time + gate.signal.signal.offset) % phaseTime)
  return distance < speed * (remaining - 0.25)
}

// An unused side road cannot send traffic across the queue. Count both
// directions together, including one-way branches that only enter the road.
function quietJunctions(edges, paths) {
  const used = new Set(paths.flatMap((route) => route.path))
  const arms = new Map()
  for (const edge of edges) {
    const { a, b } = edge
    for (const node of [a, b]) {
      if (node.neighbors.size !== 3 || node.tag) continue
      if (!arms.has(node)) arms.set(node, new Set())
      if (edge.major || used.has(edge)) arms.get(node).add(node === a ? b : a)
    }
  }
  return new Set([...arms].filter(([, active]) => active.size === 2).map(([node]) => node))
}

export class Traffic {
  constructor(
    edges,
    x = 0,
    z = 0,
    left = false,
    seed = 721,
    regionCodes,
    { buildings = [], bins = [], busStops = [], hour = 12 } = {},
  ) {
    this.x = x
    this.z = z
    this.bins = bins
    // Count whole buildings once per map, independently of pedestrian access.
    this.bigCity = buildings.filter(({ h }) => h >= tallBuildingHeight).length >= 3
    this.random = rng(seed)
    // Looks have their own sequence, so new styles do not change the flow of trips.
    this.looks = rng(seed ^ 0x5bd1e995)
    this.events = rng(seed ^ 0x86f3204b)
    this.moods = rng(seed ^ 0x2f6b1a7d)
    this.mix = mixFor(regionCodes)
    this.skinWeights = skinWeightsFor(regionCodes)
    this.side = left ? -1 : 1
    this.paths = routes(edges, x, z, this.random)
    this.quiet = quietJunctions(edges, this.paths)
    this.time = 0
    this.tracks = new WeakMap()
    this.bikeTracks = new WeakMap()
    this.byEntry = new WeakMap()
    this.busStops = busNetwork(this, busStops, edges)
    this.busRandom = rng(seed ^ 0x73b59a)
    this.reset()
    this.busHours(hour)
    this.baseCapacity = Math.min(
      350,
      Math.max(60, new Set(this.paths.map((r) => r.path[0])).size * 20),
    )
    this.density = 1
  }

  get capacity() {
    return this.baseCapacity * this.density
  }

  // Empty the streets, but keep the routes and the signal clock.
  reset() {
    this.ride = null
    for (const stop of this.busStops) stop.waiting = stop.active = null
    this.collection = null
    this.race = null
    this.nextRace = 0
    this.nextFare = [0, 0]
    this.nextCall = this.time + 60 + this.events() * 120
    for (const bin of this.bins) bin.empty = false
    this.cars = []
    this.space = new Occupancy()
    this.arrivals = this.finished = this.queued = 0
  }

  busHours(hour) {
    const open = hour >= 5 && hour < 22
    if (open === this.busOpen) return
    this.busOpen = open
    if (open) return
    this.ride = null
    for (const stop of this.busStops) stop.waiting = stop.active = null
    for (const bus of this.cars) {
      if (bus.kind !== BUS) continue
      const group = bus.stops?.[0]?.group
      if (group) {
        this.space.release(group, Infinity)
        group.version++
      }
      this.space.unregister(bus)
      this.space.release(bus, Infinity)
      bus.version++
    }
    this.cars = this.cars.filter((v) => v.kind !== BUS)
  }

  track(route, kind, alternate = false, oneWayLane) {
    let list = this.tracks.get(route)
    if (!list) this.tracks.set(route, (list = []))
    const key = oneWayLane == null ? kind * 2 + Number(alternate) : 'lane' + oneWayLane
    if (list[key]) return list[key]
    // Route sampling can find the same trip many times. Share the sampled
    // geometry and its spatial index when both the edges and lanes match.
    const { path } = route
    const variant = (route.variant || 0) ^ Number(alternate)
    const lanes = lanePlan(path, variant, this.side, kind, oneWayLane)
    let choices = this.byEntry.get(path[0])
    if (!choices) this.byEntry.set(path[0], (choices = []))
    const match = choices.find(
      (t) =>
        t.kind === kind &&
        t.path.length === path.length &&
        path.every(
          (e, i) =>
            e === t.path[i] &&
            lanes[i].offset === t.track.lanes[i].offset &&
            lanes[i].lane === t.track.lanes[i].lane &&
            lanes[i].filter === t.track.lanes[i].filter,
        ),
    )
    const track = match?.track ?? makeTrack(path, variant, this.side, kind, lanes, this.quiet)
    if (!match) choices.push({ kind, path, track })
    list[key] = track
    return track
  }

  // The usual pair of bike tracks can be a divider and just one of the
  // lanes beside it. Include the other lane centers on one-way streets.
  tracksFor(route, kind) {
    if (kind === BIKE && this.bikeTracks.has(route)) return this.bikeTracks.get(route)
    const tracks = [this.track(route, kind), this.track(route, kind, true)]
    if (kind === BIKE) {
      const count = route.path.reduce((n, e) => (e.one ? Math.max(n, e.count) : n), 1)
      if (count > 1) {
        for (let lane = 0; lane < count; lane++) {
          const track = this.track(route, kind, false, lane)
          if (!tracks.includes(track)) tracks.push(track)
        }
      }
      this.bikeTracks.set(route, tracks)
    }
    return tracks
  }

  // Prefer a clear entry over joining the back of a queue. Never count
  // space on the other side of a junction as part of the gap.
  gap(track, kind, from, owner) {
    const { points } = track
    const start = points[from].d
    for (let i = from; i + 1 < points.length; i++) {
      const p = points[i]
      if (p.gate || p.d - start >= 32) return p.d - start
      const rect = (p.rect ??= swept(p, points[i + 1], kind))
      if (this.space.holder(rect, owner)) return p.d - start
    }
    return track.total - start
  }

  // A trip can also start part of the way along its route, between two junctions.
  spawn(route, progress = 0, dispatch = false) {
    const { path, modes } = route
    let kind = modes === 2 || (modes === 3 && this.random() < this.mix.bikes) ? BIKE : CAR
    route.kinds ??= routeKinds(route)
    if (
      this.busOpen &&
      route.kinds.includes(BUS) &&
      (dispatch || (kind === CAR && this.random() < busShare))
    )
      kind = BUS
    const { looks, mix } = this
    // Keep cyclos off routes that use only major roads, where they would hold up traffic.
    if (kind === BIKE && modes === 3 && looks() < mix.cyclos && !path.every((e) => e.major))
      kind = CYCLO
    if (kind === CAR && looks() < mix.tuktuks) kind = TUKTUK
    const { half, speed, spread } = kinds[kind]
    let model =
      kind === CAR
        ? weighted(mix.cars, looks())
        : kind === BIKE
          ? weighted(mix.frames, looks())
          : null
    // Dispatch the next available car. A full entry leaves the call pending.
    const emergency = !progress && kind === CAR && this.time >= this.nextCall
    if (emergency) model = this.events() < 0.5 ? 'ambulance' : 'police'
    const fleet = kind === BUS ? 'buses' : fleets[model]
    const tracks = this.tracksFor(route, kind)
    let [track, other] = tracks
    if ((!progress && track !== other) || tracks.length > 2) {
      let best = -1
      for (const option of tracks) {
        const from = progress ? option.points.findIndex((p) => p.d >= progress * option.total) : 0
        if (from < 0 || (progress && insideJunction(option.points, from))) continue
        const room = this.gap(option, kind, from)
        if (room > best) {
          best = room
          track = option
        }
      }
      other = track === tracks[0] ? tracks[1] : tracks[0]
    }
    const cruise = speed + this.random() * spread
    const v = this.enter(
      {
        path,
        track,
        other,
        bikeTracks: kind === BIKE ? tracks : null,
        emergency,
        cruise,
        max: slowModels[model] ?? (kind === CAR || kind === BIKE ? cruise * 1.25 : cruise),
        kind,
        half,
        color: Math.floor(this.random() * 8),
        model,
        mix,
        brand: fleet && pickBrand(mix.brands[fleet], looks()),
        style: Math.floor(looks() * 2 ** 32),
        skin: skinTone(this.skinWeights, looks()),
        pillion: roomyModels.includes(model) && looks() < mix.pillions,
      },
      progress,
    )
    if (!v) return
    if (kind === BUS) {
      v.stops = (track.platforms ?? [])
        .filter((stop) => stop.point >= v.until && this.busRandom() < 0.55)
        .map((stop) => ({ ...stop }))
      v.checkLane = Infinity
    }
    if (emergency) {
      this.nextCall = this.time + 90 + this.events() * 150
      v.cruise = v.max = model === 'ambulance' ? 24 : 18
    }
    // Local taxi fleets can be sparse. Assign the next suitable trip to
    // each fleet when there has been no new booking for a minute.
    const taxi = kind === CAR ? 'taxi' : kind === BIKE ? 'biketaxi' : null
    if (
      this.taxiStops &&
      taxi &&
      mix.brands[fleets[taxi]] &&
      !emergency &&
      (model === taxi || (!fleet && this.time >= this.nextFare[kind]))
    ) {
      v.stops = taxiTrip(this.taxiStops(track, path), track.points[v.until].d, this.events)
      if (v.stops) {
        this.nextFare[kind] = this.time + 60
        v.checkLane = Infinity
        v.model = taxi
        v.brand ??= pickBrand(mix.brands[fleets[taxi]], looks())
        v.pillion = false
      }
    }
    if (v.model === 'truck') v.max = 11
    return v
  }

  raceNight(hour, raining = false) {
    if (raining) {
      if (this.race) {
        const { officer } = this.race
        this.space.release(officer, Infinity)
        officer.version++ // Wake drivers waiting for the pack to pass.
        this.cars = this.cars.filter((v) => !v.inRace)
        this.race = null
        this.nextRace = 0
      }
      return
    }
    if (!this.bigCity || !(hour >= 2 && hour < 6) || this.race || this.time < this.nextRace) return
    this.race = startRace(this)
    this.nextRace = this.time + (this.race ? 180 + this.events() * 180 : 60)
  }

  // The hour picker starts an already populated street. Put the truck
  // on the approach to its first stop there. Live runs enter off screen.
  midnight(preview = false) {
    if (this.collection || !this.bins.length) return
    for (const bin of this.bins) bin.empty = false
    const run = collectionRun(this)
    if (!run) return
    this.collection = {
      ...run,
      kind: CAR,
      model: 'garbage',
      half: kinds[CAR].half,
      cruise: 7,
      max: 8,
      checkLane: Infinity,
      skin: skinTone(this.skinWeights, this.looks()),
      style: 0,
    }
    if (preview) {
      for (const distance of [12, 8, 4]) {
        const progress = Math.max(0, run.stops[0].d - distance) / run.track.total
        this.collection.truck = this.enter(this.collection, progress)
        if (this.collection.truck) break
      }
    }
  }

  enter(vehicle, progress = 0) {
    const { track } = vehicle
    const v = {
      ...vehicle,
      index: 0,
      s: 0,
      d: 0,
      point: 0,
      speed: Math.min(6, vehicle.path[0].limit),
      claims: [],
      wait: 0,
      version: 0,
    }
    if (progress) {
      const { points, starts } = track
      const from = points.findIndex((p) => p.d >= progress * track.total)
      if (from < 1 || from >= points.length - 1 || insideJunction(points, from)) return
      v.point = from
      v.d = points[from].d
      while (v.d >= starts[v.index + 1]) v.index++
      v.s = v.d - starts[v.index]
    }
    const entry = track.points[v.point]
    if (entry.gate && !this.clear(entry.gate, v)) return
    v.until = entry.end
    if (this.space.reserve(v, v.point, v.until)) return
    this.cars.push(v)
    return v
  }

  // Check the signal, and leave time to clear the tracks before the next train.
  clear({ signal, rails, before, after }, v) {
    if (signal && !v.emergency && !green(signal, this.time)) return false
    return !rails.some((rail) => closed(rail, this.time, 3 + (after - before) / 3.5))
  }

  // Opposite approaches share a red phase. A queue elsewhere, or a
  // vehicle still rolling toward the stop line, cannot release pedestrians.
  stoppedAt(edge) {
    return this.cars.some((v) => {
      if (!v.wait) return false
      const p = v.track.points[v.until]
      const light = p.gate?.signal
      return light?.signal === edge.signal && light.phase === edge.phase && v.d === p.d
    })
  }

  extend(v) {
    const points = v.track.points
    const p = points[v.until]
    if (v.blocker && v.versionSeen === v.blocker.version) return false
    v.blocker = null
    if (p.gate) {
      if (!this.clear(p.gate, v)) return false
      if (p.gate.signal && !v.emergency && !enoughGreen(v, p.gate, this.time)) return false
      if (p.gate.stop && v.wait < 0.75) return false
    }
    const blocker = this.space.reserve(v, v.until, p.end)
    if (blocker) {
      v.blocker = blocker
      v.versionSeen = blocker.version
      return false
    }
    v.version++
    v.until = p.end
    if (p.gate?.signal && green(p.gate.signal, this.time)) v.greenUntil = points[p.end].d
    return true
  }

  // Look for a queue early enough to merge before reaching its tail.
  // Only change between adjacent through lanes on a straight stretch.
  changeLane(v, light) {
    const { track, index, until } = v
    const lane = track.lanes[index]
    if (!lane.through || (!v.bikeTracks && v.other === track)) return
    const { points, starts } = track
    const start = points[until].d
    const bike = v.kind === BIKE
    const approach = light && !light.rails.length && !light.stop && start < light.before
    const margin = approach ? 0 : 8
    if (start < starts[index] + margin || start >= starts[index + 1] - margin) return
    if (insideJunction(points, until)) return
    const room = this.gap(track, v.kind, until, v)
    if ((!room && !approach) || room >= 25 || (approach && start + room >= light.before)) return
    const options = []
    for (const option of v.bikeTracks ?? [v.other]) {
      const shift = option.lanes[index].offset - lane.offset
      if (!shift || Math.abs(shift) > v.path[index].laneWidth + 0.001) continue
      // At low speed a rider can pull into a gap over a shorter distance.
      // Finish the entire maneuver before either track's stop line.
      const short = approach && v.speed < 8
      let steps = bike ? 6 : 8
      if (short) steps = bike ? (Math.abs(shift) <= 2 ? 3 : 4) : 6
      const end = until + steps
      if (!points[end] || points[end].d > starts[index + 1] - margin) continue
      if (approach) {
        const targetLight = option.lights.find((l) => l.signal === light.signal)
        if (!targetLight || points[end].d > Math.min(light.before, targetLight.before)) continue
      }
      if (option.points[until]?.d !== start || option.points[end]?.d !== points[end].d) continue
      if (insideJunction(option.points, until)) continue
      let clear = true
      for (let i = until + 1; i <= end; i++)
        if (
          ((i < end || !approach) && (points[i].gate || option.points[i].gate)) ||
          points[i].d !== option.points[i].d
        )
          clear = false
      if (!clear) continue
      const gap = this.gap(option, v.kind, until, v)
      const needed = approach
        ? Math.max(points[end].d - start, room + 2 * v.half)
        : Math.max(bike ? 13 : 20, room + 6)
      if (gap >= needed) options.push({ option, end, shift, gap })
    }
    options.sort((a, b) => b.gap - a.gap || Math.abs(a.shift) - Math.abs(b.shift))
    for (const { option, end, shift } of options) {
      const next = laneChange(track, option, until, end)
      if (this.space.reserve(v, until, end, next)) continue
      v.other = track.destination ?? track
      v.until = end
      v.blocker = null
      v.version++
      v.checkLane = this.time + 5
      v.merge = { from: v.d, to: points[end].d, side: Math.sign(shift) }
      return
    }
  }

  advance(v, dt) {
    const { points, starts } = v.track
    const stop = v.stops?.[0]
    if (stop?.pickup && !stop.person && stop.d - v.d <= 36) hail(v, stop, dt)
    if (stop?.platform && stop.d - v.d < 55) {
      queuePassenger(this, stop.platform)
      if (v.d === stop.d) {
        board(this.space, v, stop, dt)
        if (stop.in?.hidden && this.ride?.passenger === stop.in) this.ride.bus = v
        return
      }
    }
    if (stop && v.d === stop.d) {
      const serve = stop.bin ? collect : exchange
      return serve(this.space, v, stop, dt)
    }
    const last = points.length - 1
    const initialGate = points[v.until].gate
    // Reserve the swept body through to a safe stopping place. At a gate this
    // includes the entire junction, its exit and any closely spaced crossings.
    const lookahead = Math.max(2, (v.speed * v.speed) / 9 + 2)
    while (v.until < (stop?.point ?? last) && points[v.until].d - v.d < lookahead) {
      // Reserve a clear green at braking distance. Railway barriers still
      // need a short approach window because they can close.
      const gate = points[v.until].gate
      if (gate && gate !== initialGate) break
      if (
        gate &&
        (gate.rails.length || (gate.signal && v.emergency)) &&
        points[v.until].d - v.d > Math.max(2, v.speed * 0.5)
      )
        break
      if (!this.extend(v)) break
    }
    const room = points[v.until].d - v.d
    // Urgent trips exceed posted speeds on open roads, still braking for
    // tight turns, barriers, other road users and the end of their claims.
    const fast = v.emergency
    let target = Math.min(
      v.max,
      v.cruise * this.pace,
      speedLimit(points[v.point].limit, fast),
      speedLimit(v.path[v.index].limit, fast),
    )
    if (v.until < last) target = Math.min(target, Math.sqrt(9 * Math.max(0, room)))
    for (let i = v.point + 1; i < v.until; i++) {
      const p = points[i]
      if (p.d - v.d > lookahead) break
      const limit = speedLimit(p.limit, fast)
      if (limit < target) target = Math.min(target, Math.sqrt(limit ** 2 + 9 * (p.d - v.d)))
    }
    const accel = kinds[v.kind].accel * (v.d < v.greenUntil ? 1.25 : 1)
    v.speed = Math.min(target, v.speed + dt * accel)
    v.d = Math.min(points[v.until].d, v.d + dt * v.speed)
    v.wait = v.speed < 0.05 ? v.wait + dt : 0
    while (v.point < last && v.d >= points[v.point + 1].d) v.point++
    while (v.index < v.path.length && v.d >= starts[v.index + 1]) v.index++
    v.s = v.d - starts[v.index]
    this.release(v)
  }

  release(v) {
    const { total } = v.track
    const count = v.claims.length
    this.space.release(v, v.d >= total ? Infinity : Math.min(v.point, v.until - 1))
    if (count !== v.claims.length) v.version++
    if (v.d >= total) {
      this.finished++
      if (v === this.collection?.truck) this.collection = null
    }
  }

  // Put vehicles on the roads as after some minutes at this demand.
  fill(demand) {
    if (!this.paths.length || !(demand > 0)) return
    const trip = 160
    const count = Math.min(arrivalRate(demand) * this.density * trip, this.capacity * 0.55)
    for (let tries = 0; tries < count * 5 && this.cars.length < count; tries++)
      this.spawn(this.paths[Math.floor(this.random() * this.paths.length)], this.random())
  }

  // The side of the turn signal: 1 is right, -1 is left and 0 is off.
  signalSide({ track, d, merge }) {
    if (merge && d >= merge.from && d < merge.to) return merge.side
    return track.turns.find(({ from, to }) => d > from && d < to)?.side ?? 0
  }

  // Drivers lose patience in the middle or at the end of a jam. The front of a
  // queue and everybody close to a traffic light wait quietly.
  vent(v, dt) {
    if (v.racer) {
      if (this.time >= v.nextHonk) {
        v.honk = this.time
        v.nextHonk = this.time + 2 + this.events() * 3
      }
      return
    }
    if (v.wait < patience || v.kind === CYCLO || this.time - v.honk < honkGap) return
    if (this.moods() >= dt * honkRate) return
    if (deepInQueue(v) && !nearLight(v)) v.honk = this.time
  }

  step(dt, demand) {
    this.time += dt
    if (this.ride) requestBus(this)
    if (this.collection) this.collection.truck ??= this.enter(this.collection)
    this.pace = 1 + 0.25 * Math.max(0, 1 - demand / 85)
    // Meter inflow as queues grow. Leave storage for circulating traffic,
    // especially where several saturated blocks could form a closed loop.
    const pressure = (this.cars.length + 1.6 * this.queued) / this.capacity
    const flow = Math.min(1, Math.max(0, (1 - pressure) * 3))
    if (this.paths.length && demand > 0 && flow > 0) {
      this.arrivals += dt * flow * arrivalRate(demand) * this.density
      while (this.arrivals >= 1) {
        this.spawn(this.paths[Math.floor(this.random() * this.paths.length)])
        this.arrivals--
      }
    }
    const gates = []
    this.queued = 0
    for (const v of this.cars) {
      if (v.wait > 0.5) this.queued++
      if (v.inRace) {
        moveRider(v, dt)
        this.release(v)
        continue
      }
      // A stopped driver can use a new opening when the blocker moves.
      const opening = v.wait > 1 && v.blocker && v.blocker.version !== v.versionSeen
      if (!(v.checkLane > this.time)) {
        const light = v.track.lights.find(({ before }) => before > v.d && before - v.d < 36)
        if (v.speed > 1 || opening || light) {
          v.checkLane = this.time + 0.5
          this.changeLane(v, light)
        }
      }
      const gate = v.track.points[v.until].gate
      if (gate) {
        // Major approaches go first. Age a waiting request to avoid starvation.
        v.priority = gate.priority + v.wait + (v.emergency ? 10 : 0)
        gates.push(v)
      } else this.advance(v, dt)
    }
    gates.sort((a, b) => b.priority - a.priority)
    for (const v of gates) this.advance(v, dt)
    for (const v of this.cars) this.vent(v, dt)
    this.cars = this.cars.filter((v) => v.index < v.path.length)
    if (this.ride?.bus && !this.cars.includes(this.ride.bus)) this.ride = null
    if (this.race) {
      this.race.riders = this.race.riders.filter((v) => v.index < v.path.length)
      if (!this.race.riders.length) this.race = null
    }
  }

  position(v) {
    const track = v.track || makeTrack(v.path, 0, this.side, v.kind)
    const d = track.starts[v.index] + v.s
    let i = v.point || 0
    while (i + 1 < track.points.length && track.points[i + 1].d <= d) i++
    return interpolate(track.points, i, d)
  }
}
