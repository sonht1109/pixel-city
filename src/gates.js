// Some monumental gates are mapped as a generic building with two
// short pedestrian tunnels. Require shared wall nodes, not just an intersection
// in plan (a subway or a basement walkway can pass below any building).
export function gateLayout({ path, tags }, passages, inside) {
  const explicit = tags.historic === 'city_gate' || tags.building === 'gate'
  if (
    !explicit &&
    (passages.size < 2 ||
      tags.building !== 'yes' ||
      tags.min_height ||
      tags['building:min_level'] ||
      tags['building:levels'] ||
      tags.height ||
      tags.amenity ||
      tags.shop ||
      tags.office ||
      tags.railway ||
      tags.historic ||
      (tags.tourism && tags.tourism !== 'attraction'))
  )
    return
  const paths = []
  for (const p of path) {
    const way = passages.get(p.id)
    if (!way || !path.includes(way.b)) continue
    const { a, b } = way
    if (inside((a.x + b.x) / 2, (a.z + b.z) / 2, path)) paths.push(way)
  }
  if (!explicit && paths.length !== 2) return

  // Local u runs along the facade, v follows the passage. Without a mapped
  // passage use the longest wall of an explicitly tagged gate.
  let angle = 0
  if (paths.length) {
    const { a, b } = paths[0]
    angle = Math.atan2(a.x - b.x, b.z - a.z)
  } else {
    let longest = 0
    for (const [i, a] of path.entries()) {
      const b = path.at(i - 1)
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      if (length > longest) {
        longest = length
        angle = Math.atan2(b.z - a.z, b.x - a.x)
      }
    }
  }
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const u = (p) => c * p.x + s * p.z
  const v = (p) => -s * p.x + c * p.z
  const us = path.map(u),
    vs = path.map(v)
  const left = Math.min(...us),
    front = Math.min(...vs)
  const width = Math.max(...us) - left,
    depth = Math.max(...vs) - front
  if (width < 3 || depth < 0.5) return
  if (!explicit && (width < 10 || width > 55 || depth > 17 || width < depth * 1.8)) return
  // Both passages must cross the short dimension and reach opposite
  // sides. Allow recessed side wings and a little survey misalignment.
  const mid = front + depth / 2
  const openings = []
  for (const { a, b } of paths) {
    const span = Math.abs(v(a) - v(b))
    if (
      span < depth * 0.55 ||
      Math.abs(u(a) - u(b)) > Math.min(0.8, span * 0.2) ||
      (v(a) - mid) * (v(b) - mid) >= 0
    )
      return
    openings.push({ center: (u(a) + u(b)) / 2 - left, depth: span })
  }
  openings.sort((a, b) => a.center - b.center)
  if (!explicit && openings[1].center - openings[0].center < width * 0.45) return
  if (!openings.length) openings.push({ center: width / 2, depth })
  for (const [i, o] of openings.entries()) {
    const space = Math.min(
      o.center,
      width - o.center,
      i ? (o.center - openings[i - 1].center) / 2 : Infinity,
      i + 1 < openings.length ? (openings[i + 1].center - o.center) / 2 : Infinity,
    )
    o.radius = Math.min(space * 0.72, 5)
    if (o.radius < 1) return
  }
  return { x: left * c - mid * s, z: left * s + mid * c, angle, width, depth, openings, paths }
}

