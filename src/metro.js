import { boundary } from './map.js'

export const trainCars = 4
export const carLength = 14
const coupling = 0.8
const trainLength = trainCars * (carLength + coupling) - coupling
const bogie = 4.6
// Seconds between two trains in the same direction, and at a platform.
export const headway = 80
const dwell = 14
const turnaround = 20
const accel = 1.1
const topSpeed = 18
const maxTracks = 8
export const maxTrainCars = maxTracks * trainCars * 2
// The two tracks of one deck are this far from its center.
const trackOffset = 1.65
const railHeight = 0.13

// Join the segments at each node. The straightest pairs join first, so that a switch
// does not break the main track.
function joints(segments) {
  const nodes = new Map()
  for (const seg of segments)
    for (const [p, q] of [
      [seg.a, seg.b],
      [seg.b, seg.a],
    ]) {
      if (!nodes.has(p.id)) nodes.set(p.id, [])
      nodes
        .get(p.id)
        .push({ seg, dx: (q.x - p.x) / seg.length, dz: (q.z - p.z) / seg.length, next: null })
    }
  for (const arms of nodes.values()) {
    const pairs = []
    arms.forEach((a, i) => {
      for (const b of arms.slice(i + 1)) {
        const straight = -(a.dx * b.dx + a.dz * b.dz)
        const score = straight - 0.1 * (a.seg.service + b.seg.service)
        if (straight > 0.8) pairs.push({ a, b, score })
      }
    })
    pairs.sort((p, q) => q.score - p.score)
    for (const { a, b } of pairs) {
      if (a.next || b.next) continue
      a.next = b.seg
      b.next = a.seg
    }
  }
  return nodes
}

function chains(segments, open) {
  const nodes = joints(segments)
  const used = new Set()
  const list = []
  const follow = (seg, from, links) => {
    while (seg && !used.has(seg)) {
      used.add(seg)
      const forward = seg.a.id === from.id
      const to = forward ? seg.b : seg.a
      links.push({ seg, forward })
      from = to
      seg = nodes.get(to.id).find((arm) => arm.seg === seg).next
    }
    return from
  }
  // Trains can pass the end of the map or a tunnel. They turn back at the end of a
  // track. A track that ends at another track has no trains.
  const kind = (p) => (open(p) ? 'open' : nodes.get(p.id).length === 1 ? 'stop' : 'switch')
  for (const seg of segments) {
    if (seg.service || used.has(seg)) continue
    const ahead = [],
      back = []
    const end = follow(seg, seg.a, ahead)
    const before = nodes.get(seg.a.id).find((arm) => arm.seg === seg).next
    const start = follow(before, seg.a, back)
    const links = [
      ...back.reverse().map(({ seg, forward }) => ({ seg, forward: !forward })),
      ...ahead,
    ]
    list.push({ links, ends: [kind(start), kind(end)] })
  }
  return list
}

function polyline(links) {
  const points = []
  let d = 0
  links.forEach(({ seg, forward }, i) => {
    const [a, b, yA, yB] = forward ? [seg.a, seg.b, seg.yA, seg.yB] : [seg.b, seg.a, seg.yB, seg.yA]
    if (!i) points.push({ id: a.id, x: a.x, y: yA, z: a.z, d, limit: seg.limit })
    d += seg.length
    points.push({ id: b.id, x: b.x, y: yB, z: b.z, d, limit: seg.limit })
  })
  return points
}

// Move a line to its right, seen in the direction of its points.
function shift(points, offset) {
  if (!offset) return points
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)]
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1
    return {
      ...p,
      x: p.x - ((b.z - a.z) / length) * offset,
      z: p.z + ((b.x - a.x) / length) * offset,
    }
  })
}

function reversed(points) {
  const total = points.at(-1).d
  return points.map((p) => ({ ...p, d: total - p.d })).reverse()
}

function indexAt(list, key, value) {
  let low = 0,
    high = list.length - 2
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (list[mid][key] <= value) low = mid
    else high = mid - 1
  }
  return low
}

function at(points, d) {
  const i = indexAt(points, 'd', d)
  const a = points[i],
    b = points[i + 1]
  const t = (d - a.d) / (b.d - a.d)
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  }
}

