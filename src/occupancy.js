import { BIKE, kinds, lampDepth } from './vehicles.js'

// Separating-axis test for two oriented rectangular footprints.
export function intersects(a, b) {
  const x = b.x - a.x,
    z = b.z - a.z
  // Require vehicle height clearance before two levels can pass independently.
  if (a.y >= (b.top ?? b.y) + 2.2 || b.y >= (a.top ?? a.y) + 2.2) return false
  const c = Math.abs(a.c * b.c + a.s * b.s),
    s = Math.abs(a.s * b.c - a.c * b.s)
  return (
    Math.abs(x * a.c + z * a.s) < a.h + c * b.h + s * b.w &&
    Math.abs(z * a.c - x * a.s) < a.w + s * b.h + c * b.w &&
    Math.abs(x * b.c + z * b.s) < b.h + c * a.h + s * a.w &&
    Math.abs(z * b.c - x * b.s) < b.w + s * a.h + c * a.w
  )
}

// Neighboring cells must cover two buses that meet end to end.
export const cellAt = (x, z) => Math.floor(x / 16) * 1024 + Math.floor(z / 16)

// Enclose every interpolated pose along one short segment, including
// the swing of the front and rear corners while rotating.
export function swept(a, b, kind) {
  const angle = a.angle + a.delta / 2,
    c = Math.cos(angle),
    s = Math.sin(angle)
  const dx = (b.x - a.x) / 2,
    dz = (b.z - a.z) / 2
  const { half, width } = kinds[kind]
  const length = half + lampDepth
  const swing = Math.sin(Math.abs(a.delta) / 2)
  const x = a.x + dx,
    z = a.z + dz
  return {
    x,
    z,
    c,
    s,
    // At a bridge entrance or exit a vehicle can stop exactly at b while
    // holding only this segment. Protect both levels through the transition.
    y: Math.min(a.y, b.y),
    top: Math.max(a.y, b.y),
    h: length + width * swing + Math.abs(dx * c + dz * s) + (kind === BIKE ? 0.21 : 0.64),
    w: width + length * swing + Math.abs(dz * c - dx * s) + 0.024,
    cell: cellAt(x, z),
  }
}
const neighbors = [-1025, -1024, -1023, -1, 0, 1, 1023, 1024, 1025]

// Index a track once, shared by all vehicles following it. Include neighboring
// cells so a stopping footprint needs only one lookup per track.
function indexTrack(track, kind) {
  const bins = new Map()
  for (let i = 0; i < track.points.length - 1; i++) {
    const p = track.points[i]
    const rect = (p.rect ??= swept(p, track.points[i + 1], kind))
    for (const offset of neighbors) {
      const key = rect.cell + offset
      let list = bins.get(key)
      if (!list) bins.set(key, (list = []))
      list.push(p)
    }
  }
  return bins
}

function needs(v, stop, through = Infinity) {
  const nearby = v.track.bins.get(stop.cell)
  if (!nearby) return false
  const d = v.track.points[v.until].d
  for (let i = nearby.length - 1; i >= 0 && nearby[i].d >= d; i--)
    if (nearby[i].d <= through && intersects(nearby[i].rect, stop)) return true
  return false
}

function reaches(v, targets, seen) {
  if (targets.has(v)) return true
  if (seen.has(v)) return false
  seen.add(v)
  for (const next of v.dependencies) if (reaches(next, targets, seen)) return true
  return false
}

export class Occupancy {
  cells = new Map()
  active = new Set()
  routesByCell = new Map()

  register(v) {
    this.active.add(v)
    for (const cell of v.track.bins.keys()) {
      let list = this.routesByCell.get(cell)
      if (!list) this.routesByCell.set(cell, (list = new Set()))
      list.add(v)
    }
    for (const other of v.dependencies) other.blocked.add(v)
  }

  unregister(v) {
    if (!this.active.delete(v)) return
    for (const cell of v.track.bins.keys()) this.routesByCell.get(cell).delete(v)
    for (const other of v.blocked) other.dependencies.delete(v)
    for (const other of v.dependencies) other.blocked.delete(v)
  }

