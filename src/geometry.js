import {
  ShapeUtils,
  Vector2,
  BufferGeometry,
  BufferAttribute,
  ColorManagement,
  Color,
  SRGBColorSpace,
} from 'three'
import { insideRing as inside, levelHeight, rng } from './map.js'
import { drawGate } from './gates.js'
import { drawDragon, drawSuspension, isSculpture } from './bridges.js'
import { shade } from './palette.js'
import { waterGround } from './ground.js'
import {
  addedNameTag,
  buildingKind,
  estimateFloors,
  genericDesign,
  inheritPlace,
  buildingUses,
  placeCategory,
  placeDesigns,
  signKind,
  signPalette,
  tallBuildingHeight,
} from './places.js'

// Labels share one texture, so a dense tile keeps only its most useful signs.
const maxSigns = 48
const maxShopSigns = 48
// A main road is worth this many metres more than a lane when a sign needs a wall.
const mainRoadGain = 25

const colorTable = Uint8Array.from({ length: 256 }, (_, i) =>
  Math.round(255 * ColorManagement.colorSpaceToWorking(new Color(i / 255, 0, 0), SRGBColorSpace).r),
)

const roofs = [
  0xff9260, 0xf47654, 0x71bec7, 0x91aecc, 0x95b5ca, 0xffcf83, 0x9cb9c8, 0xf7ba97, 0x71afbf,
]
const walls = [0xffefd5, 0xffe5b5, 0xffbc90, 0xffefd8, 0xe3ecec, 0xffdbb5, 0xf9f5e7, 0xc4dce5]
const glassTints = [0xdbeff9, 0xd0e6f3, 0xdfebf2, 0xcceae6, 0xe6f1f7]
const commercialWalls = [0xf7f1e6, 0xeee8dd, 0xe6ebf0, 0xf4e8d6, 0xe0e5ec, 0xf9f5eb]
const industrialWalls = [0xe4e8ec, 0xdbe1e8, 0xedeae2, 0xd6dfe7]
const templeRoofs = [0xe86b42, 0xdc5d3a, 0xe8aa48, 0x4ba38c]
const stationRoofs = [0x3f8799, 0x347b8e, 0x4b97a8]
const stationWalls = [0xe9f1f2, 0xdfeaed, 0xf2f5f4]
const greens = [0x74c958, 0x98d84f, 0x4fbc72, 0x6ac765, 0xafda52, 0x43b578]
const pick = (r, list) => list[Math.floor(r() * list.length)]

const namedColors = {
  white: 0xf7f5ef,
  ivory: 0xfbf6e6,
  cream: 0xf7ebd2,
  beige: 0xeadbc0,
  sand: 0xe6d3ae,
  tan: 0xd8bd94,
  khaki: 0xd4c694,
  lightgrey: 0xd9dde2,
  lightgray: 0xd9dde2,
  silver: 0xc9d0d8,
  grey: 0xa7b0ba,
  gray: 0xa7b0ba,
  darkgrey: 0x6f7a87,
  darkgray: 0x6f7a87,
  charcoal: 0x4f5a68,
  black: 0x3b4452,
  brown: 0x9f765a,
  chocolate: 0x855c42,
  terracotta: 0xd97452,
  brick: 0xc96c53,
  red: 0xd96152,
  darkred: 0x9e453e,
  maroon: 0x8d4248,
  orange: 0xea9050,
  amber: 0xe8ab4f,
  yellow: 0xf2d36b,
  ochre: 0xd8aa57,
  gold: 0xe8be5a,
  green: 0x6ab06e,
  lightgreen: 0x9bd186,
  darkgreen: 0x497d57,
  olive: 0x8c9658,
  blue: 0x6ba2d1,
  lightblue: 0xa9d1ec,
  skyblue: 0x95cbe8,
  darkblue: 0x4b6e94,
  navy: 0x445d80,
  cyan: 0x72c2d4,
  teal: 0x569ea6,
  turquoise: 0x6bc4be,
  pink: 0xeab0ba,
  purple: 0x997db5,
  violet: 0xa088c4,
}

export function parseOsmColor(raw) {
  if (!raw || typeof raw !== 'string') return null
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
  if (namedColors[s] != null) return namedColors[s]
  const hex = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/)
  if (!hex) return null
  let h = hex[1]
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
  const n = parseInt(h, 16)
  // Keep very dark OSM colors legible in sunlit isometric shading.
  const r = Math.max(54, Math.min(248, (n >> 16) & 255))
  const g = Math.max(60, Math.min(248, (n >> 8) & 255))
  const b = Math.max(70, Math.min(248, n & 255))
  return (r << 16) | (g << 8) | b
}

export function parseHeight(value) {
  if (value == null) return NaN
  const s = String(value).trim()
  const ftIn = s.match(/^(\d+(?:\.\d+)?)\s*'\s*(\d+(?:\.\d+)?)?\s*"?$/)
  if (ftIn) return parseFloat(ftIn[1]) * 0.3048 + (ftIn[2] ? parseFloat(ftIn[2]) * 0.0254 : 0)
  const num = parseFloat(s)
  if (!(num > 0)) return NaN
  return /\bft\b|feet|foot/i.test(s) ? num * 0.3048 : num
}

// Always draw a value, because the roof color uses the next one. Nearby IDs have
// similar first draws, so a skipped draw gives whole blocks the same roof.
function defaultWall(random, generic) {
  const color = pick(random, walls)
  return generic.wall ?? color
}

export function classifyBuilding(t, h, levels, random, shape) {
  const kind = buildingKind(t)
  const category = placeCategory(t)
  const design = placeDesigns[category]
  const generic = category === 'generic' && shape ? genericDesign(shape, shape.id) : {}
  const mat = (t['building:material'] || '').toLowerCase()
  const tall = h >= tallBuildingHeight || levels >= 12
  const mid = h >= 18 || levels >= 6
  const industrialType = category === 'industrial'
  const stationType = category === 'station'
  const sacredType = category === 'temple'
  const commercialType =
    category === 'bank' ||
    category === 'office' ||
    ['commercial', 'retail', 'mall'].includes(kind)
  const towerType =
    category === 'hotel' || ['apartments', 'office', 'commercial'].includes(kind) || tall

  let style = 'facade'
  if (/glass|mirror/.test(mat)) style = 'glass'
  else if (/metal|steel|alumin|tin|corrugat/.test(mat)) style = tall ? 'glass' : 'industrial'
  else if (/concrete|stone|limestone|marble|granite|sandstone|cement/.test(mat)) style = 'ribbon'
  else if (/brick|plaster|stucco|wood|timber|clay/.test(mat)) style = 'facade'
  else if (stationType) style = mid ? 'ribbon' : 'facade'
  else if (industrialType) style = 'industrial'
  else if (category === 'market' && !mid) style = 'industrial'
  else if (category === 'hotel' && mid && !tall) style = 'ribbon'
  else if (commercialType)
    style = tall ? (random() < 0.58 ? 'glass' : 'ribbon') : mid ? 'ribbon' : 'facade'
  else if (tall && (kind === 'apartments' || category === 'hotel' || category === 'hospital'))
    style = random() < 0.45 ? 'glass' : 'ribbon'
  else if (tall) style = random() < 0.5 ? 'glass' : 'ribbon'

  const wallColor =
    parseOsmColor(t['building:colour']) ??
    (stationType
      ? pick(random, stationWalls)
      : style === 'glass'
        ? pick(random, glassTints)
        : design?.walls
          ? pick(random, design.walls)
          : style === 'industrial'
            ? pick(random, industrialWalls)
            : style === 'ribbon'
              ? pick(random, commercialWalls)
              : sacredType
                ? pick(random, [0xfff2dc, 0xfbe9c8, 0xf5e2be])
                : defaultWall(random, generic))

  const roofColor =
    parseOsmColor(t['roof:colour']) ??
    (stationType
      ? pick(random, stationRoofs)
      : sacredType
        ? pick(random, templeRoofs)
        : design?.roofs && style !== 'glass'
          ? pick(random, design.roofs)
          : style === 'industrial'
          ? pick(random, [0x8e9ba8, 0x7d8f9e, 0xa3adb8])
          : style === 'glass'
            ? pick(random, [0x8da6bc, 0x7d9bb2, 0xa8bccb])
            : towerType
              ? pick(random, [0xabbdcc, 0x88bdc2, 0xe5d8c7])
              : pick(random, roofs))

  const rawRoof = (t['roof:shape'] || '').trim().toLowerCase()
  const roofShape =
    rawRoof ||
    (kind === 'mosque' || (sacredType && t.religion === 'muslim')
      ? 'dome'
      : ['chalet', 'barn'].includes(kind) || (sacredType && !['cathedral', 'shrine'].includes(kind))
        ? 'hipped'
        : generic.roofShape || 'flat')

  const cornice =
    style === 'glass'
      ? 0x6e859c
      : style === 'industrial'
        ? 0xb7c0ca
        : style === 'ribbon'
          ? 0xf2eee6
          : 0xfff3dd

  return {
    style,
    wall: wallColor,
    roof: roofColor,
    cornice,
    roofShape,
    tower: towerType,
    kind,
    category,
  }
}

class Mesh {
  positions = []
  colors = []
  indices = []
  uv = []
  vertex(x, y, z, c) {
    this.positions.push(x, y, z)
    this.colors.push(c >> 16, (c >> 8) & 255, c & 255)
  }
  quad(a, b, c, d, color) {
    const i = this.positions.length / 3
    for (const v of [a, b, c, d]) this.vertex(...v, color)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  tri(a, b, c, color) {
    const i = this.positions.length / 3
    for (const v of [a, b, c]) this.vertex(...v, color)
    this.indices.push(i, i + 1, i + 2)
  }
  polygon(path, y, color) {
    const offset = this.positions.length / 3
    for (const p of path) this.vertex(p.x, y, p.z, color)
    const points = path.map((p) => new Vector2(p.x, p.z))
    for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
      this.indices.push(offset + a, offset + c, offset + b)
  }
  polygonDown(path, y, color) {
    const offset = this.positions.length / 3
    for (const p of path) this.vertex(p.x, y, p.z, color)
    const points = path.map((p) => new Vector2(p.x, p.z))
    for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
      this.indices.push(offset + a, offset + b, offset + c)
  }
  polygonY(path, color) {
    const offset = this.positions.length / 3
    for (const p of path) this.vertex(p.x, p.y, p.z, color)
    const points = path.map((p) => new Vector2(p.x, p.z))
    for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
      this.indices.push(offset + a, offset + c, offset + b)
  }
  // Horizontal strip with rounded road ends handled separately.
  strip(x, z, dx, dz, y, length, width, color) {
    const a = (dx * length) / 2,
      b = (dz * length) / 2,
      c = (-dz * width) / 2,
      d = (dx * width) / 2
    this.quad(
      [x - a - c, y, z - b - d],
      [x - a + c, y, z - b + d],
      [x + a + c, y, z + b + d],
      [x + a - c, y, z + b - d],
      color,
    )
  }
  slopedStrip(a, b, dx, dz, yA, yB, shift, width, color) {
    const rx = -dz,
      rz = dx
    const sx = rx * shift,
      sz = rz * shift
    const hx = (rx * width) / 2,
      hz = (rz * width) / 2
    this.quad(
      [a.x + sx - hx, yA, a.z + sz - hz],
      [a.x + sx + hx, yA, a.z + sz + hz],
      [b.x + sx + hx, yB, b.z + sz + hz],
      [b.x + sx - hx, yB, b.z + sz - hz],
      color,
    )
  }
  prism(a, b, dx, dz, shift, width, topA, topB, botA, botB, topColor, sideColor, bottomColor) {
    const rx = -dz,
      rz = dx
    const sx = rx * shift,
      sz = rz * shift
    const hx = (rx * width) / 2,
      hz = (rz * width) / 2
    const ax = a.x + sx,
      az = a.z + sz,
      bx = b.x + sx,
      bz = b.z + sz
    const alt = [ax - hx, topA, az - hz],
      art = [ax + hx, topA, az + hz],
      brt = [bx + hx, topB, bz + hz],
      blt = [bx - hx, topB, bz - hz]
    const alb = [ax - hx, botA, az - hz],
      arb = [ax + hx, botA, az + hz],
      brb = [bx + hx, botB, bz + hz],
      blb = [bx - hx, botB, bz - hz]
    this.quad(alt, art, brt, blt, topColor)
    if (bottomColor != null) this.quad(arb, alb, blb, brb, bottomColor)
    if (topA > botA + 0.01 || topB > botB + 0.01) {
      this.quad(art, arb, brb, brt, sideColor)
      this.quad(alb, alt, blt, blb, sideColor)
      if (topA > botA + 0.01) this.quad(alt, alb, arb, art, sideColor)
      if (topB > botB + 0.01) this.quad(brt, brb, blb, blt, sideColor)
    }
  }
  pack() {
    const positions = new Float32Array(this.positions),
      indices = new Uint32Array(this.indices)
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(positions, 3))
    geo.setIndex(new BufferAttribute(indices, 1))
    geo.computeVertexNormals()
    const normals = Int8Array.from(geo.attributes.normal.array, (n) => Math.round(127 * n))
    return {
      positions,
      indices,
      normals,
      colors: Uint8Array.from(this.colors, (c) => colorTable[c]),
      uv: new Float32Array(this.uv),
    }
  }
}

function box(boxes, x, y, z, w, h, d, color, angle = 0) {
  boxes.push(x, y + h / 2, z, w, h, d, angle, color)
}
function treeStyle(r) {
  const scale = 0.64 + r() * 0.65
  const color = pick(r, greens)
  const shape = pick(r, ['round', 'round', 'broad', 'tall', 'fir'])
  const trunk = (shape === 'tall' ? 0.48 : 0.8) * scale
  return { scale, color, shape, trunk, radius: trunk / Math.SQRT2 }
}

// Keep classic trees at the end of the instance buffer. Holiday meshes can
// replace that range without changing the placement or rebuilding a tile.
function packBoxes(boxes, grove) {
  const fixedBoxes = boxes.length / 8
  const treeSites = new Float32Array(grove.length * 3)
  grove.forEach(({ x, z, style }, i) => {
    treeSites.set([x, z, style.scale], i * 3)
    tree(boxes, x, z, style)
  })
  return { boxes: new Float32Array(boxes), fixedBoxes, treeSites }
}

// Keep four boxes per tree, including the trunk, even in dense woodland.
function tree(boxes, x, z, { scale: s, color: c, shape, trunk }) {
  const height = shape === 'tall' ? 4.2 : shape === 'broad' ? 4 : 3.6
  box(boxes, x, 0, z, trunk, height * s, trunk, 0x9c7355)
  const crown = (y, w, h, d, color) => box(boxes, x, y * s, z, w * s, h * s, d * s, color)
  if (shape === 'tall') {
    crown(3.3, 3.5, 1.3, 3.3, shade(c, 0.9))
    crown(4.6, 4.6, 3.6, 4.2, c)
    crown(8.2, 3.1, 1.4, 2.9, shade(c, 1.06))
    return
  }
  if (shape === 'fir') {
    crown(1.7, 4.1, 2.2, 4.1, 0x247957)
    crown(3.9, 3.1, 2.1, 3.1, 0x339968)
    crown(6, 1.8, 2.1, 1.8, 0x50b879)
    return
  }
  if (shape === 'broad') {
    crown(3.2, 7.4, 2.1, 4.8, shade(c, 0.88))
    crown(3.5, 5, 2.2, 6.7, c)
    crown(5.7, 4.4, 1.1, 4.2, shade(c, 1.1))
    return
  }
  box(boxes, x, 2.2 * s, z, 4.6 * s, 3.7 * s, 4.3 * s, c)
  box(boxes, x - 0.3 * s, 5.9 * s, z, 3.3 * s, 1.3 * s, 3.2 * s, c)
  box(boxes, x + 1.8 * s, 2.9 * s, z + 0.6 * s, 2.1 * s, 2.3 * s, 2.6 * s, c)
}

// The pole stands on the pavement or bridge edge, with its arm over the lane.
function streetlight(boxes, lights, x, z, dx, dz, side, base = 0, tilt = 0) {
  const angle = Math.atan2(dz, dx)
  const part = (reach, y, w, h, d, color) =>
    box(boxes, x + dz * side * reach, base + y, z - dx * side * reach, w, h, d, color, angle)
  part(0, 0, 0.56, 1.25, 0.56, 0x46536a)
  part(0, 1.25, 0.34, 7.35, 0.34, 0x8999a8)
  part(1.4, 8.34, 0.3, 0.26, 2.8, 0x8999a8)
  part(3, 8.2, 0.98, 0.4, 1.75, 0x414e64)
  lights.push(x + dz * side * 3, base + 8.05, z - dx * side * 3, angle, base + 0.27, tilt)
}

const deckWidth = (road) => road.deckWidth ?? road.width + (road.major ? 2.2 : 1.5)
const parapetWidth = 0.46

function pointToSegmentDistSq(px, pz, a, b) {
  const vx = b.x - a.x,
    vz = b.z - a.z
  const lenSq = vx * vx + vz * vz
  if (lenSq < 1e-6) return (px - a.x) ** 2 + (pz - a.z) ** 2
  const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (pz - a.z) * vz) / lenSq))
  return (px - (a.x + vx * t)) ** 2 + (pz - (a.z + vz * t)) ** 2
}