// The side of the closest parallel track: 1 is right, -1 is left and 0 is no track.
function siblingSide(points, others) {
  let side = 0,
    found = 0,
    count = 0
  for (let d = 5; d < points.at(-1).d; d += 20) {
    count++
    const p = at(points, d),
      q = at(points, d - 5)
    const dx = (p.x - q.x) / 5,
      dz = (p.z - q.z) / 5
    let best = 12,
      right = 0
    for (const other of others)
      for (let i = 1; i < other.length; i++) {
        const a = other[i - 1],
          b = other[i]
        const length = b.d - a.d
        const ux = (b.x - a.x) / length,
          uz = (b.z - a.z) / length
        const along = (p.x - a.x) * ux + (p.z - a.z) * uz
        if (along < 0 || along > length || Math.abs(ux * dx + uz * dz) < 0.9) continue
        const x = a.x + ux * along - p.x,
          z = a.z + uz * along - p.z
        // Some lines have one track above the other.
        const distance = Math.hypot(x, z, a.y - p.y)
        if (distance >= best) continue
        best = distance
        right = z * dx - x * dz
      }
    if (best < 12) found++
    side += Math.sign(right)
  }
  return found > count * 0.4 ? Math.sign(side) || 1 : 0
}

// Times of the train front along the line. A train starts at rest when "from" is not 0.
function timetable(points, from, to, stops) {
  const count = Math.max(2, Math.ceil((to - from) / 2))
  const step = (to - from) / count
  const halts = new Set(stops.map((d) => Math.round((d - from) / step)))
  const speeds = Array.from({ length: count + 1 }, (_, i) => {
    if (halts.has(i)) return 0
    const { limit } = points[indexAt(points, 'd', from + i * step) + 1]
    return Math.max(5, Math.min(topSpeed, limit))
  })
  for (let i = 1; i <= count; i++)
    speeds[i] = Math.min(speeds[i], Math.sqrt(speeds[i - 1] ** 2 + 2 * accel * step))
  for (let i = count - 1; i >= 0; i--)
    speeds[i] = Math.min(speeds[i], Math.sqrt(speeds[i + 1] ** 2 + 2 * accel * step))
  let t = 0
  const samples = []
  speeds.forEach((v, i) => {
    const d = from + i * step
    if (i) t += (2 * step) / (v + speeds[i - 1])
    samples.push({ d, v, t })
    if (halts.has(i) && i && i < count) samples.push({ d, v, t: (t += dwell) })
  })
  return samples
}

function frontAt(samples, time) {
  const i = indexAt(samples, 't', time)
  const a = samples[i],
    b = samples[i + 1]
  const t = Math.min(time, b.t) - a.t
  if (a.d === b.d) return a.d
  return a.d + a.v * t + ((b.v ** 2 - a.v ** 2) / (4 * (b.d - a.d))) * t * t
}

const timeAt = (samples, d) => (samples.find((s) => s.d >= d) ?? samples.at(-1)).t
// Half the width that people must keep free.
const trainSpace = 1.7

function flat({ points }) {
  const list = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    const length = b.d - a.d
    if (Math.min(a.y, b.y) < 2.2)
      list.push({ a, b, length, c: (b.x - a.x) / length, s: (b.z - a.z) / length })
  }
  return list
}

// The time that a train needs from its front at one place to its tail at the next.
function pass({ samples, start, stay, period }, first, last) {
  const leaves = last + trainLength + 1
  return {
    from: start + timeAt(samples, first - 1),
    to: start + (leaves > samples.at(-1).d ? stay : timeAt(samples, leaves)),
    period,
  }
}

const cycle = (time, period) => ((time % period) + period) % period

/** Whether a train is on the crossing now or will get there in "lead" seconds. */
export function closed({ passes }, time, lead) {
  return passes.some(
    ({ from, to, period }) => cycle(time - from + lead, period) <= to - from + lead,
  )
}

/** The barrier position from 0, closed, to 1, open. It moves for about two seconds. */
export function barrierLift(rail, time) {
  let open = 0
  for (let i = 0; i < 10; i++) open += !closed(rail, time - i * 0.2, 4)
  return open / 10
}

/** Trains on the mapped railways. All positions depend only on the clock. */
export class Metro {
  constructor({ roads = [], stations = [], cx = 0, cz = 0, left = false }) {
    this.lines = []
    this.crossings = new Map()
    const side = left ? -1 : 1
    const open = (p) => p.portal || Math.max(Math.abs(p.x - cx), Math.abs(p.z - cz)) > boundary
    const busy = new Set()
    const tracks = chains(
      roads.filter((r) => r.trains),
      open,
    )
      .map(({ links, ends }) => ({ links, ends, points: polyline(links) }))
      .filter(({ ends, points }) => !ends.includes('switch') && points.at(-1).d > trainLength * 2)
      .sort((a, b) => b.points.at(-1).d - a.points.at(-1).d)
      .filter(({ points }) => {
        // Two trains must not meet where one track crosses the other.
        if (points.some((p) => busy.has(p.id))) return false
        for (const p of points) busy.add(p.id)
        return true
      })
      .slice(0, maxTracks)
    for (const track of tracks) {
      const { links, ends, points } = track
      const line = links.find(({ seg }) => seg.line)?.seg.line ?? ''
      const turns = ends.includes('stop')
      const double = links.filter(({ seg }) => seg.tracks > 1).length > links.length / 2
      const others = tracks.filter((t) => t !== track).map((t) => t.points)
      const beside = siblingSide(points, others)
      if (double && !beside) {
        for (const way of [points, reversed(points)]) {
          const path = shift(way, side * trackOffset)
          this.add(line, turns ? [path, reversed(path)] : [path], ends, stations)
          ends.reverse()
        }
      } else if (beside && !turns) {
        // On a pair of tracks, each train keeps to the driving side.
        this.add(line, [beside === side ? reversed(points) : points], ends, stations)
      } else this.add(line, [points, reversed(points)], ends, stations)
    }
  }

