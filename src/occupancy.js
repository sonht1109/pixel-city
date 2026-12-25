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

// Enclose every interpolated pose along one short segment, including
// the swing of the front and rear corners while rotating.
function swept(a, b, bike) {
  const angle = a.angle + a.delta / 2,
    c = Math.cos(angle),
    s = Math.sin(angle)
  const dx = (b.x - a.x) / 2,
    dz = (b.z - a.z) / 2
  const length = bike ? 1.2 : 2.33,
    width = bike ? 0.4 : 1.14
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
    h: length + width * swing + Math.abs(dx * c + dz * s) + 0.7,
    w: width + length * swing + Math.abs(dz * c - dx * s) + 0.024,
    cell: Math.floor(x / 12) * 1024 + Math.floor(z / 12),
  }
}
const neighbors = [-1025, -1024, -1023, -1, 0, 1, 1023, 1024, 1025]

// Index a track once, shared by all vehicles following it. Include neighboring
// cells so a stopping footprint needs only one lookup per track.
function indexTrack(track, bike) {
  const bins = new Map()
  for (let i = 0; i < track.points.length - 1; i++) {
    const p = track.points[i]
    const rect = (p.rect ??= swept(p, track.points[i + 1], bike))
    for (const offset of neighbors) {
      const key = rect.cell + offset
      let list = bins.get(key)
      if (!list) bins.set(key, (list = []))
      list.push(p)
    }
  }
  return bins
}

function needs(v, stop) {
  const nearby = v.track.bins.get(stop.cell)
  if (!nearby) return false
  const d = v.track.points[v.until].d
  for (let i = nearby.length - 1; i >= 0 && nearby[i].d >= d; i--)
    if (intersects(nearby[i].rect, stop)) return true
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

  // A vehicle can always run out its existing claims, leaving just the last
  // segment occupied. Keep the graph of remaining tracks vs. those stopping
  // positions acyclic, so at least one vehicle can always reach its exit.
  planStop(v, start, end) {
    const { points } = v.track
    // A reservation through the exit leaves no permanent obstacle. The
    // physical claims below still protect the vehicle until it gets there.
    if (end === points.length - 1) {
      if (this.active.delete(v)) {
        for (const cell of v.track.bins.keys()) this.routesByCell.get(cell).delete(v)
        for (const other of v.blocked) other.dependencies.delete(v)
        v.blocked.clear()
      }
      return null
    }

    if (start === 0) {
      v.track.bins ??= indexTrack(v.track, v.bike)
      v.dependencies = new Set()
      for (const other of this.active) if (needs(v, other.stop)) v.dependencies.add(other)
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
    if (added && v.dependencies.size) {
      const seen = new Set()
      for (const next of v.dependencies) if (reaches(next, blocked, seen)) return next
    }

    if (start === 0) this.register(v)
    else for (const other of v.blocked) other.dependencies.delete(v)
    for (const other of blocked) other.dependencies.add(v)
    v.blocked = blocked
    v.stop = stop
    return null
  }

  reserve(v, start, end) {
    const { points } = v.track
    for (let i = start; i < end; i++) {
      const rect = (points[i].rect ??= swept(points[i], points[i + 1], v.bike))
      for (const offset of neighbors) {
        const list = this.cells.get(rect.cell + offset)
        if (!list) continue
        for (const other of list) {
          const leader = other.owner
          if (leader === v) continue
          if (intersects(rect, other.rect)) return leader
        }
      }
    }
    const blocker = this.planStop(v, start, end)
    if (blocker) return blocker
    for (let i = start; i < end; i++) {
      const rect = points[i].rect
      const entry = { rect, owner: v, end: i + 1 }
      let list = this.cells.get(rect.cell)
      if (!list) this.cells.set(rect.cell, (list = new Set()))
      list.add(entry)
      v.claims.push(entry)
    }
    return null
  }
  release(v, until) {
    while (v.claims.length && v.claims[0].end <= until) {
      const entry = v.claims.shift()
      this.cells.get(entry.rect.cell).delete(entry)
    }
  }
}