function isBridgeSegment(r) {
  if (r.water) return false
  return !!(r.bridge || r.level > 0 || (r.yA ?? 0) > 0.05 || (r.yB ?? 0) > 0.05)
}

// The ground plane hides the bore. Frame the transition with concrete wing walls,
// a shaded throat and a striped clearance beam, facing out toward the approach.
function tunnelPortal(mesh, boxes, p, dx, dz, width, length) {
  const angle = Math.atan2(dz, dx)
  const at = (d) => ({ x: p.x + dx * d, z: p.z + dz * d })
  const depth = Math.min(6, length)
  const height = 4.2
  const block = (d, side, y, l, h, w, color) =>
    box(boxes, p.x + dx * d - dz * side, y, p.z + dz * d + dx * side, l, h, w, color, angle)
  const end = at(depth)
  const lip = at(-Math.min(16, width * 2))
  mesh.slopedStrip(at(-3), end, dx, dz, 0.26, 0.26, 0, width, 0x202737)
  block(depth, 0, 0, 0.2, height, width, 0x121928)
  block(depth + 0.2, 0, 0, 0.2, height, width + 1.8, 0x959eaa)
  for (const side of [-1, 1]) {
    const offset = side * (width / 2 + 0.45)
    mesh.prism(lip, p, dx, dz, offset, 0.9, 0.65, height, 0, 0, 0xb3bbc4, 0x929ba8)
    mesh.prism(lip, p, dx, dz, offset, 1, 0.9, height + 0.25, 0.65, height, 0xf1eee2, 0xd2d7dc)
    block(depth / 2, offset, 0, depth, height, 0.9, 0x858e9b)
    block(-0.25, offset, 0, 0.7, height, 1.2, 0xe2e5e4)
  }
  block(depth / 2, 0, height, depth + 1, 0.65, width + 2.4, 0xd4d9de)
  block(-0.6, 0, height, 0.24, 0.65, width + 2.4, 0x273040)
  for (let s = -width / 2; s <= width / 2; s += 1.4)
    block(-0.75, s, height, 0.12, 0.65, 0.72, 0xffc43d)
}

function nearSegments(x, z, list, margin) {
  for (const s of list) {
    const limit = s.width / 2 + margin
    if (pointToSegmentDistSq(x, z, s.a, s.b) < limit * limit) return true
  }
  return false
}

// Height of the deck below a track, and of the wire above it.
const deckDepth = 0.9
const wireHeight = 5

// Find the levels of a building crossed by a railway or a mapped bridge.
function passageHalls({ path, minH, h }, routes) {
  const halls = []
  if (!routes.length) return halls
  const xs = path.map((p) => p.x),
    zs = path.map((p) => p.z)
  const west = Math.min(...xs),
    east = Math.max(...xs)
  const north = Math.min(...zs),
    south = Math.max(...zs)
  for (const r of routes) {
    const bottom = Math.min(r.yA, r.yB) - deckDepth,
      top = Math.max(r.yA, r.yB) + wireHeight
    if (h <= bottom + 0.6 || (minH >= top && !(r.rail && r.passage))) continue
    // The centreline can miss a wall that the side of a train would hit.
    const reach = r.base ? r.width / 2 : r.tracks > 1 ? 3.2 : 1.55
    if (
      Math.max(r.a.x, r.b.x) < west - reach ||
      Math.min(r.a.x, r.b.x) > east + reach ||
      Math.max(r.a.z, r.b.z) < north - reach ||
      Math.min(r.a.z, r.b.z) > south + reach
    )
      continue
    const ox = ((r.b.z - r.a.z) * reach) / r.length,
      oz = ((r.a.x - r.b.x) * reach) / r.length
    const count = Math.ceil(r.length / 2)
    let length = 0
    for (let i = 0; i < count && length < 1; i++) {
      const t = (i + 0.5) / count
      const x = r.a.x + (r.b.x - r.a.x) * t,
        z = r.a.z + (r.b.z - r.a.z) * t
      if (inside(x, z, path) || inside(x + ox, z + oz, path) || inside(x - ox, z - oz, path))
        length += r.length / count
    }
    if (length >= 1) halls.push({ bottom, top: Math.max(minH, top), tracks: [r] })
  }
  halls.sort((a, b) => a.bottom - b.bottom)
  return halls.reduce((merged, hall) => {
    const last = merged.at(-1)
    if (last && hall.bottom < last.top + 1.5) {
      last.top = Math.max(last.top, hall.top)
      last.tracks.push(...hall.tracks)
    } else merged.push(hall)
    return merged
  }, [])
}

// Water is already split into convex pieces around islands. Include shared
// edges so a trunk on a triangulation seam cannot slip through.
function waterTest(water, nearby, shores = []) {
  const banks = nearby.filter((r) => r.water).concat(shores)
  return (x, z, radius) => {
    if (nearSegments(x, z, banks, radius)) return true
    return water.some((polygon) => {
      let positive = false
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const a = polygon[j],
          b = polygon[i]
        const side = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])
        if (side < -1e-7) return false
        if (side > 1e-7) positive = true
      }
      return positive
    })
  }
}

// Work with directions pointing away from each node, regardless of way order.
// The widest arm owns the paint. Resolve ties consistently across tile builds.
function streetJoints(roads) {
  const joints = new Map()
  for (const road of roads) {
    if (!road.base || road.level < 0) continue
    for (const [p, q] of [
      [road.a, road.b],
      [road.b, road.a],
    ]) {
      if (!joints.has(p.id)) joints.set(p.id, [])
      joints.get(p.id).push({
        road,
        dx: (q.x - p.x) / road.length,
        dz: (q.z - p.z) / road.length,
      })
    }
  }
  for (const arms of joints.values())
    arms.sort(
      (a, b) =>
        b.road.width - a.road.width || a.road.way - b.road.way || a.dx - b.dx || a.dz - b.dz,
    )
  return joints
}

function hasCrosswalk(p) {
  return p.tag === 'crossing' || p.tag === 'traffic_signals'
}

function paintGap(p, arms, road) {
  let crossing = 0
  if (hasCrosswalk(p)) {
    // Project the outer stripe onto the approach to clear sharper bends.
    const [a, b] = arms
    const dot = b ? a.dx * b.dx + a.dz * b.dz : -1
    const sinHalf = Math.sqrt(Math.max(0, (1 + dot) / 2))
    crossing = 2.4 + (road.width / 2) * sinHalf
  }
  if (arms.length <= 2) return crossing
  return Math.max(crossing, arms[0].road.width / 2 + 0.6)
}

