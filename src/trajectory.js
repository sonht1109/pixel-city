import { levelHeight } from './map.js'
import { turn } from './network.js'
import { BIKE, BUS, CAR, kinds } from './vehicles.js'

// Lanes are indexed left to right in the direction of travel.
export function lanePlan(path, variant, side, kind = CAR, oneWayLane) {
  const bike = kind === BIKE
  const result = []
  let toward = 'through'
  let turnDistance = Infinity
  for (let i = path.length - 1; i >= 0; i--) {
    const e = path[i],
      next = path[i + 1]
    if (e.junction && next && (turn(e, next) !== 'through' || next.count !== e.count)) {
      toward = turn(e, next)
      turnDistance = toward === 'through' ? Infinity : 0
    }
    // A later turn can be several blocks away on a one-way avenue.
    // Line up on the approach, then allow one more lane per 18 m upstream.
    const approach = Number.isFinite(turnDistance)
    const direction = approach && turnDistance >= 24 ? 'through' : toward
    const allowed = []
    for (let j = 0; j < e.count; j++) {
      const arrow = e.arrows?.[j]
      if (!arrow || arrow === 'none' || arrow.includes(direction)) allowed.push(j)
    }
    // Lane numbers run left to right in both countries. Keep through
    // traffic in its band, except where arrows require a different lane.
    const count = e.count
    const outer = bike || kind === BUS
    const right = outer ? side > 0 : side < 0
    const span = bike ? 3 : kind === BUS ? 1 : 2
    const preferred = allowed.filter((j) => (right ? count - 1 - j : j) < span)
    const choices = preferred.length ? preferred : allowed
    const centerLane = bike && e.one && count > 1 && oneWayLane != null
    const choice = centerLane ? oneWayLane : bike ? Math.floor(variant / 2) : variant
    let lane = direction === 'left' ? 0 : direction === 'right' ? count - 1 : choice % count
    if (direction === 'through') {
      if (kind === BUS) lane = side > 0 ? (allowed.at(-1) ?? count - 1) : (allowed[0] ?? 0)
      else if (choices.length) lane = choices[choice % choices.length]
    } else if (allowed.length && !allowed.includes(lane)) {
      lane = direction === 'right' ? allowed.at(-1) : allowed[0]
    }
    if (approach && direction === 'through' && !e.arrows) {
      const reach = 1 + Math.floor((turnDistance - 24) / 18)
      lane = toward === 'right' ? Math.max(count - 1 - reach, lane) : Math.min(reach, lane)
    }
    const through = bike && direction === 'through'
    const divider = Math.max((choices[0] ?? 0) + 1, lane)
    const filter =
      through &&
      !centerLane &&
      variant % 2 === 0 &&
      e.laneWidth >= 3.55 &&
      choices.includes(divider - 1) &&
      choices.includes(divider)
    const center = filter ? divider : lane + 0.5
    let offset = (center - e.count / 2) * e.laneWidth
    if (
      through &&
      e.count === 1 &&
      e.laneWidth >= 3.2 &&
      e.yA === e.yB &&
      (!next || e.yB === next.yA)
    )
      offset += variant % 2 ? 0.65 : -0.65
    if (!e.one) offset += (side * (e.width - e.count * e.laneWidth)) / 2
    result[i] = { lane, offset, filter, through: direction === 'through' }
    turnDistance += e.length
  }
  return result
}

function angleDelta(a, b) {
  const diff = b - a
  return Math.atan2(Math.sin(diff), Math.cos(diff))
}

// Join two parallel tracks with a smooth lateral movement. The first pose
// is already reserved, and the last pose matches the destination exactly.
export function laneChange(track, destination, start, end) {
  const points = destination.points.slice()
  const from = track.points
  const length = from[end].d - from[start].d
  for (let i = 0; i < start; i++) points[i] = from[i]
  for (let i = start; i < end; i++) {
    const a = from[i],
      b = points[i]
    const t = (a.d - from[start].d) / length
    const blend = t * t * (3 - 2 * t)
    const rate = (6 * t * (1 - t)) / length
    const dx = b.x - a.x,
      dz = b.z - a.z
    points[i] = {
      ...a,
      rect: undefined,
      x: a.x + dx * blend,
      z: a.z + dz * blend,
      angle: Math.atan2(Math.sin(a.angle) + dz * rate, Math.cos(a.angle) + dx * rate),
      limit: Math.min(a.limit, b.limit, 9),
    }
  }
  for (let i = start; i < end; i++)
    points[i].delta = angleDelta(points[i].angle, points[i + 1].angle)
  return { ...destination, points, destination }
}