  // Trains on one track. With two directions, the next train waits for the last one.
  add(line, paths, [first, last], stations) {
    const total = paths[0].at(-1).d
    const runs = paths.map((points, i) => {
      const [start, end] = i ? [last, first] : [first, last]
      const from = start === 'stop' ? trainLength : 0
      const to = end === 'stop' ? total : total + trainLength
      const stops = []
      for (const p of stations) {
        const place = this.nearest(points, p) + trainLength / 2
        if (place > Math.max(from, trainLength) + 20 && place < total - 20) stops.push(place)
      }
      if (from) stops.push(from)
      if (end === 'stop') stops.push(to)
      const samples = timetable(points, from, to, stops)
      return { points, total, samples, time: samples.at(-1).t, hold: end === 'stop' }
    })
    const busy = runs.reduce((sum, run) => sum + run.time, 0)
    const period = runs.length > 1 ? Math.max(2 * headway, busy + 2 * turnaround) : headway
    const pause = runs.length > 1 ? (period - busy) / 2 : 0
    // The scene opens after 30 seconds. A train then leaves its last station, because
    // station buildings hide the trains inside. Spread the trains of the other lines.
    const { samples, time } = runs[0]
    const departure = samples.findLast((p, i) => i && p.d === samples[i - 1].d)
    let start = 30 - (departure?.t ?? time / 2) + this.lines.length * headway * 0.43
    for (const run of runs) {
      // At the end of the track, the train stays until it leaves in the other direction.
      Object.assign(run, { line, start, period, stay: run.time + (run.hold ? pause : 0) })
      start += run.time + pause
      this.lines.push(run)
      this.cross(run)
    }
  }

  // Distance along the line to a station close to it.
  nearest(points, { x, z }) {
    let best = 45,
      place = NaN
    for (let d = 0; d < points.at(-1).d; d += 2) {
      const p = at(points, d)
      const distance = Math.hypot(p.x - x, p.z - z)
      if (distance < best) [best, place] = [distance, d]
    }
    return place
  }

  cross(run) {
    for (const { id, y, d } of run.points) {
      if (!this.crossings.has(id)) this.crossings.set(id, { y, passes: [] })
      this.crossings.get(id).passes.push(pass(run, d, d))
    }
  }

  /** The trains that go over a footpath on the ground. */
  over(path) {
    const passes = []
    for (const run of this.lines) {
      let first = Infinity,
        last = -Infinity
      for (const { a, b, length, c, s } of flat(run))
        for (const p of path) {
          const along = (p.x - a.x) * c + (p.z - a.z) * s
          const off = Math.abs((p.z - a.z) * c - (p.x - a.x) * s)
          if (along < -1 || along > length + 1 || off > trainSpace + 0.8) continue
          first = Math.min(first, a.d + along)
          last = Math.max(last, a.d + along)
        }
      if (first <= last) passes.push(pass(run, first, last))
    }
    return passes.length ? { passes } : null
  }

  /** The space of the trains on the ground, as boxes with half sizes. */
  footprints() {
    return this.lines.flatMap((run) =>
      flat(run).map(({ a, b, length, c, s }) => ({
        x: (a.x + b.x) / 2,
        z: (a.z + b.z) / 2,
        c,
        s,
        h: length / 2,
        w: trainSpace,
      })),
    )
  }

  /** The cars of all trains in view of the map. */
  cars(time) {
    const cars = []
    for (const run of this.lines) {
      const { points, total, samples, start, period, stay, line } = run
      for (let t = cycle(time - start, period); t < stay; t += period) {
        const front = frontAt(samples, t)
        for (let i = 0; i < trainCars; i++) {
          const center = front - carLength / 2 - i * (carLength + coupling)
          if (center < bogie || center > total - bogie) continue
          const a = at(points, center - bogie),
            b = at(points, center + bogie)
          cars.push({
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2 + railHeight,
            z: (a.z + b.z) / 2,
            angle: Math.atan2(b.z - a.z, b.x - a.x),
            slope: (b.y - a.y) / Math.hypot(b.x - a.x, b.z - a.z),
            end: i === 0 ? 1 : i === trainCars - 1 ? -1 : 0,
            line,
          })
        }
      }
    }
    return cars
  }
}
