// A mapped model takes precedence over the one decorative fallback.
// A bridge name alone is never enough to identify the Đà Nẵng crossing.
export function dragonFallback(tags, road, start) {
  return (
    tags.bridge === 'yes' &&
    road.one &&
    road.base > 0 &&
    (tags.name === 'Cầu Rồng' || tags['name:en'] === 'Dragon Bridge') &&
    Math.abs(start[0] - 16.0612) < 0.001 &&
    Math.abs(start[1] - 108.228) < 0.005
  )
}

export function isSculpture(tags) {
  return (
    ['sculpture', 'statue'].includes(tags.artwork_type) &&
    parseFloat(tags.height) > (parseFloat(tags.min_height) || 0)
  )
}

function onMedian({ x, z }, path) {
  return path.some((b, i) => {
    if (!i) return false
    const a = path[i - 1],
      dx = b.x - a.x,
      dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    if (!length) return false
    const along = ((x - a.x) * dx + (z - a.z) * dz) / length
    const side = ((x - a.x) * dz - (z - a.z) * dx) / length
    return along >= 0 && along <= length && Math.abs(side - 8.5) < 4
  })
}

// Match bridge parts by coverage of the mapped centreline. A crossing
// street under the structure or a nearby building must not claim the deck.
function follows(path, part, inside) {
  let covered = 0,
    length = 0
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    const span = Math.hypot(b.x - a.x, b.z - a.z)
    length += span
    const count = Math.ceil(span / 8)
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count
      if (inside(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, part.path)) covered += span / count
    }
  }
  return covered > length / 2
}

// Use the width of a mapped slab for the road mesh, including its ramps.
// A second extrusion of that slab as a building would bury the traffic.
export function matchBridgeParts(ways, parts, inside, sculptures) {
  const bridges = ways.filter((w) => w.bridge && !w.road.rail)
  if (!bridges.length) return
  // A sculpture on the median replaces the fallback on both carriageways.
  // A statue on the bank or outside the bridge shouldn't hide it.
  const dragon = bridges.filter((w) => w.road.dragonBridge)
  if (dragon.length && sculptures.some((shape) => dragon.some((w) => onMedian(shape, w.path))))
    for (const { road } of dragon) road.mappedDragon = true
  for (const part of parts) {
    const t = part.tags
    const deck =
      t['building:part'] === 'bridge' || (t['roof:material'] === 'asphalt' && +t.min_height > 0)
    const enclosed = t.bridge === 'yes' && +t.min_height > 0 && +t.height > +t.min_height
    if (!deck && !enclosed) continue
    for (const { road, path, level } of bridges) {
      if (t.layer != null && +t.layer !== level) continue
      if (!follows(path, part, inside)) continue
      if (enclosed && !road.base && road.walk) {
        road.enclosedWalk = +t.min_height
      } else if (deck && road.base) {
        const a = path[0],
          b = path.at(-1)
        const dx = b.x - a.x,
          dz = b.z - a.z
        const length = Math.hypot(dx, dz)
        if (!length) continue
        const offsets = part.path.map((p) => ((p.z - a.z) * dx - (p.x - a.x) * dz) / length)
        const width = 2 * Math.min(Math.max(...offsets), -Math.min(...offsets))
        if (width < road.width || (width > length && !road.passage)) continue
        road.deckWidth = width
        part.deck = true
      }
    }
  }
}

// Find opposite supports of a straight suspension span from mapped walls.
// Without both heights we leave the span undecorated.
export function suspensionSpan(path, length, width, shapes) {
  const a = path[0],
    b = path.at(-1)
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  if (dx * dx + dz * dz < 0.99) return
  let from, to
  for (const { x, z, tags, path: wall } of shapes) {
    const h = Number(tags.height)
    if (!Number.isFinite(h) || h <= 12 || tags['roof:shape'] || tags.bridge) continue
    const d = (x - a.x) * dx + (z - a.z) * dz
    if (d < -width || d > length + width || Math.abs((x - a.x) * dz - (z - a.z) * dx) > width / 2)
      continue
    const sides = wall.map((p) => (p.x - a.x) * dz - (p.z - a.z) * dx)
    if (Math.min(...sides) > -width / 2 || Math.max(...sides) < width / 2) continue
    if (d < length / 3 && (!from || h > from.h)) from = { d: Math.max(0, d), h }
    if (d > (length * 2) / 3 && (!to || h > to.h)) to = { d: Math.min(length, d), h }
  }
  if (from && to) return { from, to }
}

