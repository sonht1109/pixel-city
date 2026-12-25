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
