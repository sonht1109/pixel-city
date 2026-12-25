// Separating-axis test for two oriented rectangular footprints.
export function intersects(a, b) {
  const x = b.x - a.x,
    z = b.z - a.z
  if (a.y !== b.y) return false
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
    y: a.y,
    h: length + width * swing + Math.abs(dx * c + dz * s) + 0.7,
    w: width + length * swing + Math.abs(dz * c - dx * s) + 0.024,
    cell: Math.floor(x / 12) * 1024 + Math.floor(z / 12),
  }
}
const neighbors = [-1025, -1024, -1023, -1, 0, 1, 1023, 1024, 1025]

// Do not admit two vehicles to waiting positions from which each would
// block the other's next movement (common at shallow merges and lane ends).
function needs(v, index, rect) {
  const points = v.track.points
  if (index >= points.length - 1) return false
  for (let i = index; i < points[index].end; i++) {
    const p = points[i]
    if (intersects((p.rect ??= swept(p, points[i + 1], v.bike)), rect)) return true
  }
  return false
}

export class Occupancy {
  cells = new Map()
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
          if (
            i === end - 1 &&
            other.end === leader.until &&
            Math.abs(other.rect.x - rect.x) < 10 &&
            Math.abs(other.rect.z - rect.z) < 10 &&
            needs(v, end, other.rect) &&
            needs(leader, leader.until, rect)
          )
            return leader
        }
      }
    }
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