// Build in facade coordinates. Only the piers and glazing block walkers.
// A wide centre between two side entrances gets a taller, glazed arch.
export function drawGate(gate, height, stone, block) {
  const { x, z, angle, width, depth, openings } = gate
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const at = (u, v) => ({ x: x + c * u - s * v, z: z + s * u + c * v })
  const box = (u, y, w, h, d, color = stone) => {
    const p = at(u, 0)
    block(p.x, y, p.z, w, h, d, color, angle)
  }
  const trim = 0xfffbef,
    gold = 0xe9b750
  const piers = []
  const bays = [...openings]
  if (openings.length === 2 && depth > 1) {
    const start = openings[0].center * 2,
      end = 2 * openings[1].center - width
    if (end - start > 9)
      bays.splice(1, 0, {
        center: (start + end) / 2,
        radius: (end - start) * 0.27,
        depth,
        glazed: true,
      })
  }
  const hasCentre = bays.some((bay) => bay.glazed)
  let left = 0
  for (const [i, { center: u, radius: r, depth: d, glazed }] of bays.entries()) {
    const right =
      i === bays.length - 1 ? width : hasCentre ? u * 2 - left : (u + bays[i + 1].center) / 2
    const w = right - left,
      middle = (left + right) / 2
    const h = height * (hasCentre && !glazed ? 0.68 : 1)
    const rise = Math.min(r, h * 0.32)
    const spring = h * 0.74 - rise
    const rim = Math.min(0.38, r * 0.12)
    const pier = (a, b) => {
      piers.push([at(a, -d / 2), at(b, -d / 2), at(b, d / 2), at(a, d / 2)])
    }
    if (glazed) {
      pier(left, right)
      box(u, 0, 2 * r, h * 0.75, d - 0.6, 0x497183)
      for (let k = -3; k <= 3; k++) {
        const top = spring + rise * Math.sqrt(1 - (k / 4) ** 2)
        box(u + (r * k) / 4, 0, 0.13, top, d - 0.36, gold)
      }
      for (let k = 1; k <= 4; k++) box(u, (spring * k) / 4, 2 * r, 0.13, d - 0.35, gold)
    } else {
      pier(left, u - r)
      pier(u + r, right)
    }
    for (const side of [-1, 1]) {
      const outer = side < 0 ? left : right
      const inner = u + side * r
      const span = Math.abs(outer - inner)
      const column = (outer + inner) / 2
      box(column, 0, span, h * 0.83, d)
      box(column, 0, span + 0.15, h * 0.09, d + 0.65, trim)
      box(column, spring - rim, span + 0.18, rim, d + 0.75, trim)
      if (span > 1.5) {
        const shaft = Math.min(span * 0.32, 1.1)
        for (const offset of [-0.21, 0.21]) {
          const p = column + offset * span
          box(p, h * 0.09, shaft, h * 0.68, d + 0.8, trim)
          box(p, h * 0.77, shaft + 0.32, h * 0.06, d + 1.15, trim)
        }
      }
      // Stepped voussoirs follow a half ellipse, with projecting arch trim.
      const steps = Math.ceil(2 * r)
      for (let k = 0; k < steps; k++) {
        const bottom = spring + rise * Math.sqrt(1 - ((k + 0.5) / steps) ** 2)
        const p = u + (side * r * (k + 0.5)) / steps
        box(p, bottom, r / steps, h * 0.83 - bottom, d)
        box(p, bottom, r / steps, rim, d + 0.44, trim)
      }
    }
    box(u, h * 0.74 - rim, 2 * rim, 3 * rim, d + 0.6, gold)
    box(middle, h * 0.83, w + 0.5, h * 0.045, d + 1, trim)
    box(middle, h * 0.875, w, h * 0.095, d)
    box(middle, h * 0.97, w + 0.35, h * (glazed ? 0.014 : 0.03), d + 0.7, trim)
    if (glazed) {
      // Raised parapet with a small gilded crest on both faces.
      box(middle, h * 0.965, w * 0.76, h * 0.035, d + 0.86, trim)
      for (const side of [-1, 1]) {
        box(middle + side * w * 0.18, h * 0.91, w * 0.21, 0.19, d + 0.16, gold)
        box(middle + side * 0.64, h * 0.91, 0.29, 0.55, d + 0.21, gold)
      }
      box(middle, h * 0.895, 1.45, 0.42, d + 0.19, gold)
      box(middle, h * 0.91, 0.32, 0.72, d + 0.23, gold)
    }
    left = right
  }
  return piers
}