export function drawSuspension(seg, mesh, box) {
  const {
    a,
    b,
    length,
    chainStart: start,
    suspension: { from, to },
  } = seg
  const lo = Math.max(0, from.d - start),
    hi = Math.min(length, to.d - start)
  if (hi <= lo || Math.min(from.h, to.h) <= Math.max(seg.yA, seg.yB) + 4) return
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  const at = (d) => ({ x: a.x + dx * d, z: a.z + dz * d })
  const deck = (d) => seg.yA + ((seg.yB - seg.yA) * d) / length
  const height = (d) => {
    const t = (start + d - from.d) / (to.d - from.d)
    const low = deck(d) + 4
    return low + 0.85 * (Math.sqrt(from.h - low) * (1 - t) - Math.sqrt(to.h - low) * t) ** 2
  }
  for (const side of [-1, 1]) {
    const off = side * (seg.deckWidth / 2 - 0.7)
    for (let d = lo; d < hi; d += 4) {
      const end = Math.min(d + 4, hi)
      const h = height(d),
        k = height(end)
      mesh.prism(
        at(d),
        at(end),
        dx,
        dz,
        off,
        0.85,
        h,
        k,
        h - 1.2,
        k - 1.2,
        0xeaf6ff,
        0x3986b8,
        0x3986b8,
      )
    }
    for (let d = Math.ceil((lo + start) / 6) * 6 - start; d < hi; d += 6) {
      const p = at(d)
      box(p.x - dz * off, deck(d), p.z + dx * off, 0.34, height(d) - deck(d) - 0.6, 0.34, 0xd6ebf5)
    }
  }
}

// Cầu Rồng. Anchor the three arches to longitude so adjacent tiles and
// separate carriageway ways stay in phase. Local x runs east along the median.
export function drawDragon(seg, box) {
  const { a, b, length, dragonStart: start } = seg
  const end = start + b.x - a.x
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  const angle = Math.atan2(dz, dx)
  const gold = 0xffbf12,
    sun = 0xffe366,
    amber = 0xee8113,
    red = 0xb93b19
  function block(s, y, w, h, d, color, side = 0) {
    if (s < start || s >= end) return
    const u = (s - start) / dx
    const offset = side - 8.5
    box(
      a.x + u * dx - offset * dz,
      seg.yA + ((seg.yB - seg.yA) * u) / length + y,
      a.z + u * dz + offset * dx,
      w,
      h,
      d,
      color,
      angle,
    )
  }
  // The narrow hangers and spine stay between the two three-lane roads.
  for (let i = 0; i < 125; i++) {
    const s = 4 * i + 2
    const span = Math.floor((s - 40) / 140)
    const t = ((s - 40) % 140) / 140
    const h =
      s < 40
        ? (40 - s) * 0.39
        : s >= 460
          ? (s - 460) * 0.44
          : 4 * t * (1 - t) * (span === 1 ? 26 : 20)
    const y = 1 + h
    block(s, -0.55, 4.05, 1.1, 4.9, 0xb8a185)
    if (i % 2 === 0 && h > 2) block(s, 0.55, 0.55, h, 0.65, 0xf8c452)
    block(s, y - 0.9, 4.2, 3.8, 3.8, amber)
    block(s, y, 4.3, 3.4, 4.4, gold)
    block(s, y + 3.3, 4.1, 0.65, 3.2, sun)
    block(s - 0.7, y + 3.9, 1.85, 1.45, 1.15, amber)
    if (i % 2 === 0) for (const side of [-1, 1]) block(s, y + 1, 2.4, 1.6, 0.45, sun, side * 2.15)
  }

  // East-facing snout, open mouth, eyes, antlers and swept-back mane.
  block(498, 16, 12, 10, 9, gold)
  block(500, 17, 10, 7, 10.5, gold)
  block(508, 16, 11, 5, 7, red)
  block(508, 15, 13, 1.8, 8, gold)
  block(509, 20, 15, 3.4, 8.5, gold)
  block(514, 22, 5, 2.5, 9, sun)
  block(508, 16.8, 10, 0.6, 6, 0xf16647)
  block(499, 25, 8, 2, 6, sun)
  for (const side of [-1, 1]) {
    block(502, 22, 4, 3.5, 1.2, red, side * 5)
    block(503, 22.4, 2, 2.2, 1.5, 0x29314c, side * 5)
    block(503.5, 23.4, 0.95, 0.9, 1.7, 0xfff8db, side * 5)
    block(500, 25, 7, 1.65, 2.3, amber, side * 4.7)
    block(515, 24, 1.6, 1, 1.4, red, side * 2.6)
    block(513, 18.4, 1.4, 1.8, 1.3, 0xfff7cc, side * 3.6)
    block(508, 19, 1.1, 1.2, 1.2, 0xfff7cc, side * 3.6)
    for (let j = 0; j < 4; j++) {
      block(497 - j * 2.2, 26 + j * 1.3, 3, 2, 1.7, sun, side * (3 + j * 0.5))
      block(496 - j * 2, 18 + j * 2, 5, 2.3, 2, j % 2 ? gold : amber, side * (5 + j * 0.45))
      block(514 - j * 3, 20 - j * 0.45, 3.4, 0.85, 1, sun, side * (4.8 + j * 0.8))
      block(2 - j * 2.4, 17 + j * 1.6, 4, 2.8, 1.6, j % 2 ? sun : gold, side * (1 + j * 0.65))
    }
  }
}
