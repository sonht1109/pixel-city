import { levelHeight } from './map.js'
import { turn } from './network.js'
import { BIKE, CAR, kinds } from './vehicles.js'

// Lanes are indexed left to right in the direction of travel.
export function lanePlan(path, variant, side, kind = CAR) {
  const bike = kind === BIKE
  const result = []
  let direction = 'through'
  for (let i = path.length - 1; i >= 0; i--) {
    const e = path[i],
      next = path[i + 1]
    if (e.junction && next && (turn(e, next) !== 'through' || next.count !== e.count))
      direction = turn(e, next)
    const allowed = []
    for (let j = 0; j < e.count; j++) {
      const arrow = e.arrows?.[j]
      if (!arrow || arrow === 'none' || arrow.includes(direction)) allowed.push(j)
    }
    let lane = direction === 'left' ? 0 : direction === 'right' ? e.count - 1 : variant % e.count
    if (allowed.length && !allowed.includes(lane)) lane = allowed[variant % allowed.length]
    // A bike may filter between queues only where both sides have room.
    const filter = bike && e.count >= 2 && e.laneWidth >= 3.55 && direction === 'through'
    const center = filter ? Math.max(1, Math.min(e.count - 1, lane)) : lane + 0.5
    let offset = (center - e.count / 2) * e.laneWidth
    if (!e.one) offset += (side * (e.width - e.count * e.laneWidth)) / 2
    result[i] = { lane, offset, filter }
  }
  return result
}

function angleDelta(a, b) {
  const diff = b - a
  return Math.atan2(Math.sin(diff), Math.cos(diff))
}

export function makeTrack(path, variant, side, kind = CAR) {
  const bike = kind === BIKE
  const { stop: reach } = kinds[kind]
  const lanes = lanePlan(path, variant, side, kind)
  const starts = [0],
    zones = []
  let previousSignal
  for (let i = 0; i < path.length; i++) {
    const e = path[i],
      d = starts[i] + e.length
    starts.push(d)
    if (i === path.length - 1) continue
    // Offset lanes narrow in curves. Keep the bike and its neighbors out of
    // the bend until the whole turning movement fits, including the exit.
    const next = path[i + 1]
    const bend =
      e.dx * next.dx + e.dz * next.dz < 0.998 ||
      Math.abs(lanes[i + 1].offset - lanes[i].offset) > 0.25
    if (!e.junction && !(bike && bend && (lanes[i].filter || lanes[i + 1].filter))) continue
    const simple = e.b.neighbors.size <= 2
    const radius =
      lanes[i].filter || lanes[i + 1].filter ? 14 : simple && !bend && !e.rail ? 3 : e.b.radius + 2
    const before = d - radius - reach
    const after = d + radius + reach + 0.15
    const last = zones.at(-1)
    // Multiple heads at a single junction represent entry and exit stop lines.
    const signal = e.signal && e.signal !== previousSignal ? e : null
    if (e.signal) previousSignal = e.signal
    if (last && before - last.after < 3) {
      last.after = Math.max(last.after, after)
      last.signal ??= signal
      last.stop ||= e.b.tag === 'stop'
      if (e.rail) last.rails.push(e.rail)
    } else
      zones.push({
        before: Math.max(0, before),
        after,
        signal,
        stop: e.b.tag === 'stop',
        rails: e.rail ? [e.rail] : [],
        priority: e.b.tag === 'give_way' ? 0 : e.priority,
      })
  }
  const total = starts.at(-1)
  // Smooth the offset polyline before sampling headings. This keeps a turn
  // continuous even when the two incident ways have different lane counts.
  function raw(d, i) {
    while (i > 0 && d < starts[i]) i--
    while (i + 1 < path.length && d > starts[i + 1]) i++
    const e = path[i],
      s = d - starts[i],
      offset = lanes[i].offset
    return { x: e.a.x + e.dx * s - e.dz * offset, z: e.a.z + e.dz * s + e.dx * offset }
  }
  const points = []
  let i = 0
  function add(d, gate) {
    while (i + 1 < path.length && d >= starts[i + 1]) i++
    const edge = path[i]
    let x = 0,
      z = 0
    for (let k = -4; k <= 4; k++) {
      const p = raw(d + k * 1.5, i)
      x += p.x * (5 - Math.abs(k))
      z += p.z * (5 - Math.abs(k))
    }
    const s = d - starts[i]
    const yA = edge.yA ?? edge.level * levelHeight
    const yB = edge.yB ?? edge.level * levelHeight
    const y =
      edge.length > 0 ? yA + ((yB - yA) * Math.min(Math.max(s, 0), edge.length)) / edge.length : yA
    points.push({
      x: x / 25,
      z: z / 25,
      y,
      d,
      gate,
      limit: Math.min(edge.limit, lanes[i].filter ? 7 : Infinity),
    })
  }
  let d = 0
  add(0, null)
  for (const zone of [...zones, { before: total, after: total }]) {
    const stop = Math.min(total, zone.before)
    while (d + 2.4 < stop) add((d += 2), null)
    if (stop > d + 0.001) add((d = stop), null)
    if (stop >= total) break
    points.at(-1).gate = zone
    while (d + 2.4 < Math.min(zone.after, total)) add((d += 2), null)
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
  return { points, starts, lanes, total, lights, turns: turnsOf(path, starts, points) }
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