// At a shallow fork the edge line crosses the joining lane well beyond the
// junction center. Trim only the side facing the branch up to its far edge.
function edgeGap(arms, dx, dz, offset, gap) {
  if (arms.length <= 2) return gap
  for (const arm of arms) {
    const sin = dx * arm.dz - dz * arm.dx
    const cos = dx * arm.dx + dz * arm.dz
    if (sin * offset <= 0 || cos <= 0 || Math.abs(sin) < 0.01) continue
    const reach = (arm.road.width / 2 + Math.abs(offset) * cos) / Math.abs(sin)
    gap = Math.max(gap, Math.min(reach, arm.road.length + arm.road.width / 2))
  }
  return gap
}

function crosswalk(mesh, p, arms, y) {
  const first = arms[0]
  let opposite,
    best = 0.999
  for (const arm of arms.slice(1)) {
    const dot = first.dx * arm.dx + first.dz * arm.dz
    if (dot < best) {
      best = dot
      opposite = arm
    }
  }
  // Bisect the bend using unit vectors so a short arm gets equal weight.
  const x = first.dx - (opposite?.dx ?? 0)
  const z = first.dz - (opposite?.dz ?? 0)
  const length = Math.hypot(x, z)
  const dx = x / length,
    dz = z / length
  const width = Math.min(first.road.width, opposite?.road.width ?? Infinity)
  const stripes = Math.max(1, Math.floor((width - 0.3) / 1.1))
  for (let i = 0; i < stripes; i++) {
    const k = (i - (stripes - 1) / 2) * 1.1
    mesh.strip(p.x - dz * k, p.z + dx * k, dx, dz, y + 0.05, 3.1, 0.58, 0xfffdf6)
  }
}

// Meet the next stair at the angle bisector. On a tight curve the inside
// edge of each tread is much shorter than its outside edge.
function windingStairs(mesh, boxes, seg, nearby, addPier) {
  const { a, b, width, length, yA, yB } = seg
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  const radius = width / 2
  function end(p, sign) {
    const links = nearby.filter((r) => r !== seg && (r.a.id === p.id || r.b.id === p.id))
    const next = links.length === 1 && links[0].winding && links[0]
    let m = 0
    if (next) {
      const q = next.a.id === p.id ? next.b : next.a
      const x = (sign * (q.x - p.x)) / next.length,
        z = (sign * (q.z - p.z)) / next.length
      m = (dz * x - dx * z) / Math.max(0.01, 1 + dx * x + dz * z)
      const limit = (0.45 * Math.min(length, next.length)) / radius
      m = Math.max(-limit, Math.min(limit, m))
    }
    return {
      m,
      open: p.junction || (links.length > 0 && !next),
      terminal: !p.junction && !links.length,
    }
  }
  const start = end(a, -1),
    finish = end(b, 1)
  const point = (t, offset, y) => {
    const d = t * length + offset * (start.m + (finish.m - start.m) * t)
    return [a.x + dx * d - dz * offset, y, a.z + dz * d + dx * offset]
  }
  const level = (t) => yA + 0.12 + (yB - yA) * t
  const stone = 0xf2ead7,
    edge = 0x9daebe,
    rail = 0x376078
  const count = Math.max(1, Math.ceil((yB - yA) / 0.17))
  for (let i = 0; i < count; i++) {
    const t = i / count,
      u = (i + 1) / count
    const y = level(u),
      low = level(t)
    const left = point(t, -radius, y),
      right = point(t, radius, y)
    const farLeft = point(u, -radius, y),
      farRight = point(u, radius, y)
    mesh.quad(left, right, farRight, farLeft, stone)
    if (y > low) {
      mesh.quad(left, point(t, -radius, low), point(t, radius, low), right, 0x7791a0)
      const lip = t + Math.min(0.18 / count, 0.09 / length)
      mesh.quad(left, right, point(lip, radius, y + 0.01), point(lip, -radius, y + 0.01), 0xb5bcb7)
    }
    mesh.quad(right, point(t, radius, low - 0.28), point(u, radius, y - 0.28), farRight, edge)
    mesh.quad(point(t, -radius, low - 0.28), left, farLeft, point(u, -radius, y - 0.28), edge)
  }
  mesh.quad(
    point(0, radius, level(0) - 0.28),
    point(0, -radius, level(0) - 0.28),
    point(1, -radius, level(1) - 0.28),
    point(1, radius, level(1) - 0.28),
    edge,
  )
  const bar = (p, q, h) => {
    const len = Math.hypot(q[0] - p[0], q[2] - p[2])
    if (len < 0.01) return
    mesh.prism(
      { x: p[0], z: p[2] },
      { x: q[0], z: q[2] },
      (q[0] - p[0]) / len,
      (q[2] - p[2]) / len,
      0,
      0.13,
      p[1] + h,
      q[1] + h,
      p[1] + h - 0.12,
      q[1] + h - 0.12,
      stone,
      rail,
      rail,
    )
  }
  const from = start.open ? Math.min(0.45, radius / length) : 0
  const to = finish.open ? Math.max(0.55, 1 - radius / length) : 1
  for (const side of [-1, 1]) {
    const off = side * (radius - 0.07)
    const p = point(from, off, level(from)),
      q = point(to, off, level(to))
    bar(p, q, 1.05)
    bar(p, q, 0.55)
    const posts = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 1.6))
    for (let i = 0; i <= posts; i++) {
      const t = from + ((to - from) * i) / posts
      const [x, y, z] = point(t, off, level(t))
      box(boxes, x, y, z, 0.11, 1, 0.11, rail)
    }
  }
  if (!seg.steps)
    for (const [p, t, join] of [
      [a, 0, start],
      [b, 1, finish],
    ]) {
      if (!join.terminal) continue
      const l = point(t, -radius, level(t)),
        r = point(t, radius, level(t))
      bar(l, r, 1.05)
      bar(l, r, 0.55)
      const face = [l, r, point(t, radius, level(t) - 0.28), point(t, -radius, level(t) - 0.28)]
      if (!t) face.reverse()
      mesh.quad(...face, edge)
      addPier(p.x, p.z, dx, dz, Math.atan2(dz, dx), width, level(t) - 0.28, false, seg.way)
    }
}

// Stair spans always run uphill. The deck can be mapped in either direction.
function footbridge(mesh, boxes, seg, addPier, nearby) {
  if (seg.winding) return windingStairs(mesh, boxes, seg, nearby, addPier)
  const { a, b, length, width, way } = seg
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  const angle = Math.atan2(dz, dx)
  const at = (d) => ({ x: a.x + d * dx, z: a.z + d * dz })
  const block = (d, offset, y, l, h, w, color) =>
    box(boxes, a.x + d * dx - offset * dz, y, a.z + d * dz + offset * dx, l, h, w, color, angle)
  const rise = seg.yB - seg.yA
  const y = (d) => seg.yA + 0.2 + rise * (d / length)
  const teal = 0x237889,
    trim = 0xf0f5ef,
    yellow = 0xffbd36
  const slab = (start, end, offset, w, top, bottom, color, side) =>
    mesh.prism(
      at(start),
      at(end),
      dx,
      dz,
      offset,
      w,
      y(start) + top,
      y(end) + top,
      y(start) + bottom,
      y(end) + bottom,
      color,
      side,
      0x788b98,
    )
  slab(0, length, 0, width, rise && seg.steps ? -0.12 : 0, -0.48, 0xe6e4da, 0xb1bfc4)
  if (rise && seg.steps) {
    const count = Math.ceil(rise / 0.18)
    const run = length / count
    for (let i = 0; i < count; i++) {
      const d = (i + 0.5) * run
      block(d, 0, y(d) - 0.28, run, 0.28, width - 0.2, i && i < count - 1 ? 0xe2e5e4 : yellow)
    }
    if (!seg.yA) {
      block(-0.9, 0, 0.04, 1.8, 0.15, width + 0.3, 0xede6d6)
      block(-0.55, 0, 0.19, 0.35, 0.025, width - 0.45, yellow)
    }
  }
  // Leave openings toward each connected span, including stairs that turn
  // at right angles to the end of the deck.
  const opening = (p, ux, uz) =>
    p.junction &&
    nearby.some((r) => {
      if (!r.footbridge || r.stationAccess !== seg.stationAccess || r === seg) return false
      const q = r.a.id === p.id ? r.b : r.b.id === p.id ? r.a : null
      return q && ux * (q.x - p.x) + uz * (q.z - p.z) > 0.5 * r.length
    })
  const capA = !seg.steps && a.stairLevel && !opening(a, -dx, -dz)
  const capB = !seg.steps && b.stairLevel && !opening(b, dx, dz)
  for (const side of [-1, 1]) {
    const off = side * (width / 2 - 0.09)
    const start = opening(a, -side * dz, side * dx) ? width / 2 : capA ? -width / 2 : 0
    const end = length - (opening(b, -side * dz, side * dx) ? width / 2 : capB ? -width / 2 : 0)
    if (end <= start) continue
    slab(start, end, off, 0.18, 0.06, -0.32, trim, teal)
    slab(start, end, off, 0.15, 1.1, 0.96, teal, teal)
    slab(start, end, off, 0.08, 0.55, 0.47, trim, trim)
    const posts = Math.ceil((end - start) / 1.8)
    for (let i = 0; i <= posts; i++) {
      const d = start + ((end - start) * i) / posts
      block(d, off, y(d), 0.11, 1, 0.11, teal)
    }
  }
  if (!seg.steps && !seg.stationAccess) {
    for (const [p, d, cap, sign] of [
      [a, 0, capA, -1],
      [b, length, capB, 1],
    ]) {
      if (!p.stairLevel) continue
      block(d, 0, y(d) - 0.48, width, 0.48, width, 0xe6e4da)
      if (cap) {
        const edge = d + sign * (width / 2 - 0.09)
        block(edge, 0, y(d) + 0.96, 0.15, 0.14, width, teal)
        block(edge, 0, y(d) + 0.47, 0.08, 0.08, width, trim)
        for (const side of [-1, 1])
          block(edge, side * (width / 2 - 0.09), y(d), 0.11, 1, 0.11, teal)
      }
      addPier(p.x, p.z, dx, dz, angle, width, y(d) - 0.48, false, way, 1.2)
    }
  } else if (!rise && (seg.steps || b.junction)) {
    const p = b.junction ? b : at(length / 2)
    addPier(p.x, p.z, dx, dz, angle, width, y(0) - 0.48, false, way, 1.2)
  }
  if (a.door) {
    block(0.12, 0, y(0), 0.32, 2.7, width, 0x253e51)
    for (const side of [-1, 1]) block(0.5, side * 1.32, y(0), 1.2, 2.8, 0.22, trim)
    block(0.9, 0, y(0) + 2.65, 2.6, 0.38, width + 0.9, teal)
    block(2.2, 0, y(0) + 2.65, 0.08, 0.12, width + 0.9, yellow)
  }
}

// Reserve pavement for the sign, both bus doors and passengers. The
// platform can move a few metres when aligned with the rendered curb.
function nearBusStop(x, z, stops) {
  return stops.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < 81)
}

