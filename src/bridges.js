// Tower Bridge's OSM model includes a second copy of the deck as building
// parts. Keep the simulated road and its ramps as the single driving surface.
// The gate outlines overlap the individual walls and roofs listed below.
const duplicateDeck = new Set([934056842, 934056843, 934056844, 934056845])
const gateOutlines = new Set([367654296, 367654912, 934173812, 934173814])
const towerWalls = new Set([934056830, 934056831])
const foundations = new Set([367652787, 367652791])
const highWalks = new Set([153173986, 153173987])

export function bridgeBuilding(id, tags, levelHeight) {
  if (duplicateDeck.has(id) || gateOutlines.has(id)) return null
  // Render the river piers independently of the overlapping tower parts.
  if (foundations.has(id))
    return {
      ...tags,
      height: String(levelHeight - 0.4),
      'building:part': 'roof',
      'roof:colour': '#d1cbc4',
      'building:colour': '#ada79e',
    }
  if (id === 367657974 || id === 367657979)
    return { ...tags, min_height: String(levelHeight - 0.4) }
  if (towerWalls.has(id) || id === 934173815)
    return { ...tags, min_height: String(levelHeight + 10) }
  // The northern gate has only its side turret and roof as separate parts.
  if (id === 934173813) return { ...tags, min_height: String(levelHeight) }
  return tags
}

export function bridgeRoad(id, tags, road, start) {
  if (
    tags.name === 'Tower Bridge' &&
    Math.abs(start[0] - 51.50552) < 0.002 &&
    Math.abs(start[1] + 0.07536) < 0.002
  ) {
    if (
      road.base &&
      (['yes', 'movable'].includes(tags.bridge) || tags.tunnel === 'building_passage')
    ) {
      road.towerBridge = true
      road.movable = tags.bridge === 'movable'
      road.passage = tags.tunnel === 'building_passage'
      if (id === 24951423 || id === 153173959) road.chainFromEnd = id === 24951423
    } else if (tags.highway === 'footway' && tags.bridge) road.onDeck = true
  }
  // The high walkways already have their own enclosed building geometry.
  if (highWalks.has(id)) road.enclosedWalk = true
  if (
    tags.bridge === 'yes' &&
    road.one &&
    road.base &&
    (tags.name === 'Cầu Rồng' || tags['name:en'] === 'Dragon Bridge') &&
    Math.abs(start[0] - 16.0612) < 0.001 &&
    Math.abs(start[1] - 108.228) < 0.005
  )
    road.dragonBridge = true
}

// Both fixed spans run from a tower to a gate. Use distance along the
// mapped approach so the chains and hangers follow the road across tiles.
export function drawSuspension(seg, mesh, box) {
  const { a, b, length, chainStart: start } = seg
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  const at = (d) => ({ x: a.x + dx * d, z: a.z + dz * d })
  const height = (d) => 10 + 32 * ((Math.abs(start + d) - 59) / 59) ** 2
  const blue = 0x3089cb
  // The asphalt continues down the ramps beyond the anchorages.
  const from = Math.max(0, -92 - start),
    to = Math.min(length, 92 - start)
  if (from >= to) return
  const count = Math.ceil((to - from) / 4)
  for (const side of [-1, 1]) {
    const off = side * 8.5
    for (let i = 0; i < count; i++) {
      const u = from + (i * (to - from)) / count,
        v = from + ((i + 1) * (to - from)) / count
      const h = height(u),
        k = height(v)
      mesh.prism(at(u), at(v), dx, dz, off, 0.95, h, k, h - 1.45, k - 1.45, 0xf3faff, blue, blue)
    }
    for (let u = Math.ceil((start + from) / 6) * 6 - start; u < to; u += 6) {
      const p = at(u)
      box(
        p.x - dz * off,
        5,
        p.z + dx * off,
        0.36,
        height(u) - 5.5,
        0.36,
        0xe3eef5,
        Math.atan2(dz, dx),
      )
    }
  }
}

// Draw the masonry on either side of the roadway. The two small outer
// openings carry the sidewalks. Local x follows the long edge of the wall.
export function drawBridgePortal(id, path, levelHeight, box) {
  const north = id === 934056841
  if (!north && !towerWalls.has(id) && id !== 934173815) return
  const [a, b, c, d] = path
  if (path.length !== 4) return
  const length = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
  const end = length(a, b) > length(a, d) ? b : d
  const depth = Math.min(length(a, b), length(a, d))
  const angle = Math.atan2(end.z - a.z, end.x - a.x)
  const x = (a.x + c.x) / 2,
    z = (a.z + c.z) / 2
  const block = (u, y, w, h, color) =>
    box(x + u * Math.cos(angle), y, z + u * Math.sin(angle), w, h, depth, color, angle)
  const stone = 0xe2d4bc
  const top = levelHeight + 10
  if (north) block(0, top, 20, 22 - top, stone)
  for (const side of [-1, 1]) {
    for (const offset of [5.6, 9.6]) {
      block(side * offset, 0, 1.4, top, stone)
      block(side * offset, levelHeight + 6, 1.8, 0.55, 0xfff1d4)
    }
    for (let i = 0; i < 3; i++) {
      block(side * (4.7 - i * 0.65), top - 3 + i, 1.45 + i * 1.3, 1, stone)
    }
    block(side * 7.6, top - 3.5, 3, 3.5, stone)
  }
  block(0, top - 0.45, 20.8, 0.5, 0xfff1d4)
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