  // A vehicle can always run out its existing claims, leaving just the last
  // segment occupied. Keep the graph of remaining tracks vs. those stopping
  // positions acyclic, so at least one vehicle can always reach its exit.
  planStop(v, track, end) {
    const { points } = track
    // A reservation through the exit leaves no permanent obstacle. The
    // physical claims below still protect the vehicle until it gets there.
    if (end === points.length - 1) {
      this.unregister(v)
      return null
    }

    // A lane change can add dependencies in either direction. Check the
    // proposed route before dropping any protection on the original one.
    const reroute = track !== v.track
    const joining = !v.dependencies || reroute
    let dependencies = v.dependencies
    if (joining) {
      const route = track.destination ?? track
      track.bins = route.bins ??= indexTrack(route, v.kind)
      dependencies = new Set()
      const future = { track, until: end }
      for (const other of this.active)
        if (other !== v && needs(future, other.stop)) dependencies.add(other)
    }
    const stop = points[end - 1].rect
    const blocked = new Set()
    let added = false
    for (const other of this.routesByCell.get(stop.cell) ?? []) {
      if (other !== v && needs(other, stop)) {
        blocked.add(other)
        if (!other.dependencies.has(v)) added = true
      }
    }
    // Extending a reservation only shortens our remaining track. Only a new
    // incoming dependency can close a cycle. Wait for its first blocker to move.
    if ((added || reroute) && dependencies.size) {
      const seen = new Set([v])
      for (const next of dependencies) if (reaches(next, blocked, seen)) return next
    }

    if (joining) {
      if (reroute) this.unregister(v)
      v.track = track
      v.dependencies = dependencies
      this.register(v)
    } else for (const other of v.blocked) other.dependencies.delete(v)
    for (const other of blocked) other.dependencies.add(v)
    v.blocked = blocked
    v.stop = stop
    return null
  }

  reserve(v, start, end, track = v.track) {
    const { points } = track
    for (let i = start; i < end; i++) {
      const rect = (points[i].rect ??= swept(points[i], points[i + 1], v.kind))
      const leader = this.holder(rect, v)
      if (leader) return leader
    }
    const blocker = this.planStop(v, track, end)
    if (blocker) return blocker
    for (let i = start; i < end; i++) this.claim(v, points[i].rect, i + 1)
    return null
  }

  holder(rect, owner, ignoreWalkers = false) {
    for (const offset of neighbors) {
      for (const other of this.cells.get(rect.cell + offset) ?? []) {
        if (other.owner === owner || (ignoreWalkers && other.owner.walker)) continue
        if (intersects(rect, other.rect) && !other.owner.clearing?.has(owner)) return other.owner
      }
    }
    return null
  }

  claim(owner, rect, end) {
    const entry = { rect, owner, end }
    let list = this.cells.get(rect.cell)
    if (!list) this.cells.set(rect.cell, (list = new Set()))
    list.add(entry)
    owner.claims.push(entry)
  }

  // Look beyond hard reservations so an approaching driver gets first use
  // of an unsignalized crossing. Already claimed space is checked in cross().
  approaching(rects, seconds) {
    for (const rect of rects)
      for (const v of this.routesByCell.get(rect.cell) ?? [])
        if (v.speed > 0.05 && needs(v, rect, v.d + seconds * v.speed)) return true
    return false
  }

  // Briefly hold back new arrivals while drivers already committed to
  // the crossing clear it. This is never permission to step into traffic.
  requestGap(rects) {
    const clearing = new Set()
    for (const rect of rects)
      for (const offset of neighbors)
        for (const entry of this.cells.get(rect.cell + offset) ?? [])
          if (!entry.owner.walker && intersects(rect, entry.rect)) clearing.add(entry.owner)
    const request = { walker: true, claims: [], version: 0, clearing }
    for (const rect of rects) this.claim(request, rect, Infinity)
    return request
  }

  // Walkers take a whole crossing at once and never stop on it. Their claims
  // always clear, so they cannot close a circular wait. They ignore each other.
  // Claims end at a distance walked, so that a group can still leave one crossing
  // when it enters the next.
  cross(walker, rects) {
    if (rects.some((rect) => this.holder(rect, walker, true))) return false
    for (const rect of rects) this.claim(walker, rect, walker.walked + rect.end)
    return true
  }

  release(v, until) {
    while (v.claims.length && v.claims[0].end <= until) {
      const entry = v.claims.shift()
      this.cells.get(entry.rect.cell).delete(entry)
    }
  }
}