export function streets(
  roads,
  {
    approaches = [],
    nearby = roads,
    water = [],
    shores,
    bounds,
    shapes = [],
    trees = [],
    stopClearances = [],
  } = {},
) {
  const mesh = new Mesh(),
    boxes = []
  const joints = streetJoints(nearby)
  const landings = nearby.filter((r) => r.winding && !r.steps)
  const clearances = nearby.filter((r) => isBridgeSegment(r) || r.rail).concat(approaches)
  const lowerRoads = nearby.filter((r) => !r.water && r.base > 0 && !r.level && !isBridgeSegment(r))
  const placedPiers = []

  function roundEnd(p, y, width, color) {
    const ring = Array.from({ length: 8 }, (_, i) => ({
      x: p.x + (Math.sin((i * Math.PI) / 4) * width) / 2,
      z: p.z + (Math.cos((i * Math.PI) / 4) * width) / 2,
    }))
    mesh.polygon(ring, y, color)
    return ring
  }

  function ribbon(a, b, dx, dz, yA, yB, width, color) {
    mesh.slopedStrip(a, b, dx, dz, yA, yB, 0, width, color)
    roundEnd(a, yA, width, color)
    roundEnd(b, yB, width, color)
  }

  function deckJoint(p, width, topY, botY, topColor, sideColor) {
    const ring = roundEnd(p, topY, width, topColor)
    if (topY > botY + 0.02) {
      for (let i = 0; i < 8; i++) {
        const u = ring[i],
          v = ring[(i + 1) % 8]
        mesh.quad([u.x, topY, u.z], [u.x, botY, u.z], [v.x, botY, v.z], [v.x, topY, v.z], sideColor)
      }
    }
  }

  // A round cap at a crest sticks out over the descending ramp. Join only
  // the outside of a bend, once, using the same owner as the road markings.
  function bridgeJoint(seg, p, y, bottom, asphalt) {
    const arms = joints.get(p.id)
    if (arms[0].road !== seg || arms.length < 2) return
    if (arms.length > 2) {
      deckJoint(p, deckWidth(seg), y - 0.04, bottom, 0xe5e3dc, 0xc2c8d0)
      roundEnd(p, y, seg.width, asphalt)
      return
    }
    let [a, b] = arms
    const cross = a.dx * b.dz - a.dz * b.dx
    if (Math.abs(cross) < 1e-6) return
    if (cross < 0) [a, b] = [b, a]
    const edge = (arm, offset, h) => [p.x + arm.dz * offset, h, p.z - arm.dx * offset]
    const top = y - 0.04
    const left = edge(a, deckWidth(a.road) / 2, top)
    const right = edge(b, -deckWidth(b.road) / 2, top)
    mesh.tri([p.x, top, p.z], left, right, 0xe5e3dc)
    mesh.quad(left, [left[0], bottom, left[2]], [right[0], bottom, right[2]], right, 0xc2c8d0)
    mesh.tri([p.x, y, p.z], edge(a, a.road.width / 2, y), edge(b, -b.road.width / 2, y), asphalt)
  }

  function addPier(px, pz, dx, dz, angle, deckW, botY, base, way, margin = 1.8) {
    if (botY <= 1.1) return
    if (placedPiers.some((p) => p.way === way && Math.hypot(p.x - px, p.z - pz) < 20)) return
    const capH = base ? Math.min(0.65, botY * 0.3) : Math.min(0.4, botY * 0.3)
    const colH = botY - capH
    if (colH <= 0.4) return
    const offsets = base && deckW >= 10 ? [-deckW * 0.27, deckW * 0.27] : [0]
    const colPositions = offsets.map((off) => [px - dz * off, pz + dx * off])
    // Skip piers that would stand inside a lower drivable road.
    if (colPositions.some(([cx, cz]) => nearSegments(cx, cz, lowerRoads, margin))) return
    placedPiers.push({ x: px, z: pz, way })
    box(boxes, px, colH, pz, base ? 1.2 : 0.75, capH, Math.max(1.2, deckW - 0.8), 0xc2c8d0, angle)
    const colSize = base ? 1.3 : 0.65
    for (const [cx, cz] of colPositions) {
      box(boxes, cx, 0, cz, colSize, colH, colSize, 0xb0b8c2, angle)
      box(boxes, cx, 0, cz, colSize + 0.42, Math.min(0.55, colH), colSize + 0.42, 0x8f99a6, angle)
    }
  }

  for (const seg of roads) {
    const { a, b, width, base, major, way, lanes, length: len, one, level, water } = seg
    const dx = (b.x - a.x) / len,
      dz = (b.z - a.z) / len
    if (level < 0) {
      if (seg.yA === 0) tunnelPortal(mesh, boxes, a, dx, dz, width, len)
      if (seg.yB === 0) tunnelPortal(mesh, boxes, b, -dx, -dz, width, len)
      continue
    }
    if (seg.enclosedWalk) continue
    if (seg.suspension) drawSuspension(seg, mesh, (...args) => box(boxes, ...args))
    if (seg.dragonStart != null && !seg.mappedDragon)
      drawDragon(seg, (...args) => box(boxes, ...args))
    const angle = Math.atan2(dz, dx)
    const elevatedSeg = isBridgeSegment(seg)
    // Different asphalt colors must not share a depth at merges and bends.
    const baseY = water ? 0.07 : !base ? 0.12 : major || elevatedSeg ? 0.2 : 0.16
    const yA = baseY + (seg.yA ?? (level || 0) * levelHeight)
    const yB = baseY + (seg.yB ?? (level || 0) * levelHeight)
    const yAt = (dist) => yA + ((yB - yA) * dist) / len

    if (seg.rail) {
      const tracks = seg.tracks || 1
      const deckW = elevatedSeg ? width + 1.4 : width
      const thickness = 0.95
      if (elevatedSeg) {
        const botA = yA - thickness <= 0.85 ? 0.04 : yA - thickness
        const botB = yB - thickness <= 0.85 ? 0.04 : yB - thickness
        mesh.prism(
          a,
          b,
          dx,
          dz,
          0,
          deckW,
          yA,
          yB,
          botA,
          botB,
          0xdfe4e7,
          0xbcc4cd,
          0x7c8591,
        )
        if (Math.abs(yB - yA) < 0.05) {
          deckJoint(a, deckW, yA, botA, 0xdfe4e7, 0xbcc4cd)
          deckJoint(b, deckW, yB, botB, 0xdfe4e7, 0xbcc4cd)
        }
        const parapetW = 0.34,
          parapetH = 0.62,
          parapetOff = deckW / 2 - parapetW / 2
        const others = nearby.filter((r) => r.rail && r.way !== way && r.level === level)
        // Trains on the next track need this space.
        const blocked = (dist, off) =>
          others.some((r) => {
            const reach = r.tracks > 1 ? 4.2 : 2.6
            const x = a.x + dx * dist - dz * off,
              z = a.z + dz * dist + dx * off
            return pointToSegmentDistSq(x, z, r.a, r.b) < reach * reach
          })
        const at = (dist) => ({ x: a.x + dx * dist, z: a.z + dz * dist })
        const pieces = others.length ? Math.ceil(len / 4) : 1
        for (const side of [-1, 1])
          for (let i = 0; i < pieces; i++) {
            const from = (i * len) / pieces,
              to = ((i + 1) * len) / pieces
            if ([from, (from + to) / 2, to].some((d) => blocked(d, side * parapetOff))) continue
            mesh.prism(
              at(from),
              at(to),
              dx,
              dz,
              side * parapetOff,
              parapetW,
              yAt(from) + parapetH,
              yAt(to) + parapetH,
              yAt(from),
              yAt(to),
              0xeef0ed,
              0xd1d6db,
            )
          }
        for (let j = 4; j < len - 2; j += 27) {
          const py = yAt(j)
          if (py < 1) continue
          const px = a.x + dx * j,
            pz = a.z + dz * j
          const poleOff = [1, -1]
            .map((side) => side * (deckW / 2 - 0.22))
            .find((off) => !blocked(j, off))
          if (!poleOff) continue
          box(boxes, px - dz * poleOff, py, pz + dx * poleOff, 0.22, 4.4, 0.22, 0x98a3ae, angle)
          box(boxes, px, py + 4.25, pz, 0.12, 0.14, deckW, 0x98a3ae, angle)
        }
        if (len >= 12) {
          const start = len < 26 ? len * 0.5 : 13
          for (let j = start; j <= len - 4; j += 26) {
            const py = yAt(j)
            addPier(a.x + dx * j, a.z + dz * j, dx, dz, angle, deckW, py - thickness, true, way)
          }
        } else if (Math.abs(yB - yA) < 0.05) {
          addPier((a.x + b.x) / 2, (a.z + b.z) / 2, dx, dz, angle, deckW, yA - thickness, true, way)
        }
      }
      const ballastW = elevatedSeg ? deckW - 0.9 : width
      mesh.slopedStrip(a, b, dx, dz, yA + 0.012, yB + 0.012, 0, ballastW, 0x92979c)
      for (let j = 0.6; j < len; j += 3.2) {
        const s1 = Math.min(len, j + 0.32)
        const p0 = { x: a.x + dx * j, z: a.z + dz * j }
        const p1 = { x: a.x + dx * s1, z: a.z + dz * s1 }
        mesh.slopedStrip(
          p0,
          p1,
          dx,
          dz,
          yAt(j) + 0.024,
          yAt(s1) + 0.024,
          0,
          ballastW - 0.5,
          0x6d655c,
        )
      }
      const centers = tracks > 1 ? [-1.65, 1.65] : [0]
      for (const center of centers)
        for (const side of [-1, 1]) {
          const shift = center + side * 0.72
          mesh.slopedStrip(a, b, dx, dz, yA + 0.045, yB + 0.045, shift, 0.16, 0x3f4854)
        }
      if (elevatedSeg)
        mesh.slopedStrip(a, b, dx, dz, yA + 4.32, yB + 4.32, 0, 0.06, 0x4d5864)
      continue
    }
    if (seg.footbridge) {
      footbridge(mesh, boxes, seg, addPier, nearby)
      continue
    }
    if (!base) {
      if (water || !elevatedSeg) {
        ribbon(a, b, dx, dz, yA, yB, width, water ? 0x60c8e8 : 0xefe3ce)
        continue
      }
      const deckW = width + 0.9
      const thickness = 0.52
      const botA = yA - thickness <= 0.8 ? 0.04 : yA - thickness
      const botB = yB - thickness <= 0.8 ? 0.04 : yB - thickness
      mesh.prism(a, b, dx, dz, 0, deckW, yA, yB, botA, botB, 0xf0e9dc, 0xc2c8d0, 0x7c8591)
      if (Math.abs(yB - yA) < 0.05) {
        deckJoint(a, deckW, yA, botA, 0xf0e9dc, 0xc2c8d0)
        deckJoint(b, deckW, yB, botB, 0xf0e9dc, 0xc2c8d0)
      }
      const railOff = deckW / 2 - 0.15
      for (const side of [-1, 1]) {
        // Leave a gap on the side where a stair landing meets the sidewalk.
        const gap = (p) =>
          landings.some((r) => {
            const q = r.a.id === p.id ? r.b : r.b.id === p.id ? r.a : null
            return q && side * ((q.z - p.z) * dx - (q.x - p.x) * dz) > 0
          })
            ? Math.min(len / 2, 1)
            : 0
        const from = gap(a),
          to = len - gap(b)
        if (to <= from) continue
        mesh.prism(
          { x: a.x + dx * from, z: a.z + dz * from },
          { x: a.x + dx * to, z: a.z + dz * to },
          dx,
          dz,
          side * railOff,
          0.24,
          yAt(from) + 0.9,
          yAt(to) + 0.9,
          yAt(from),
          yAt(to),
          0xf4f2eb,
          0xd6d9de,
        )
      }
      for (let j = Math.min(len * 0.5, 14); j < len - 4; j += 24) {
        const y = yAt(j)
        addPier(a.x + dx * j, a.z + dz * j, dx, dz, angle, deckW, y - thickness, false, way)
      }
      continue
    }

    if (elevatedSeg) {
      const deckW = deckWidth(seg)
      const thickness = major ? 1.05 : 0.9
      const deckTopA = yA - 0.04
      const deckTopB = yB - 0.04
      // Extend low ramp walls to the ground to form solid abutments.
      const botA = deckTopA - thickness <= 1.05 ? 0.04 : deckTopA - thickness
      const botB = deckTopB - thickness <= 1.05 ? 0.04 : deckTopB - thickness
      mesh.prism(
        a,
        b,
        dx,
        dz,
        0,
        deckW,
        deckTopA,
        deckTopB,
        botA,
        botB,
        0xe5e3dc,
        0xc2c8d0,
        0x7c8591,
      )
      const asphalt = major ? 0x5d6778 : 0x747e8c
      mesh.slopedStrip(a, b, dx, dz, yA, yB, 0, width, asphalt)
      bridgeJoint(seg, a, yA, botA, asphalt)
      bridgeJoint(seg, b, yB, botB, asphalt)

      const parapetH = 0.86
      const parapetOff = (deckW - parapetWidth) / 2
      for (const side of [-1, 1]) {
        mesh.prism(
          a,
          b,
          dx,
          dz,
          side * parapetOff,
          parapetWidth,
          yA + parapetH,
          yB + parapetH,
          deckTopA,
          deckTopB,
          0xf4f2eb,
          0xd6d9de,
        )
        for (let j = 5; j < len - 3; j += 10) {
          const py = yAt(j)
          if (py < 0.7) continue
          const px = a.x + dx * j - dz * (side * parapetOff)
          const pz = a.z + dz * j + dx * (side * parapetOff)
          box(boxes, px, py, pz, 0.56, 1.02, 0.56, 0xebeae3, angle)
          box(boxes, px, py + 1.02, pz, 0.6, 0.16, 0.6, 0x4c5d73, angle)
        }
      }

      // Add subtle expansion joints along flat elevated spans.
      if (Math.abs(yB - yA) < 0.05 && yA > 1.2) {
        for (let j = 12; j < len - 6; j += 24)
          mesh.strip(a.x + dx * j, a.z + dz * j, dx, dz, yA + 0.015, 0.36, width - 0.2, 0x9aa3b0)
      }

      if (len >= 12 && !seg.movable) {
        const start = len < 26 ? len * 0.5 : 13
        for (let j = start; j <= len - 4; j += 26) {
          const py = yAt(j)
          addPier(a.x + dx * j, a.z + dz * j, dx, dz, angle, deckW, py - thickness, true, way)
        }
      } else if (!seg.movable && Math.abs(yB - yA) < 0.05) {
        addPier((a.x + b.x) / 2, (a.z + b.z) / 2, dx, dz, angle, deckW, yA - thickness, true, way)
      }
    } else {
      // Walkable side streets have a path centered 0.75 m beyond each curb.
      const sidewalk = major ? 2.35 : seg.walk ? 1.5 : 0.9
      ribbon(a, b, dx, dz, 0.14, 0.14, width + 2 * sidewalk, 0xddd8c9)
      ribbon(a, b, dx, dz, yA, yB, width, major ? 0x606978 : 0x78808a)
    }

    const atA = joints.get(a.id),
      atB = joints.get(b.id)
    const from = paintGap(a, atA, seg),
      to = len - paintGap(b, atB, seg)
    const pointAt = (d) => ({ x: a.x + dx * d, z: a.z + dz * d })
    for (let k = 1; k < lanes; k++) {
      const shift = width * (k / lanes - 0.5)
      const color = !one && k * 2 === lanes && major ? 0xffde87 : 0xfff9e7
      for (let j = 2; j < len - 1; j += 6) {
        const j0 = Math.max(from, j - 1.45),
          j1 = Math.min(to, j + 1.45)
        if (j1 - j0 < 1) continue
        mesh.slopedStrip(
          pointAt(j0),
          pointAt(j1),
          dx,
          dz,
          yAt(j0) + 0.033,
          yAt(j1) + 0.033,
          shift,
          0.27,
          color,
        )
      }
    }
    for (const side of [-1, 1]) {
      const off = side * (width * 0.5 - 0.32)
      const start = edgeGap(atA, dx, dz, off, from)
      const end = len - edgeGap(atB, -dx, -dz, -off, len - to)
      if (major && end - start > 0.5)
        mesh.slopedStrip(
          pointAt(start),
          pointAt(end),
          dx,
          dz,
          yAt(start) + 0.02,
          yAt(end) + 0.02,
          off,
          0.18,
          0xeee9d9,
        )
    }
    if (hasCrosswalk(a) && atA[0].road === seg) crosswalk(mesh, a, atA, yA)
    if (hasCrosswalk(b) && atB[0].road === seg) crosswalk(mesh, b, atB, yB)
  }

  // Each tile owns the poles and trunks rooted in it, even when the road
  // midpoint is across the boundary. Only this tile has the water beneath.
  const owns = (x, z) =>
    !bounds || (x >= bounds[0] && z >= bounds[1] && x < bounds[2] && z < bounds[3])
  const wet = waterTest(water, nearby, shores)
  const lights = [],
    poles = [],
    grove = []
  for (const road of nearby) {
    if (!road.base || road.rail || road.water || road.level < 0 || road.passage) continue
    const { a, b, way, width, major, length: len } = road
    const deck = isBridgeSegment(road)
    const offset = deck ? (deckWidth(road) - parapetWidth) / 2 : width / 2 + (major ? 0.8 : 0.45)
    // Curved decks often consist entirely of short map segments. Give
    // each a candidate and space the poles across segment boundaries.
    const count = Math.max(deck ? 1 : 0, Math.round(len / (major ? 26 : 34)))
    const spacing = deck ? 18 : 10
    const dx = (b.x - a.x) / len,
      dz = (b.z - a.z) / len
    for (let i = 0; i < count; i++) {
      const dist = ((i + 0.5) * len) / count
      const side = road.dragonBridge || (way + i) % 2 ? 1 : -1
      const shift = side * offset
      const x = a.x + dx * dist - dz * shift
      const z = a.z + dz * dist + dx * shift
      if (!owns(x, z) || poles.some((p) => Math.hypot(x - p.x, z - p.z) < spacing)) continue
      // Water, trees and roads below a bridge do not obstruct its parapet.
      if (
        !deck &&
        (nearBusStop(x, z, stopClearances) ||
          wet(x, z, 0.4) ||
          nearSegments(x, z, clearances, 5.5) ||
          nearSegments(x, z, lowerRoads, 0.4) ||
          shapes.some(({ path }) => inside(x, z, path)) ||
          trees.some((p) => Math.hypot(x - p.x, z - p.z) < 3))
      )
        continue
      const start = road.yA ?? (road.level || 0) * levelHeight
      const slope = ((road.yB ?? start) - start) / len
      streetlight(boxes, lights, x, z, dx, dz, side, start + slope * dist, Math.atan(slope))
      poles.push({ x, z })
    }
  }
  for (const { a, b, way, width, major, length: len } of lowerRoads) {
    const dx = (b.x - a.x) / len,
      dz = (b.z - a.z) / len
    const r = rng(way + Math.round(a.x * 100))
    for (const side of [-1, 1]) {
      for (let j = 5 + r() * 4; j < len - 4; j += 9 + r() * 6) {
        if (r() > (major ? 0.87 : 0.48)) continue
        const shift = side * (width / 2 + (major ? 2.4 : 1.8))
        const tx = a.x + dx * j - dz * shift
        const tz = a.z + dz * j + dx * shift
        // Keep spacing independent of which candidates this tile accepts.
        const style = treeStyle(r)
        if (
          !owns(tx, tz) ||
          nearBusStop(tx, tz, stopClearances) ||
          wet(tx, tz, style.radius) ||
          nearSegments(tx, tz, clearances, 5.5) ||
          nearSegments(tx, tz, lowerRoads, 1.6) ||
          poles.some((p) => Math.hypot(tx - p.x, tz - p.z) < 3)
        )
          continue
        grove.push({ x: tx, z: tz, style })
      }
    }
  }
  return {
    surface: mesh.pack(),
    ...packBoxes(boxes, grove),
    streetlights: new Float32Array(lights),
  }
}

