import {
  ShapeUtils,
  Vector2,
  BufferGeometry,
  BufferAttribute,
  ColorManagement,
  Color,
  SRGBColorSpace,
} from 'three'
import { rng } from './map.js'

const colorTable = Uint8Array.from({ length: 256 }, (_, i) =>
  Math.round(255 * ColorManagement.colorSpaceToWorking(new Color(i / 255, 0, 0), SRGBColorSpace).r),
)

const roofs = [
  0xff9260, 0xf47654, 0x71bec7, 0x91aecc, 0x95b5ca, 0xffcf83, 0x9cb9c8, 0xf7ba97, 0x71afbf,
]
const walls = [0xffefd5, 0xffe5b5, 0xffbc90, 0xffefd8, 0xe3ecec, 0xffdbb5, 0xf9f5e7, 0xc4dce5]
const greens = [0x74c958, 0x98d84f, 0x4fbc72, 0x6ac765, 0xafda52, 0x43b578]
const pick = (r, list) => list[Math.floor(r() * list.length)]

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
  polygon(path, y, color) {
    const offset = this.positions.length / 3
    for (const p of path) this.vertex(p.x, y, p.z, color)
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
function tree(boxes, x, z, r) {
  const s = 0.64 + r() * 0.65,
    c = pick(r, greens)
  box(boxes, x, 0, z, 0.8 * s, 3.6 * s, 0.8 * s, 0x9c7355)
  box(boxes, x, 2.2 * s, z, 4.6 * s, 3.7 * s, 4.3 * s, c)
  box(boxes, x - 0.3 * s, 5.9 * s, z, 3.3 * s, 1.3 * s, 3.2 * s, c)
  box(boxes, x + 1.8 * s, 2.9 * s, z + 0.6 * s, 2.1 * s, 2.3 * s, 2.6 * s, c)
}

export function streets(roads) {
  const mesh = new Mesh(),
    boxes = []
  function ribbon(a, b, dx, dz, y, len, width, color) {
    mesh.strip((a.x + b.x) / 2, (a.z + b.z) / 2, dx, dz, y, len, width, color)
    for (const p of [a, b]) {
      const ring = Array.from({ length: 8 }, (_, i) => ({
        x: p.x + (Math.sin((i * Math.PI) / 4) * width) / 2,
        z: p.z + (Math.cos((i * Math.PI) / 4) * width) / 2,
      }))
      mesh.polygon(ring, y, color)
    }
  }
  for (const { a, b, width, base, major, way, lanes, length: len, one, level, water } of roads) {
    const dx = (b.x - a.x) / len,
      dz = (b.z - a.z) / len,
      y = 0.2 + level * 0.55
    const r = rng(way + Math.round(a.x * 100))
    if (!base) {
      ribbon(a, b, dx, dz, water ? 0.07 : 0.12, len, water ? 5 : width, water ? 0x68c8e5 : 0xefe3ce)
      continue
    }
    ribbon(a, b, dx, dz, y - 0.06, len, width + (major ? 4.7 : 1.8), 0xddd8c9)
    ribbon(a, b, dx, dz, y, len, width, major ? 0x606978 : 0x78808a)
    for (let k = 1; k < lanes; k++) {
      const shift = width * (k / lanes - 0.5)
      const color = !one && k * 2 === lanes && major ? 0xffde87 : 0xfff9e7
      for (let j = 2; j < len - 1; j += 6)
        mesh.strip(
          a.x + dx * j - dz * shift,
          a.z + dz * j + dx * shift,
          dx,
          dz,
          y + 0.033,
          2.9,
          0.27,
          color,
        )
    }
    for (const side of [-1, 1]) {
      const off = side * (width * 0.5 - 0.32)
      if (major)
        mesh.strip(
          (a.x + b.x) / 2 - dz * off,
          (a.z + b.z) / 2 + dx * off,
          dx,
          dz,
          y + 0.02,
          len,
          0.18,
          0xeee9d9,
        )
      if (level) continue
      for (let j = 5 + r() * 4; j < len - 4; j += 9 + r() * 6) {
        if (r() > (major ? 0.87 : 0.48)) continue
        const shift = side * (width / 2 + (major ? 2.4 : 1.8))
        tree(boxes, a.x + dx * j - dz * shift, a.z + dz * j + dx * shift, r)
      }
    }
    for (const p of [a, b])
      if (p.tag === 'crossing' || p.tag === 'traffic_signals') {
        for (let k = -width / 2 + 0.65; k < width / 2 - 0.4; k += 1.1)
          mesh.strip(p.x - dz * k, p.z + dx * k, dx, dz, y + 0.05, 3.1, 0.58, 0xfffdf6)
        if ((p === b || !one) && p.tag === 'traffic_signals') {
          const offset = (p === b ? 1 : -1) * (width / 2 + 0.6)
          const x = p.x - dz * offset,
            z = p.z + dx * offset
          box(boxes, x, 0, z, 0.34, 4, 0.34, 0x333d4d)
          box(boxes, x, 3.4, z, 0.8, 1.9, 0.8, 0x263042)
        }
      }
  }
  return { surface: mesh.pack(), boxes: new Float32Array(boxes) }
}

function inside(x, z, path) {
  let hit = false
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const a = path[i],
      b = path[j]
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) hit = !hit
  }
  return hit
}
export function scenery({ shapes, trees }) {
  const solid = new Mesh(),
    facade = new Mesh(),
    boxes = [],
    buildings = []
  for (const p of trees) tree(boxes, p.x, p.z, rng(p.id))
  for (const { id, path, tags: t, x, z } of shapes) {
    const random = rng(id)
    if (!t.building || t.building === 'no') {
      const water = t.natural === 'water' || t.leisure === 'swimming_pool' || t.waterway
      const green =
        ['park', 'garden', 'pitch', 'playground'].includes(t.leisure) ||
        ['grass', 'forest', 'meadow', 'recreation_ground', 'flowerbed'].includes(t.landuse) ||
        ['scrub', 'wood', 'grassland'].includes(t.natural)
      if (water) solid.polygon(path, 0.06, 0x60c8e8)
      else if (green) {
        solid.polygon(path, 0.035, t.leisure === 'pitch' ? 0x7dcb8f : 0x9bd96c)
        if (t.leisure === 'pitch') continue
        const xs = path.map((p) => p.x),
          zs = path.map((p) => p.z)
        const x1 = Math.max(-1200, Math.min(...xs)),
          z1 = Math.max(-1200, Math.min(...zs))
        const x2 = Math.min(1200, Math.max(...xs)),
          z2 = Math.min(1200, Math.max(...zs))
        for (let u = x1; u < x2; u += 10)
          for (let v = z1; v < z2; v += 10) {
            const tx = u + random() * 9,
              tz = v + random() * 9
            if (inside(tx, tz, path)) tree(boxes, tx, tz, random)
          }
      } else if (t.amenity === 'parking' || t.highway) solid.polygon(path, 0.08, 0xd4d4c6)
      continue
    }
    const area = ShapeUtils.area(path.map((p) => new Vector2(p.x, p.z)))
    if (Math.abs(area) < 3) continue
    if (area < 0) path.reverse()
    const tower = ['apartments', 'office', 'commercial', 'hotel'].includes(t.building)
    const estimated =
      (tower ? 6 : Math.abs(area) > 450 ? 4 : 2) + Math.floor(random() * (tower ? 6 : 3))
    const floors = parseInt(t['building:levels'])
    const height = parseFloat(t.height)
    const h = Math.min(
      220,
      Math.max(
        2,
        height && (!floors || height > floors * 2) ? height : (floors || estimated) * 3.4,
      ),
    )
    const levels = Math.max(1, Math.min(60, floors || Math.round(h / 3.4)))
    const wall = pick(random, walls),
      roof = tower ? pick(random, [0xabbdcc, 0x88bdc2, 0xe5d8c7]) : pick(random, roofs)
    buildings.push({ path: path.map(({ x, z }) => ({ x, z })), h })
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
      const windows = len > 2.5 && h > 3 && t.building !== 'roof'
      const m = windows ? facade : solid
      m.quad([a.x, 0, a.z], [a.x, h, a.z], [b.x, h, b.z], [b.x, 0, b.z], wall)
      if (windows) {
        const n = Math.max(1, Math.round(len / (tower ? 3.25 : 3.8)))
        m.uv.push(0, 0, 0, levels, n, levels, n, 0)
      }
      // Parapet and projecting cornice follow the mapped outline.
      if (len > 1)
        box(
          boxes,
          (a.x + b.x) / 2,
          h - 0.42,
          (a.z + b.z) / 2,
          len + 0.36,
          0.85,
          0.62,
          0xfff3dd,
          Math.atan2(b.z - a.z, b.x - a.x),
        )
    }
    solid.polygon(path, h, roof)
    if (inside(x, z, path) && Math.abs(area) > 42) {
      const s = Math.min(6, Math.sqrt(Math.abs(area)) * 0.32)
      box(boxes, x, h, z, s * 1.25, 1.65, s, 0xf1eadb, angle)
      box(boxes, x, h + 1.65, z, s * 1.31, 0.35, s + 0.23, roof, angle)
      if (s > 3) {
        box(boxes, x, h + 2, z, 1.9, 1.25, 1.7, 0x91a8b3, angle)
        box(boxes, x, h + 3.25, z, 2, 0.25, 1.8, 0xe5eeee, angle)
        const dx = Math.cos(angle),
          dz = Math.sin(angle)
        for (let i = 0; i < Math.min(4, Math.floor(longest / 7)); i++) {
          const u = (i - 1.5) * 3.3,
            v = s * 0.5 + 2.3
          const px = x + dx * u - dz * v,
            pz = z + dz * u + dx * v
          if (!inside(px, pz, path) || !inside(px - dz * 2, pz + dx * 2, path)) continue
          box(boxes, px, h, pz, 2.65, 1.12, 2.6, 0xe9e6d5, angle)
          box(boxes, px, h + 1.12, pz, 1.65, 0.15, 1.6, 0x748999, angle)
        }
        if (tower && random() > 0.35) {
          box(boxes, x + dx * 2, h + 2, z + dz * 2, 0.4, 5, 0.4, 0xfff2dd)
          box(boxes, x + dx * 2, h + 7, z + dz * 2, 0.4, 1, 0.4, 0xff715b)
        }
      }
    }
  }
  return { surface: solid.pack(), facade: facade.pack(), boxes: new Float32Array(boxes), buildings }
}

export function pinHeight(tiles, x, z) {
  let height = 0
  for (const t of tiles)
    for (const b of t.detail.buildings) if (b.h > height && inside(x, z, b.path)) height = b.h
  return height
}