export function makeTrack(
  path,
  variant,
  side,
  kind = CAR,
  lanes = lanePlan(path, variant, side, kind),
  quiet,
  smoothing = 4,
) {
  const bike = kind === BIKE
  const { stop: reach } = kinds[kind]
  const starts = [0],
    zones = []
  const merges = []
  let previousSignal
  for (let i = 0; i < path.length; i++) {
    const e = path[i],
      d = starts[i] + e.length
    starts.push(d)
    if (i === path.length - 1) continue
    const next = path[i + 1]
    const turnCos = e.dx * next.dx + e.dz * next.dz
    const change = lanes[i + 1].offset - lanes[i].offset
    const shift = Math.abs(change) > 0.25
    // Return to the curb after a turn-only lane ends. Bake the whole
    // maneuver into the bus track so normal swept reservations protect it.
    if (
      kind === BUS &&
      shift &&
      turnCos > 0.985 &&
      e.count === next.count &&
      change * side > 0 &&
      lanes[i + 1].through &&
      next.length >= 24
    ) {
      const length = Math.min(next.length - 6, 18 * Math.abs(lanes[i + 1].lane - lanes[i].lane))
      if (length) merges[i + 1] = { change, length }
    }
    // Keep filtering bikes clear of tight turns and lane transitions. A
    // gentle curve along the same divider only needs normal swept claims.
    const bend = turnCos < 0.985 || shift // About 10 degrees.
    const filtering = bike && (lanes[i].filter || lanes[i + 1].filter)
    const bypass =
      !bend && e.major && next.major && !e.rail && e.way === next.way && quiet?.has(e.b)
    if ((!e.junction || bypass) && !(filtering && bend)) continue
    const simple = e.b.neighbors.size <= 2
    const radius = filtering && bend ? 14 : simple && !bend && !e.rail ? 3 : e.b.radius + 2
    // Multiple heads at one junction represent entry and exit stop lines.
    const zone = {
      before: Math.max(0, d - radius - reach),
      after: d + radius + reach + 0.15,
      signal: e.signal && e.signal !== previousSignal ? e : null,
      stop: e.b.tag === 'stop',
      rails: e.rail ? [e.rail] : [],
      priority: e.b.tag === 'give_way' ? 0 : e.priority,
    }
    if (e.signal) previousSignal = e.signal
    // A wide turn can start before a nearby stop line. Merge back to the
    // earliest safe waiting point, keeping the first signal and priority.
    while (zones.length && zone.before - zones.at(-1).after < 3) {
      const last = zones.pop()
      zone.before = Math.min(zone.before, last.before)
      zone.after = Math.max(zone.after, last.after)
      zone.signal = last.signal ?? zone.signal
      zone.priority = last.priority
      zone.stop ||= last.stop
      zone.rails.push(...last.rails)
    }
    zones.push(zone)
  }
  const total = starts.at(-1)
  // Smooth the offset polyline before sampling headings. This keeps a turn
  // continuous even when the two incident ways have different lane counts.
  function raw(d, i) {
    while (i > 0 && d < starts[i]) i--
    while (i + 1 < path.length && d > starts[i + 1]) i++
    const e = path[i],
      s = d - starts[i]
    let offset = lanes[i].offset
    const merge = merges[i]
    if (merge && s < merge.length) {
      const t = s / merge.length
      offset -= merge.change * (1 - t * t * (3 - 2 * t))
    }
    return { x: e.a.x + e.dx * s - e.dz * offset, z: e.a.z + e.dz * s + e.dx * offset }
  }
  const points = []
  let i = 0
  function add(d, gate) {
    while (i + 1 < path.length && d >= starts[i + 1]) i++
    const edge = path[i]
    let x = 0,
      z = 0
    for (let k = -smoothing; k <= smoothing; k++) {
      const p = raw(d + k * 1.5, i)
      x += p.x * (smoothing + 1 - Math.abs(k))
      z += p.z * (smoothing + 1 - Math.abs(k))
    }
    const s = d - starts[i]
    const yA = edge.yA ?? edge.level * levelHeight
    const yB = edge.yB ?? edge.level * levelHeight
    const y =
      edge.length > 0 ? yA + ((yB - yA) * Math.min(Math.max(s, 0), edge.length)) / edge.length : yA
    const weight = (smoothing + 1) ** 2
    points.push({
      x: x / weight,
      z: z / weight,
      y,
      d,
      gate,
      limit: Math.min(edge.limit, lanes[i].filter ? 7 : Infinity),
    })
  }
  let d = 0
  const step = bike ? 1.5 : 2
  add(0, null)
  for (const zone of [...zones, { before: total, after: total }]) {
    const stop = Math.min(total, zone.before)
    while (d + step + 0.4 < stop) add((d += step), null)
    if (stop > d + 0.001) add((d = stop), null)
    if (stop >= total) break
    points.at(-1).gate = zone
    while (d + step + 0.4 < Math.min(zone.after, total)) add((d += step), null)
    add((d = Math.min(total, zone.after)), null)
  }
  for (let j = 0; j < points.length; j++) {
    const a = points[j - 1] || points[j],
      b = points[j + 1] || points[j]
    points[j].angle = Math.atan2(b.z - a.z, b.x - a.x)
  }
  for (let j = 0; j < points.length - 1; j++) {
    const p = points[j],
      next = points[j + 1]
    p.delta = angleDelta(p.angle, next.angle)
    if (Math.abs(p.delta) > 0.12) p.limit = Math.min(p.limit, 4.5)
    p.end = j + 1
    if (p.gate) while (p.end < points.length - 1 && points[p.end].d < p.gate.after) p.end++
  }
  const lights = zones.filter((zone) => zone.signal)
  const turns = turnsOf(path, starts, points)
  merges.forEach(({ change, length }, i) => {
    turns.push({ from: starts[i] - 10, to: starts[i] + length, side: Math.sign(change) })
  })
  return { points, starts, lanes, total, lights, turns }
}

// Where to use the turn signal. Compare headings on both sides of a junction, because
// one turn can go over several short edges. A side of 1 is right, and -1 is left.
function turnsOf(path, starts, points) {
  const list = []
  const headingAt = (d) => (points.find((p) => p.d >= d) ?? points.at(-1)).angle
  for (let i = 0; i < path.length - 1; i++) {
    const { junction, b } = path[i]
    if (!junction || !(b.neighbors?.size > 2)) continue
    const at = starts[i + 1]
    const delta = angleDelta(headingAt(at - 12), headingAt(at + 12))
    if (Math.abs(delta) > 0.6) list.push({ from: at - 30, to: at + 8, side: Math.sign(delta) })
  }
  return list
}

export function interpolate(points, i, d) {
  const a = points[i],
    b = points[i + 1]
  if (!b) return a
  const t = (d - a.d) / (b.d - a.d)
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    angle: a.angle + a.delta * t,
    y: a.y + (b.y - a.y) * t,
  }
}