// Size a sign board from its text. A long name uses two lines when the wall is narrow.
export function signLayout(name, lineHeight, maxWidth, maxHeight) {
  // Thai vowel and tone marks sit above or below a letter and add no width.
  const widthOf = (text) => lineHeight * (text.replace(/\p{M}/gu, '').length * 0.36 + 0.6)
  let lines = [name]
  let height = lineHeight
  if (widthOf(name) > maxWidth && lineHeight * 1.7 <= maxHeight) {
    const spaces = [...name.matchAll(/\s+/g)].map((m) => m.index)
    const middle = name.length / 2
    spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))
    if (spaces.length) {
      // Drop a separator such as a dash at the line break.
      lines = [
        name.slice(0, spaces[0]).replace(/\s*[-–|,]$/, ''),
        name.slice(spaces[0]).replace(/^\s+([-–|]\s+)?/, ''),
      ]
      height = lineHeight * 1.7
    }
  }
  const width = Math.min(maxWidth, Math.max(2.2, ...lines.map(widthOf)))
  return { lines, width, height }
}

export function scenery({
  shapes,
  trees,
  roads = [],
  water = [],
  shores,
  ground = [],
  approaches = [],
  nearby = roads,
  rails = [],
  stations = [],
  stopClearances = [],
}) {
  const solid = new Mesh(),
    facades = {
      facade: new Mesh(),
      glass: new Mesh(),
      ribbon: new Mesh(),
      industrial: new Mesh(),
    },
    boxes = [],
    grove = [],
    buildings = []
  // Each clipped triangle is convex. Reverse winding for the upward face.
  function fill(polygon, y, color) {
    const vertices = polygon.map(([x, z]) => [x, y, z])
    for (let i = 2; i < vertices.length; i++) {
      const a = vertices[0],
        b = vertices[i],
        c = vertices[i - 1]
      // Clipping through a vertex can leave a zero-area triangle.
      if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 1e-7)
        solid.tri(a, b, c, color)
    }
  }
  for (const polygon of water) fill(polygon, waterGround.y, waterGround.color)
  for (const { polygon, style } of ground) fill(polygon, style.y, style.color)
  const clearances = roads.filter((r) => isBridgeSegment(r) || r.rail).concat(approaches)
  const streetsAtGrade = nearby.filter((r) => r.base && !r.level && !isBridgeSegment(r))
  const wet = waterTest(water, nearby, shores)
  for (const p of trees) {
    const style = treeStyle(rng(p.id))
    if (
      nearBusStop(p.x, p.z, stopClearances) ||
      wet(p.x, p.z, style.radius) ||
      nearSegments(p.x, p.z, clearances, 4)
    )
      continue
    grove.push({ x: p.x, z: p.z, style })
  }

  // Sample a fixed grid in projected coordinates. Clipped pieces share one
  // candidate per cell, even on distant tiles and after independent rebuilds.
  if (ground.some(({ style }) => style.trees)) {
    const cover = new Map()
    for (const { polygon, style } of ground) {
      const path = polygon.map(([x, z]) => ({ x, z }))
      const xs = polygon.map((p) => p[0]),
        zs = polygon.map((p) => p[1])
      const maxX = Math.max(...xs),
        maxZ = Math.max(...zs)
      for (let u = Math.floor(Math.min(...xs) / 10) * 10; u < maxX; u += 10)
        for (let v = Math.floor(Math.min(...zs) / 10) * 10; v < maxZ; v += 10) {
          const key = u + ',' + v
          if (cover.get(key)?.style.y >= style.y) continue
          const seed = Math.imul(u, 73856093) ^ Math.imul(v, 19349663)
          const random = rng(seed)
          const x = u + random() * 10,
            z = v + random() * 10
          if (inside(x, z, path)) cover.set(key, { x, z, style, seed })
        }
    }
    for (const { x, z, style, seed } of cover.values()) {
      if (!style.trees) continue
      const treeType = treeStyle(rng(seed))
      if (
        nearBusStop(x, z, stopClearances) ||
        wet(x, z, treeType.radius) ||
        nearSegments(x, z, clearances, 4) ||
        nearSegments(x, z, streetsAtGrade, 1.6)
      )
        continue
      grove.push({ x, z, style: treeType })
    }
  }
  const outlines = []
  const parts = []
  let footprint = 0
  for (const shape of shapes) {
    const { id, path, tags: t } = shape
    const isPart = !!(t['building:part'] && t['building:part'] !== 'no')
    const pts = path.map((p) => ({ x: p.x, z: p.z }))
    const signedArea = ShapeUtils.area(pts.map((p) => new Vector2(p.x, p.z)))
    if (Math.abs(signedArea) < (isSculpture(t) ? 0.01 : 3)) continue
    if (signedArea < 0) pts.reverse()
    if (isSculpture(t) || t['bridge:support'] === 'pier') {
      const min = parseHeight(t.min_height) || 0
      let top = parseHeight(t.height)
      const pier = t['bridge:support'] === 'pier'
      if (pier) {
        for (const r of nearby) {
          if (r.base && r.bridge && pointToSegmentDistSq(shape.x, shape.z, r.a, r.b) < r.width ** 2)
            top = Math.min(top, Math.max(r.yA, r.yB))
        }
      }
      if (top > min) {
        const color =
          parseOsmColor(t.colour || t['building:colour']) ?? (pier ? 0xb0b8c2 : 0xb59972)
        solid.polygon(pts, top, color)
        if (min) solid.polygonDown(pts, min, color)
        for (const [i, a] of pts.entries()) {
          const b = pts[(i + 1) % pts.length]
          solid.quad([a.x, min, a.z], [a.x, top, a.z], [b.x, top, b.z], [b.x, min, b.z], color)
        }
        continue
      }
    }
    if (shape.gate) {
      const h = parseHeight(t.height) || Math.max(6, Math.min(24, shape.gate.width * 0.64))
      const stone = parseOsmColor(t['building:colour']) ?? 0xf2eadc
      const piers = drawGate(shape.gate, h, stone, (...args) => box(boxes, ...args))
      buildings.push({ path: pts, h, piers, uses: [], size: 0 })
      footprint += Math.abs(signedArea)
      continue
    }
    const random = rng(id)
    const estimated = estimateFloors(
      placeCategory(t),
      buildingKind(t),
      Math.abs(signedArea),
      random,
    )
    const floors = parseInt(t['building:levels'])
    const height = parseHeight(t.height)
    const h = Math.min(
      260,
      Math.max(
        2,
        height && (!floors || height > floors * 2) ? height : (floors || estimated) * 3.4,
      ),
    )
    const minHeightTag = parseHeight(t.min_height)
    const minLevels = parseFloat(t['building:min_level'])
    const minH = Math.max(
      0,
      Math.min(h - 1, minHeightTag > 0 ? minHeightTag : minLevels > 0 ? minLevels * 3.4 : 0),
    )
    const entry = {
      id,
      path: pts,
      tags: t,
      elevatedEntrance: shape.elevatedEntrance,
      x: shape.x,
      z: shape.z,
      area: Math.abs(signedArea),
      h,
      minH,
      maxH: h,
      floors,
      isPart,
      hasParts: false,
      shops: shape.shops || [],
      campus: shape.campus,
      fixed: height > 0,
    }
    if (isPart) parts.push(entry)
    else outlines.push(entry)
  }

  const pavedRoads = nearby.filter((r) => r.base)
  const decks = pavedRoads.filter((r) => r.bridge && (r.passage || r.deckWidth))
  for (const part of parts) {
    let parent = null
    for (const outline of outlines) {
      if (inside(part.x, part.z, outline.path) && (!parent || outline.area < parent.area))
        parent = outline
    }
    if (parent) {
      // A roof starting at the top of a mapped bridge abutment still
      // needs the wall below it. The roadway will cut its own opening.
      if (!(parent.fixed && part.minH >= parent.h && nearSegments(parent.x, parent.z, decks, 0)))
        parent.hasParts = true
      if (part.h > parent.maxH) parent.maxH = part.h
      part.parent = parent
    }
  }

  const isStation = (t) => placeCategory(t) === 'station'
  // Only cut road openings where the map identifies a building passage
  // or models the bridge itself as part of the building.
  const routes = rails.concat(decks)
  for (const entry of [...outlines.filter((o) => !o.hasParts), ...parts]) {
    const halls = passageHalls(entry, routes)
    if (!halls.length) continue
    // A mapped upper storey over a rail passage already has clearance.
    // Carry it on columns without changing its height or adding platforms.
    if (halls.at(-1).top === entry.minH) {
      addHall(entry, halls.at(-1), false, [entry])
      continue
    }
    const station = isStation(entry.tags) || isStation(entry.parent?.tags || {})
    const roof = halls.at(-1).top + 2
    // An estimated height can be wrong. A mapped height stays.
    if (
      !entry.fixed &&
      (station || entry.h < roof) &&
      halls.some((h) => h.tracks.some((r) => r.rail))
    )
      entry.h = entry.maxH = roof
    const pieces = []
    let floor = entry.minH
    for (const { bottom, top } of [...halls, { bottom: entry.h }]) {
      if (bottom - floor >= 1) pieces.push({ minH: floor, h: bottom })
      floor = Math.max(floor, top)
    }
    const parent = entry.parent || entry
    if (entry.isPart) parts.splice(parts.indexOf(entry), 1)
    entry.hasParts = true
    for (const { minH, h } of pieces) {
      const last = h === entry.h
      // The top of a lower piece is the floor of the hall.
      const floorTags = { 'roof:shape': 'flat', 'roof:colour': '#b7babb' }
      const tags = last ? entry.tags : { ...entry.tags, ...floorTags }
      parts.push({ ...entry, tags, minH, h, maxH: h, floors: 0, isPart: true, parent, hasParts: false })
    }
    parent.maxH = Math.max(parent === entry ? 0 : parent.maxH, ...pieces.map((p) => p.h))
    for (const hall of halls) addHall(entry, hall, station, pieces)
  }

  // Columns carry the storeys above, and platforms run beside the tracks.
  function addHall({ path }, { bottom, top, tracks }, station, pieces) {
    const foot = Math.max(0, pieces.findLast((p) => p.h <= bottom + 0.01)?.h ?? 0)
    if (pieces.some((p) => p.minH >= top - 0.01))
      path.forEach((a, i) => {
        const b = path[(i + 1) % path.length]
        const length = Math.hypot(b.x - a.x, b.z - a.z)
        const angle = Math.atan2(b.z - a.z, b.x - a.x)
        if (length < 1) return
        const count = Math.max(1, Math.round(length / 9))
        box(boxes, (a.x + b.x) / 2, top, (a.z + b.z) / 2, length, 0.85, 0.8, 0x77899b, angle)
        for (let k = 0; k < count; k++) {
          const d = (k * length) / count + 0.4
          // Stay inside the wall.
          const x = a.x + Math.cos(angle) * d - Math.sin(angle) * 0.4,
            z = a.z + Math.sin(angle) * d + Math.cos(angle) * 0.4
          if (
            !inside(x, z, path) ||
            nearSegments(x, z, rails, 0.7) ||
            nearSegments(x, z, pavedRoads, 0.7)
          )
            continue
          box(boxes, x, foot, z, 1, top - foot, 1, 0xe4e7e6, angle)
        }
      })
    if (!station) return
    for (const r of tracks) {
      if (!r.trains) continue
      const dx = (r.b.x - r.a.x) / r.length,
        dz = (r.b.z - r.a.z) / r.length
      const count = Math.ceil(r.length / 4)
      const step = r.length / count
      const edge = r.tracks > 1 ? 3.3 : 1.65
      const wide = 3.2
      for (const side of [-1, 1])
        for (let i = 0; i < count; i++) {
          const d = (i + 0.5) * step
          const at = (along, off) => ({
            x: r.a.x + dx * along - dz * off * side,
            z: r.a.z + dz * along + dx * off * side,
          })
          const p = at(d, edge + wide / 2)
          const corners = [d - step / 2, d + step / 2].flatMap((along) => [
            at(along, edge + 0.05),
            at(along, edge + wide),
          ])
          if (!corners.every((c) => inside(c.x, c.z, path))) continue
          const others = tracks.filter((o) => o.way !== r.way)
          if ([p, ...corners].some((c) => nearSegments(c.x, c.z, others, -0.6))) continue
          const y = r.yA + ((r.yB - r.yA) * d) / r.length
          const angle = Math.atan2(dz, dx)
          const base = Math.max(0, y - 0.9)
          box(boxes, p.x, base, p.z, step + 0.1, y + 1.1 - base, wide, 0xd9d5cb, angle)
          const line = at(d, edge + 0.35)
          box(boxes, line.x, y + 1.1, line.z, step + 0.1, 0.03, 0.3, 0xffc434, angle)
        }
    }
  }

  const named = [...outlines, ...parts.filter((p) => !p.parent || !p.parent.tags.name)].filter(
    (entry) => entry.tags.name || entry.tags['name:en'],
  )
  // Mapped names come before added names, and large buildings before small ones.
  if (named.length > maxSigns)
    named.sort(
      (a, b) =>
        isStation(b.tags) - isStation(a.tags) ||
        !!a.tags[addedNameTag] - !!b.tags[addedNameTag] ||
        b.area - a.area ||
        a.id - b.id,
    )
  for (const p of stations) {
    if (outlines.some((o) => o.h > 2.5 && inside(p.x, p.z, o.path))) continue
    box(boxes, p.x, 0, p.z, 0.3, 4.2, 0.3, 0x5c6a77)
    box(boxes, p.x, 0.45, p.z, 0.5, 0.25, 0.5, 0x8f99a3)
    box(boxes, p.x, 4, p.z, 2.6, 0.95, 0.32, 0x2f7d8c)
    box(boxes, p.x, 4.95, p.z, 2.8, 0.16, 0.42, 0xf1f5f5)
  }

  function addRoof(path, cx, cz, wallTop, h, roofShape, angle, across, roof, wall) {
    const roofH = h - wallTop
    if (roofShape === 'pyramidal' || roofShape === 'cone') {
      if (!inside(cx, cz, path)) return false
      for (let i = 0; i < path.length; i++) {
        const a = path[i],
          b = path[(i + 1) % path.length]
        solid.tri([a.x, wallTop, a.z], [cx, h, cz], [b.x, wallTop, b.z], roof)
      }
      return true
    }
    if (roofShape === 'dome' || roofShape === 'onion' || roofShape === 'half-dome') {
      if (!inside(cx, cz, path)) return false
      const scaleRing = (k, y) =>
        path.map((p) => ({ x: p.x + (cx - p.x) * k, y, z: p.z + (cz - p.z) * k }))
      const r1 = scaleRing(0.35, wallTop + roofH * 0.56)
      const r2 = scaleRing(0.72, wallTop + roofH * 0.88)
      for (let i = 0; i < path.length; i++) {
        const j = (i + 1) % path.length
        const a = path[i],
          b = path[j]
        solid.quad(
          [a.x, wallTop, a.z],
          [r1[i].x, r1[i].y, r1[i].z],
          [r1[j].x, r1[j].y, r1[j].z],
          [b.x, wallTop, b.z],
          roof,
        )
        solid.quad(
          [r1[i].x, r1[i].y, r1[i].z],
          [r2[i].x, r2[i].y, r2[i].z],
          [r2[j].x, r2[j].y, r2[j].z],
          [r1[j].x, r1[j].y, r1[j].z],
          roof,
        )
        solid.tri([r2[i].x, r2[i].y, r2[i].z], [cx, h, cz], [r2[j].x, r2[j].y, r2[j].z], roof)
      }
      return true
    }
    if (roofShape === 'mansard') {
      if (!inside(cx, cz, path)) return false
      const inset = path.map((p) => ({ x: p.x + (cx - p.x) * 0.25, z: p.z + (cz - p.z) * 0.25 }))
      for (let i = 0; i < path.length; i++) {
        const j = (i + 1) % path.length
        const a = path[i],
          b = path[j]
        solid.quad(
          [a.x, wallTop, a.z],
          [inset[i].x, h, inset[i].z],
          [inset[j].x, h, inset[j].z],
          [b.x, wallTop, b.z],
          roof,
        )
      }
      solid.polygon(inset, h, roof)
      return true
    }
    if (['gabled', 'hipped', 'gambrel', 'round'].includes(roofShape)) {
      if (path.length === 4) {
        const rAngle = angle + (across ? Math.PI / 2 : 0)
        const rdx = Math.cos(rAngle),
          rdz = Math.sin(rAngle)
        const px = -rdz,
          pz = rdx
        const proj = path.map((p) => ({
          u: (p.x - cx) * rdx + (p.z - cz) * rdz,
          v: (p.x - cx) * px + (p.z - cz) * pz,
        }))
        const us = proj.map((p) => p.u),
          vs = proj.map((p) => p.v)
        const uMin = Math.min(...us),
          uMax = Math.max(...us)
        const vMin = Math.min(...vs),
          vMax = Math.max(...vs)
        const vMid = (vMin + vMax) / 2
        const hipped = roofShape === 'hipped'
        const inset = hipped ? Math.min((uMax - uMin) * 0.32, (vMax - vMin) * 0.45) : 0
        const worldPt = (u, v) => [cx + rdx * u + px * v, h, cz + rdz * u + pz * v]
        const clampU = (u) => Math.max(uMin + inset, Math.min(uMax - inset, u))
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4
          const a = path[i],
            b = path[j]
          const sa = proj[i].v - vMid,
            sb = proj[j].v - vMid
          if (sa * sb < -0.01) {
            const endU = clampU((proj[i].u + proj[j].u) / 2)
            solid.tri(
              [a.x, wallTop, a.z],
              worldPt(endU, vMid),
              [b.x, wallTop, b.z],
              hipped ? roof : wall,
            )
          } else {
            solid.quad(
              [a.x, wallTop, a.z],
              worldPt(clampU(proj[i].u), vMid),
              worldPt(clampU(proj[j].u), vMid),
              [b.x, wallTop, b.z],
              roof,
            )
          }
        }
        return true
      }
      if (!inside(cx, cz, path)) return false
      const inset = path.map((p) => ({ x: p.x + (cx - p.x) * 0.62, z: p.z + (cz - p.z) * 0.62 }))
      for (let i = 0; i < path.length; i++) {
        const j = (i + 1) % path.length
        const a = path[i],
          b = path[j]
        solid.quad(
          [a.x, wallTop, a.z],
          [inset[i].x, h, inset[i].z],
          [inset[j].x, h, inset[j].z],
          [b.x, wallTop, b.z],
          roof,
        )
      }
      solid.polygon(inset, h, roof)
      return true
    }
    return false
  }

  const boxed = outlines.map((entry) => {
    const xs = entry.path.map((p) => p.x),
      zs = entry.path.map((p) => p.z)
    return {
      entry,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    }
  })

  // A wall is hidden when a neighbor that is higher than `y` touches it. `u` is the
  // distance from the wall center.
  function hiddenWall(body, wall, u, y) {
    const x = wall.x + wall.ux * u + wall.ox * 0.8,
      z = wall.z + wall.uz * u + wall.oz * 0.8
    return boxed.some(
      ({ entry, minX, maxX, minZ, maxZ }) =>
        entry !== (body.parent || body) &&
        entry.maxH > y &&
        x >= minX &&
        x <= maxX &&
        z >= minZ &&
        z <= maxZ &&
        inside(x, z, entry.path),
    )
  }

  // Score each wall by the street it faces. A lower score is better. A main road wins
  // over a lane that is a little closer. Without a street, longer walls are better.
  function streetWalls(entry) {
    if (entry.walls) return entry.walls
    const { path } = entry
    const found = []
    for (let i = 0; i < path.length; i++) {
      const a = path[i],
        b = path[(i + 1) % path.length],
        length = Math.hypot(b.x - a.x, b.z - a.z)
      if (length < 2.4) continue
      const ux = (b.x - a.x) / length,
        uz = (b.z - a.z) / length
      const wall = { a, b, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, ux, uz, ox: uz, oz: -ux, length }
      let score = 1e6 - length
      for (const road of streetsAtGrade) {
        // Skip far roads and roads behind the wall.
        const mx = (road.a.x + road.b.x) / 2 - wall.x,
          mz = (road.a.z + road.b.z) / 2 - wall.z
        if (Math.hypot(mx, mz) > 90) continue
        const front = Math.max(
          (road.a.x - wall.x) * wall.ox + (road.a.z - wall.z) * wall.oz,
          (road.b.x - wall.x) * wall.ox + (road.b.z - wall.z) * wall.oz,
        )
        if (front <= 0) continue
        const d = Math.sqrt(pointToSegmentDistSq(wall.x, wall.z, road.a, road.b))
        // Prefer walls that face the street over side walls at the same distance.
        const facing = Math.abs(ux * (road.b.x - road.a.x) + uz * (road.b.z - road.a.z))
        const roadLength = Math.hypot(road.b.x - road.a.x, road.b.z - road.a.z) || 1
        const gain = road.major && d < 60 ? mainRoadGain : 0
        score = Math.min(score, d + 12 * (1 - facing / roadLength) - gain)
      }
      found.push({ ...wall, score })
    }
    entry.walls = found.sort((v, w) => v.score - w.score)
    return entry.walls
  }

  // Use the best wall that no neighbor covers at the given height.
  function streetWall(entry, y = 3) {
    const found = streetWalls(entry)
    return found.find((wall) => !hiddenWall(entry, wall, 0, y)) || found[0]
  }

  // Leave the middle of the wall for the door. Prefer the curb, with a
  // spot beside the building for courtyards and streets without car access.
  const bins = []
  const stairs = nearby.filter((r) => r.steps)
  const clearForBin = ({ x, z }) =>
    !nearSegments(x, z, streetsAtGrade, 0.65) &&
    !nearSegments(x, z, stairs, 1.1) &&
    !wet(x, z, 0.6) &&
    !bins.some((b) => Math.hypot(b.x - x, b.z - z) < 1.3) &&
    !boxed.some(
      ({ minX, maxX, minZ, maxZ, entry }) =>
        x >= minX && x <= maxX && z >= minZ && z <= maxZ && inside(x, z, entry.path),
    )
  function binPosition(entry) {
    let fallback
    for (const wall of streetWalls(entry)) {
      const { ux, uz, ox, oz, length } = wall
      for (const u of [length * 0.26, -length * 0.26, 0]) {
        if (hiddenWall(entry, wall, u, 0.5)) continue
        const x = wall.x + u * ux,
          z = wall.z + u * uz
        const spot = (d) => ({ x: x + d * ox, z: z + d * oz, angle: Math.atan2(oz, ox), y: 0 })
        const nearWall = spot(1)
        if (!clearForBin(nearWall)) continue
        fallback ??= nearWall
        for (const road of streetsAtGrade) {
          if (!(road.modes & 1) || road.highway || road.yA || road.yB) continue
          const { a, b, width, length } = road
          const dx = (b.x - a.x) / length,
            dz = (b.z - a.z) / length
          const facing = dx * oz - dz * ox
          if (Math.abs(facing) < 0.7) continue
          const toRoad = ((a.z - z) * dx - (a.x - x) * dz) / facing
          const d = toRoad - (width / 2 + 1.65) / Math.abs(facing)
          if (toRoad < 0 || d > 12) continue
          const curb = spot(Math.max(1, d))
          const along = (curb.x - a.x) * dx + (curb.z - a.z) * dz
          if (along < 0 || along > length || !clearForBin(curb)) continue
          if (
            boxed.some(
              ({ entry: other }) =>
                other !== entry && inside((x + curb.x) / 2, (z + curb.z) / 2, other.path),
            )
          )
            continue
          return { ...curb, way: road.way }
        }
      }
    }
    if (fallback) return fallback
    // On a continuous terrace a corner can be the only opening.
    for (const radius of [0.85, 1.6, 3, 5, 8, 12])
      for (const p of entry.path)
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4
          const bin = {
            x: p.x + radius * Math.cos(angle),
            z: p.z + radius * Math.sin(angle),
            angle,
            y: 0,
          }
          if (clearForBin(bin)) return bin
        }
  }

  // Keep the space of a sign or an awning. `u` is the distance from the wall center.
  function reserve(wall, u, width, y, height) {
    wall.taken ??= []
    wall.taken.push({ from: u - width / 2, to: u + width / 2, y, top: y + height })
  }

  // Find the free space on a wall that is nearest to `u`.
  function freeSpace(wall, u, width, y, height) {
    const limit = (wall.length - width) / 2 - 0.1
    if (limit < 0) return null
    const gap = 0.3
    const taken = (wall.taken || []).filter((t) => t.y < y + height && t.top > y)
    const wanted = Math.max(-limit, Math.min(limit, u))
    return [wanted, ...taken.flatMap((t) => [t.from - gap - width / 2, t.to + gap + width / 2])]
      .filter(
        (c) =>
          Math.abs(c) <= limit &&
          taken.every((t) => c + width / 2 <= t.from - 0.2 || c - width / 2 >= t.to + 0.2),
      )
      .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0]
  }

  // A building drawn as parts uses the walls of its parts.
  function wallBodies(entry) {
    if (!entry.hasParts) return [entry]
    const own = parts.filter((p) => p.parent === entry)
    const grounded = own.filter((p) => p.minH <= 0.2)
    return grounded.length ? grounded : own
  }

  function addFront(entry, category, wallTop) {
    const { h, minH } = entry
    const design = placeDesigns[category]
    if (!design?.accent || design.front === 'none' || minH > 0.2 || wallTop < 3.4) return
    const wall = streetWall(entry)
    if (!wall) return
    const angle = Math.atan2(wall.uz, wall.ux)
    const put = (y, out, width, height, depth, color) =>
      box(
        boxes,
        wall.x + wall.ox * out,
        y,
        wall.z + wall.oz * out,
        width,
        height,
        depth,
        color,
        angle,
      )
    const width = Math.min(wall.length * 0.92, 18)
    if (design.front === 'awning') {
      reserve(wall, 0, width, 2.35, 0.38)
      put(2.55, 0.6, width, 0.18, 1.2, design.accent)
      put(2.35, 1.14, width, 0.24, 0.12, 0xfff4e2)
    } else if (design.front === 'entrance') {
      const canopy = Math.min(width, 5)
      put(2.6, 0.7, canopy, 0.24, 1.4, design.accent)
    }
    if (design.front === 'awning' || design.front === 'band')
      put(2.85, 0.12, width, Math.min(0.7, wallTop - 2.9), 0.24, design.accent)
    if (design.front === 'cross' && wallTop >= 5) {
      const size = Math.min(2.4, wall.length * 0.5)
      const y = Math.min(wallTop, h) - 0.7 - size
      reserve(wall, 0, size, y, size)
      put(y, 0.1, size, size, 0.2, 0xffffff)
      put(y + size * 0.4, 0.2, size * 0.7, size * 0.2, 0.2, design.accent)
      put(y + size * 0.15, 0.2, size * 0.2, size * 0.7, 0.2, design.accent)
    }
  }

  function hang(wall, u, { lines, width, height }, y, name, kind) {
    const out = 0.2
    reserve(wall, u, width, y, height)
    return {
      name,
      lines,
      x: wall.x + wall.ux * u + wall.ox * out,
      y,
      z: wall.z + wall.uz * u + wall.oz * out,
      width,
      height,
      depth: 0.36,
      angle: Math.atan2(wall.uz, wall.ux),
      kind,
    }
  }

  // Mount the name on the street wall: over the shopfront, or below the roof of a
  // large building. The view shows two adjacent walls, so a large building can repeat
  // its name on the opposite side.
  function nameSign(entry, opposite = false) {
    const raw = (entry.tags.name || entry.tags['name:en'] || '').trim()
    if (!raw) return null
    const name = raw.length > 36 ? raw.slice(0, 35).trimEnd() + '…' : raw
    const category = placeCategory(entry.tags)
    const front = placeDesigns[category]?.front
    const storefront = front === 'awning' || front === 'band'
    // A hospital has its cross near the roof, so its name stays low.
    const canBeHigh = (body) =>
      body.minH > 0.2 || (!storefront && front !== 'cross' && body.wallTop >= 12)
    const isHigh = (body, wall) => body.minH > 0.2 || (canBeHigh(body) && wall.length >= 8)
    const signHeight = (body) => (canBeHigh(body) ? body.wallTop - 2 : 3)
    let wall = null,
      body = null
    for (const candidate of wallBodies(entry)) {
      if (!opposite) {
        const found = streetWall(candidate, signHeight(candidate))
        if (!found || (wall && found.score >= wall.score)) continue
        wall = found
        body = candidate
        continue
      }
      const first = entry.nameWall
      if (!first?.high) return null
      for (const found of streetWalls(candidate)) {
        if (found.ox * first.ox + found.oz * first.oz > -0.7) continue
        if (found.length < 8 || (wall && found.length <= wall.length)) continue
        if (!isHigh(candidate, found)) continue
        if (hiddenWall(candidate, found, 0, signHeight(candidate))) continue
        wall = found
        body = candidate
      }
    }
    if (!wall) return null
    const { wallTop, minH } = body
    const high = isHigh(body, wall)
    if (!opposite) entry.nameWall = { ox: wall.ox, oz: wall.oz, high }
    const room = wallTop - minH - 0.6
    const lineHeight = Math.min(high ? 2.2 : 1.5, Math.max(0.7, room * 0.4))
    const maxWidth = Math.min(wall.length * 0.92, high ? 20 : 14)
    const layout = signLayout(name, lineHeight, maxWidth, room)
    const top = wallTop - 0.6
    const y = high ? top - layout.height : Math.max(minH, Math.min(2.95, top - layout.height))
    // A narrow shopfront has a board across its full width.
    if (storefront && wall.length <= 9) layout.width = maxWidth
    return hang(wall, 0, layout, y, name, signKind(category))
  }

  // Hang a shop sign at street level, on the wall near the shop that faces a street.
  function shopSign(entry, shop) {
    const spots = []
    for (const body of wallBodies(entry)) {
      if (body.minH > 0.2 || body.wallTop < 3.8) continue
      for (const wall of streetWalls(body)) {
        const cost =
          Math.sqrt(pointToSegmentDistSq(shop.x, shop.z, wall.a, wall.b)) +
          Math.min(100, wall.score)
        spots.push({ body, wall, cost })
      }
    }
    spots.sort((a, b) => a.cost - b.cost)
    for (const { body, wall, cost } of spots) {
      if (cost > spots[0].cost + 20) break
      const top = body.wallTop - 0.5
      const lineHeight = 1.15
      const layout = signLayout(
        shop.name,
        lineHeight,
        Math.min(wall.length * 0.92, 7),
        Math.max(lineHeight, top - 2.95),
      )
      const y = Math.min(2.95, top - layout.height)
      const wanted = (shop.x - wall.x) * wall.ux + (shop.z - wall.z) * wall.uz
      const u = freeSpace(wall, wanted, layout.width, y, layout.height)
      if (u == null || hiddenWall(body, wall, u, y)) continue
      return hang(wall, u, layout, y, shop.name, shop.kind)
    }
    return null
  }

  function renderBuilding(entry) {
    const { id, path, x, z, area, h, minH, floors, isPart, parent } = entry
    const pt = parent?.tags || {}
    const t = {
      ...entry.tags,
      ...inheritPlace(entry.tags, parent?.tags),
      building: entry.tags.building || pt.building,
      'building:colour': entry.tags['building:colour'] || pt['building:colour'],
      'building:material': entry.tags['building:material'] || pt['building:material'],
      'roof:colour': entry.tags['roof:colour'] || pt['roof:colour'],
    }
    const random = rng(id)
    const levels = Math.max(1, Math.min(80, floors || Math.round(h / 3.4)))
    let longest = 0,
      angle = 0
    for (let i = 0; i < path.length; i++) {
      const a = path[i],
        b = path[(i + 1) % path.length],
        len = Math.hypot(b.x - a.x, b.z - a.z)
      if (len > longest) {
        longest = len
        angle = Math.atan2(b.z - a.z, b.x - a.x)
      }
    }
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    const px = -dz,
      pz = dx
    let uMin = Infinity,
      uMax = -Infinity,
      vMin = Infinity,
      vMax = -Infinity
    for (const p of path) {
      const u = (p.x - x) * dx + (p.z - z) * dz
      const v = (p.x - x) * px + (p.z - z) * pz
      if (u < uMin) uMin = u
      if (u > uMax) uMax = u
      if (v < vMin) vMin = v
      if (v > vMax) vMax = v
    }
    const shortSide = Math.min(uMax - uMin, vMax - vMin)
    const { style, wall, roof, cornice, roofShape, tower, kind, category } = classifyBuilding(
      t,
      h,
      levels,
      random,
      {
        id,
        area,
        levels,
        frontage: shortSide,
        aspect: Math.max(uMax - uMin, vMax - vMin) / Math.max(0.1, shortSide),
      },
    )
    const explicitRoofH =
      parseHeight(t['roof:height']) ||
      (parseFloat(t['roof:levels']) > 0 ? parseFloat(t['roof:levels']) * 2.8 : 0)
    const wantsRoof = roofShape && roofShape !== 'flat' && (h - minH >= 3.4 || explicitRoofH > 0)
    const defaultRoofH = Math.min(
      roofShape === 'dome' || roofShape === 'onion' ? 7 : 5.5,
      Math.max(1.8, shortSide * (roofShape === 'pyramidal' || roofShape === 'dome' ? 0.36 : 0.26)),
    )
    const roofH = wantsRoof
      ? explicitRoofH > 0
        ? Math.min(h - minH, Math.max(0.5, explicitRoofH))
        : Math.min(Math.max(0.8, h - minH - 1.6), Math.max(0.8, defaultRoofH))
      : 0
    const wallTop = h - roofH
    const skillion = wantsRoof && roofShape === 'skillion'
    const vSpan = Math.max(0.01, vMax - vMin)
    const vertexTop = (p) =>
      skillion ? wallTop + roofH * (((p.x - x) * px + (p.z - z) * pz - vMin) / vSpan) : wallTop

    const wallLevels = Math.max(1, Math.min(80, Math.round((wallTop - minH) / 3.4)))
    const facadeMesh = facades[style] || facades.facade
    const bayWidth =
      style === 'glass'
        ? 3.1
        : style === 'ribbon'
          ? 3.4
          : style === 'industrial'
            ? 4.4
            : tower
              ? 3.25
              : 3.8
    const openStructure = kind === 'roof' || kind === 'carport'

    if (minH > 0.2) solid.polygonDown(path, minH, 0x8f98a3)

    let slopedRoof = false
    if (skillion) {
      solid.polygonY(
        path.map((p) => ({ x: p.x, y: vertexTop(p), z: p.z })),
        roof,
      )
      slopedRoof = true
    } else if (wantsRoof) {
      slopedRoof = addRoof(
        path,
        x,
        z,
        wallTop,
        h,
        roofShape,
        angle,
        t['roof:orientation'] === 'across',
        roof,
        wall,
      )
    }
    const effectiveWallTop = slopedRoof ? wallTop : h
    entry.wallTop = effectiveWallTop

    if (effectiveWallTop - minH > 0.05 || skillion) {
      for (let i = 0; i < path.length; i++) {
        const a = path[i],
          b = path[(i + 1) % path.length],
          len = Math.hypot(b.x - a.x, b.z - a.z)
        const topA = skillion ? vertexTop(a) : effectiveWallTop
        const topB = skillion ? vertexTop(b) : effectiveWallTop
        const hasWindows = len > 2.5 && effectiveWallTop - minH > 3 && !openStructure
        const m = hasWindows ? facadeMesh : solid
        m.quad([a.x, minH, a.z], [a.x, topA, a.z], [b.x, topB, b.z], [b.x, minH, b.z], wall)
        if (hasWindows) {
          const n = Math.max(1, Math.round(len / bayWidth))
          m.uv.push(0, 0, 0, wallLevels, n, wallLevels, n, 0)
        }
        // Parapet and projecting cornice follow flat-roofed outlines.
        if (!slopedRoof && len > 1)
          box(
            boxes,
            (a.x + b.x) / 2,
            effectiveWallTop - 0.42,
            (a.z + b.z) / 2,
            len + 0.36,
            0.85,
            0.62,
            cornice,
            Math.atan2(b.z - a.z, b.x - a.x),
          )
      }
    }

    if (!openStructure) addFront(entry, category, effectiveWallTop)

    if (!slopedRoof) {
      solid.polygon(path, h, roof)
      const isHighestPart = !isPart || !parent || h >= parent.maxH - 0.5
      if (isHighestPart && !openStructure && !t.bridge && inside(x, z, path) && area > 42) {
        const s = Math.min(6, Math.sqrt(area) * 0.32)
        box(boxes, x, h, z, s * 1.25, 1.65, s, style === 'glass' ? 0xcfdbe6 : 0xf1eadb, angle)
        box(boxes, x, h + 1.65, z, s * 1.31, 0.35, s + 0.23, roof, angle)
        if (s > 3) {
          box(boxes, x, h + 2, z, 1.9, 1.25, 1.7, 0x91a8b3, angle)
          box(boxes, x, h + 3.25, z, 2, 0.25, 1.8, 0xe5eeee, angle)
          for (let i = 0; i < Math.min(4, Math.floor(longest / 7)); i++) {
            const u = (i - 1.5) * 3.3,
              v = s * 0.5 + 2.3
            const px2 = x + dx * u - dz * v,
              pz2 = z + dz * u + dx * v
            if (!inside(px2, pz2, path) || !inside(px2 - dz * 2, pz2 + dx * 2, path)) continue
            box(boxes, px2, h, pz2, 2.65, 1.12, 2.6, 0xe9e6d5, angle)
            box(boxes, px2, h + 1.12, pz2, 1.65, 0.15, 1.6, 0x748999, angle)
          }
          if (tower && random() > 0.35) {
            box(boxes, x + dx * 2, h + 2, z + dz * 2, 0.4, 5, 0.4, 0xfff2dd)
            box(boxes, x + dx * 2, h + 7, z + dz * 2, 0.4, 1, 0.4, 0xff715b)
          }
        }
      }
    }
  }

  for (const outline of outlines) {
    footprint += outline.area
    const { path, maxH: h, area, shops, campus } = outline
    const { needsBin, ...use } = buildingUses(outline.tags, { area, h, shops, campus })
    if (outline.elevatedEntrance) use.uses = []
    buildings.push({ path, h, ...use })
    const bin = needsBin && binPosition(outline)
    if (bin) bins.push(bin)
    if (!outline.hasParts) renderBuilding(outline)
  }
  for (const part of parts) if (!part.hasParts) renderBuilding(part)

  const signs = []
  const seenSigns = new Set()
  function show(sign) {
    if (!sign) return
    const key = [sign.name, Math.round(sign.x), Math.round(sign.z)].join('|')
    if (seenSigns.has(key)) return
    seenSigns.add(key)
    signs.push(sign)
    const { background, trim } = signPalette(sign.kind)
    const { x, y, z, width, height, depth, angle } = sign
    box(boxes, x, y, z, width, height, depth, parseInt(background.slice(1), 16), angle)
    // A wider, thinner board behind the panel makes the frame.
    box(boxes, x, y - 0.1, z, width + 0.2, height + 0.2, depth - 0.1, trim, angle)
  }
  const signed = named.filter((entry) => entry.area >= 30 || isStation(entry.tags))
  // Every building gets one name before a large building gets its second one.
  for (const opposite of [false, true])
    for (const entry of signed) if (signs.length < maxSigns) show(nameSign(entry, opposite))

  const shops = outlines
    .filter((entry) => !['roof', 'carport'].includes(buildingKind(entry.tags)))
    .flatMap((entry) => entry.shops.map((shop, order) => ({ entry, shop, order })))
    .sort((a, b) => a.shop.rank - b.shop.rank || a.order - b.order || a.entry.id - b.entry.id)
  const names = signs.length
  for (const { entry, shop } of shops)
    if (signs.length < names + maxShopSigns) show(shopSign(entry, shop))

  return {
    surface: solid.pack(),
    facade: facades.facade.pack(),
    glass: facades.glass.pack(),
    ribbon: facades.ribbon.pack(),
    industrial: facades.industrial.pack(),
    ...packBoxes(boxes, grove),
    buildings,
    bins,
    signs,
    footprint,
  }
}

export function pinHeight(tiles, x, z) {
  let height = 0
  for (const t of tiles)
    for (const b of t.detail.buildings) if (b.h > height && inside(x, z, b.path)) height = b.h
  return height
}
