import lineclip from 'lineclip'
import { ShapeUtils, Vector2 } from 'three'

// Relation members can arrive in any order and run in either direction.
// Only accept complete rings. A missing way must never become a straight shore.
function joinRings(parts) {
  const ends = new Map()
  for (const refs of parts) {
    if (!refs || refs.length < 2) return
    for (const id of [refs[0], refs.at(-1)]) {
      if (!ends.has(id)) ends.set(id, [])
      ends.get(id).push(refs)
    }
  }
  const used = new Set()
  const rings = []
  for (const first of parts) {
    if (used.has(first)) continue
    const ring = [...first]
    used.add(first)
    while (ring[0] !== ring.at(-1)) {
      const end = ring.at(-1)
      const next = ends.get(end).find((refs) => !used.has(refs))
      if (!next) return
      used.add(next)
      if (next[0] === end) ring.push(...next.slice(1))
      else ring.push(...next.slice(0, -1).reverse())
    }
    if (ring.length < 4) return
    rings.push(ring)
  }
  return rings
}

// Store each outer and its islands in the same format as the Osmium extractor.
export function waterAreas(relation, ways, nodes) {
  const outer = [],
    inner = []
  for (const m of relation.members) {
    if (m.type !== 'way') continue
    if (m.role === 'inner') inner.push(ways.get(m.ref))
    else if (!m.role || m.role === 'outer') outer.push(ways.get(m.ref))
  }
  const shores = joinRings(outer)
  const islands = joinRings(inner)
  if (!shores?.length || !islands) return []
  if ([...shores, ...islands].some((ring) => ring.some((ref) => !nodes[ref]))) return []
  const areas = shores.map((refs, i) => ['r' + relation.id + '/' + i, refs, relation.tags, []])
  for (const refs of islands) {
    const p = nodes[refs[0]]
    if (areas.length === 1) {
      areas[0][3].push(refs)
      continue
    }
    const area = areas.find(([, ring]) => {
      let inside = false
      for (let i = 1; i < ring.length; i++) {
        const a = nodes[ring[i - 1]],
          b = nodes[ring[i]]
        if (
          a[0] > p[0] !== b[0] > p[0] &&
          p[1] < a[1] + ((b[1] - a[1]) * (p[0] - a[0])) / (b[0] - a[0])
        )
          inside = !inside
      }
      return inside
    })
    if (!area) return []
    area[3].push(refs)
  }
  return areas
}

// Triangulate with holes before clipping. A tile edge may cut through an
// island or split a concave lake into multiple disconnected pieces.
export function splitArea(path, holes, tiles, emit) {
  const vector = (p) => new Vector2(p.x, p.z)
  const outer = path.map(vector)
  const inner = holes.map((ring) => ring.map(vector))
  const faces = ShapeUtils.triangulateShape(outer, inner)
  const points = outer.concat(...inner).map((p) => p.toArray())
  for (const face of faces) {
    const triangle = face.map((i) => points[i])
    const [a, b, c] = triangle
    const x0 = Math.min(a[0], b[0], c[0]),
      x1 = Math.max(a[0], b[0], c[0])
    const z0 = Math.min(a[1], b[1], c[1]),
      z1 = Math.max(a[1], b[1], c[1])
    for (const { bounds, tile } of tiles) {
      if (x1 <= bounds[0] || z1 <= bounds[1] || x0 >= bounds[2] || z0 >= bounds[3]) continue
      const clipped = lineclip.polygon(triangle, bounds)
      if (clipped.length >= 3) emit(tile, clipped)
    }
  }
}

// A whole tile (or a strip between two headlands) may contain no shoreline.
// The closest shore determines its side. OSM puts the sea on the right,
// which has a positive cross product because z increases towards the south.
function seaSide(paths, x, z) {
  let nearest = Infinity
  let side = 0
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1]
      const dx = path[i][0] - ax,
        dz = path[i][1] - az
      const length2 = dx * dx + dz * dz
      if (!length2) continue
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length2))
      const distance2 = (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2
      if (distance2 > nearest + 1e-7) continue
      // At a sharp tip both incident segments can be equally close. Use
      // their combined right normals so the result is independent of order.
      if (distance2 < nearest - 1e-7) side = 0
      nearest = distance2
      side += (dx * (z - az) - dz * (x - ax)) / Math.sqrt(length2)
    }
  }
  return side > 0
}

function coastEvents(paths, bounds) {
  const events = new Map([
    [bounds[1], []],
    [bounds[3], []],
  ])
  for (const path of paths) {
    for (const part of lineclip.polyline(path, bounds)) {
      for (let i = 1; i < part.length; i++) {
        const [x0, z0] = part[i - 1],
          [x1, z1] = part[i]
        if (!events.has(z0)) events.set(z0, [])
        // Horizontal shores divide strips but never cross a scan line.
        if (z0 === z1) continue
        if (!events.has(z1)) events.set(z1, [])
        const edge = {
          westWet: z1 > z0,
          x: (z) => x0 + ((x1 - x0) * (z - z0)) / (z1 - z0),
        }
        events.get(z0).push(edge)
        events.get(z1).push(edge)
      }
    }
  }
  return events
}

// Sweep each tile from north to south. Between consecutive vertex heights,
// shore crossings stay in the same order, so each wet span is a trapezoid.
// This works across way boundaries and leaves holes around islands without
// ever joining an open coastline's endpoints with a straight line.
export function splitSea(paths, tiles) {
  for (const { bounds, tile } of tiles) {
    const [west, , east] = bounds
    const events = coastEvents(paths, bounds)
    const active = new Set()
    const levels = [...events.keys()].sort((a, b) => a - b)
    for (let i = 1; i < levels.length; i++) {
      const top = levels[i - 1],
        bottom = levels[i],
        mid = (top + bottom) / 2
      for (const edge of events.get(top)) {
        if (!active.delete(edge)) active.add(edge)
      }
      const crossings = [...active].sort((a, b) => a.x(mid) - b.x(mid))
      const westWet = crossings[0]?.westWet ?? seaSide(paths, (west + east) / 2, mid)
      if (westWet) crossings.unshift({ x: () => west })
      if (crossings.length % 2) crossings.push({ x: () => east })
      for (let j = 1; j < crossings.length; j += 2) {
        const left = crossings[j - 1].x,
          right = crossings[j].x
        if (right(mid) <= left(mid)) continue
        tile.water.push([
          [left(top), top],
          [right(top), top],
          [right(bottom), bottom],
          [left(bottom), bottom],
        ])
      }
    }
  }
}
