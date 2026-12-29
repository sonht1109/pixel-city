import * as T from 'three'
import { loadingGround } from './ground.js'
import { boundary, panLimit, rng, size } from './map.js'
import { atmosphere, blendAtmosphere, defaultLook } from './atmosphere.js'
import { Precipitation, surfaceUniforms, weatherproof } from './effects.js'
import { Fireworks } from './fireworks.js'
import { DragonShow } from './dragon-show.js'
import { FireworksFestival } from './grandstand.js'
import { LanternFestival } from './lanterns.js'
import { holidayTree, treeMaterial } from './holiday-trees.js'
import { maxTrainCars } from './metro.js'
import {
  barrier,
  busShelter,
  dog,
  maxBoxes,
  pedestrian,
  trafficLight,
  train,
  vehicle,
} from './models.js'
import { collector } from './collection.js'
import { sanitationWorker, trashBin } from './sanitation.js'
import { signPalette } from './places.js'

const cube = new T.BoxGeometry()
const pose = new T.Object3D(),
  tint = new T.Color()
function makeTexture(maxAnisotropy, draw, size = 128) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  draw((x, y, w, h, color) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  })
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(0.25, 0.25)
  tex.colorSpace = T.SRGBColorSpace
  tex.magFilter = T.NearestFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.anisotropy = Math.min(8, maxAnisotropy)
  return tex
}

function windows(maxAnisotropy = 4) {
  return makeTexture(maxAnisotropy, (fill) => {
    fill(0, 0, 128, 128, '#ffffff')
    const glass = ['#7fb7df', '#88bfe6', '#ffd685', '#6e94ba', '#8ec7ee', '#9bd1f2']
    const shine = ['#b7dff7', '#c4e4fa', '#ffebb8', '#9ec0df', '#c6e8fc', '#d5effd']
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 32,
        y = Math.floor(i / 4) * 32
      // Floor slab band and subtle shadow beneath cornice.
      fill(x, y + 28, 32, 4, '#e6e1db')
      fill(x, y + 27, 32, 1, '#f4f1ec')
      // Outer frame and recessed pane.
      fill(x + 5, y + 4, 22, 20, '#4f647a')
      fill(x + 7, y + 6, 18, 16, glass[i % glass.length])
      // Upper sky reflection and lower sill depth.
      fill(x + 7, y + 6, 18, 5, shine[i % shine.length])
      fill(x + 7, y + 19, 18, 3, '#587896')
      // Center mullion and crossbar.
      fill(x + 15, y + 6, 2, 16, '#566d84')
      fill(x + 7, y + 13, 18, 1, '#5e7992')
      // Projecting window sill.
      fill(x + 4, y + 24, 24, 2, '#cdd5da')
      fill(x + 4, y + 26, 24, 1, '#b4bec5')
    }
  })
}

function curtainWall(maxAnisotropy = 4) {
  return makeTexture(maxAnisotropy, (fill) => {
    fill(0, 0, 128, 128, '#4f657a')
    const panes = ['#9cd0ed', '#8ec3e4', '#a7d7f2', '#82b6da', '#b3dff5', '#95c9e8']
    const glint = ['#d8f1fc', '#ccebfa', '#e6f6ff', '#bfe4f7', '#ffeec2', '#d2eefb']
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 32,
        y = Math.floor(i / 4) * 32
      // Dark metallic floor spandrel and thin transom.
      fill(x, y + 25, 32, 7, '#5a6e82')
      fill(x, y + 24, 32, 1, '#8ca5bc')
      fill(x, y + 31, 32, 1, '#3f5266')
      // Twin full-height curtain wall glass bays.
      for (const b of [0, 1]) {
        const bx = x + 2 + b * 15
        const idx = (i * 2 + b) % panes.length
        fill(bx, y + 2, 13, 22, panes[idx])
        fill(bx, y + 2, 13, 5, glint[idx])
        // Diagonal sky reflection step.
        fill(bx + 2, y + 7, 5, 4, glint[(idx + 1) % glint.length])
        fill(bx + 6, y + 11, 5, 4, glint[(idx + 1) % glint.length])
        fill(bx, y + 21, 13, 3, '#6f9ec2')
      }
      // Vertical aluminum mullion highlight.
      fill(x + 15, y, 2, 32, '#7d92a6')
      fill(x, y, 2, 32, '#475c70')
    }
  })
}

function ribbedFacade(maxAnisotropy = 4) {
  return makeTexture(maxAnisotropy, (fill) => {
    fill(0, 0, 128, 128, '#ffffff')
    const glass = ['#6998be', '#76a6cc', '#5f8db3', '#82b1d4', '#ffd78c', '#6e9ec4']
    const shine = ['#a7d1ee', '#b5dcf5', '#96c2e3', '#c2e3f8', '#ffebb8', '#add5f0']
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 32,
        y = Math.floor(i / 4) * 32
      // Horizontal floor spandrel and shadow ledge.
      fill(x, y + 24, 32, 8, '#f0ede7')
      fill(x, y + 24, 32, 2, '#d3d0c9')
      fill(x, y + 30, 32, 2, '#dcd8d0')
      // Vertical architectural piers frame twin deep-set windows.
      fill(x, y, 4, 32, '#ffffff')
      fill(x + 4, y, 1, 24, '#c8c4bc')
      fill(x + 28, y, 4, 32, '#f5f2ec')
      fill(x + 27, y, 1, 24, '#c8c4bc')
      fill(x + 14, y, 4, 24, '#fbf9f5')
      // Left and right recessed window bays.
      for (const [bx, k] of [
        [x + 5, 0],
        [x + 18, 1],
      ]) {
        const idx = (i + k) % glass.length
        fill(bx, y + 2, 9, 21, '#43586e')
        fill(bx + 1, y + 4, 7, 17, glass[idx])
        fill(bx + 1, y + 4, 7, 4, shine[idx])
        fill(bx + 1, y + 18, 7, 3, '#4c6782')
      }
    }
  })
}

function industrialFacade(maxAnisotropy = 4) {
  return makeTexture(maxAnisotropy, (fill) => {
    fill(0, 0, 128, 128, '#ffffff')
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 32,
        y = Math.floor(i / 4) * 32
      // Subtle vertical corrugated cladding ribs.
      for (let rx = 0; rx < 32; rx += 4) {
        fill(x + rx, y, 2, 32, '#f4f5f6')
        fill(x + rx + 2, y, 2, 32, '#e2e5e9')
      }
      // Structural floor band.
      fill(x, y + 28, 32, 4, '#cfd5dc')
      fill(x, y + 27, 32, 1, '#bcc4cd')
      // High clerestory strip window near top of bay.
      fill(x + 3, y + 5, 26, 9, '#4c5d6e')
      fill(x + 4, y + 6, 24, 7, i % 3 === 0 ? '#9ac7e0' : '#7ba6c2')
      fill(x + 4, y + 6, 24, 2, '#c5e2f2')
      for (let mx = 10; mx < 26; mx += 6) fill(x + mx, y + 6, 1, 7, '#4c5d6e')
    }
  })
}

// Glass openings of each facade texture, in pixels of one 32 px bay.
const openings = {
  facade: [[7, 6, 18, 16]],
  glass: [
    [2, 2, 13, 22],
    [17, 2, 13, 22],
  ],
  ribbon: [
    [6, 4, 7, 17],
    [19, 4, 7, 17],
  ],
  industrial: [[4, 6, 24, 7]],
}

// Light some windows in a 16 by 16 bay pattern that lines up with the facades.
function litWindows(panes, share, seed) {
  const random = rng(seed)
  const tex = makeTexture(
    4,
    (fill) => {
      fill(0, 0, 512, 512, '#000000')
      const shades = ['#ffffff', '#ffe9c8', '#ffd9a0', '#c9d8f0']
      for (let i = 0; i < 256; i++) {
        const x = (i % 16) * 32,
          y = Math.floor(i / 16) * 32
        for (const [px, py, w, h] of panes) {
          if (random() > share) continue
          fill(x + px, y + py, w, h, shades[Math.floor(random() * shades.length)])
          // Leave a sill and sometimes a drawn blind in shadow.
          fill(x + px, y + py + h - 2, w, 2, '#5a4a38')
          if (random() < 0.35) fill(x + px, y + py, w, Math.floor(h * 0.4), '#7a6a52')
        }
      }
    },
    512,
  )
  tex.repeat.set(1 / 16, 1 / 16)
  return tex
}

// A stepped round falloff keeps the pools of light in pixel style.
function lightPool() {
  const tex = makeTexture(
    1,
    (fill) => {
      for (let i = 0; i < 256; i++) {
        const x = i % 16,
          y = Math.floor(i / 16)
        const d = Math.hypot(x - 7.5, y - 7.5) / 8
        const v = Math.max(0, Math.round(5 * (1 - d) * (1 - d * 0.4)) / 5)
        const c = Math.round(v * 255)
        fill(x, y, 1, 1, `rgb(${c},${c},${c})`)
      }
    },
    16,
  )
  tex.repeat.set(1, 1)
  return tex
}

function transform(mesh, i, x, y, z, w, h, d, angle, color, tilt = 0) {
  pose.position.set(x, y, z)
  pose.scale.set(w, h, d)
  pose.rotation.set(0, -angle, tilt)
  pose.updateMatrix()
  mesh.setMatrixAt(i, pose.matrix)
  mesh.setColorAt(i, tint.setHex(color))
}

// Pull in the top of the window band for pitched front and rear windscreens.
function cabinGeometry() {
  const geometry = new T.BoxGeometry()
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * 0.64)
  geometry.computeVertexNormals()
  return geometry
}

// Eight fabric panels share one mesh across the crowd. Each walker supplies the tint.
function umbrellaGeometry() {
  const profile = [new T.Vector2(0.5, -0.5), new T.Vector2(0.34, 0.2), new T.Vector2(0, 0.5)]
  const geometry = new T.LatheGeometry(profile, 8).toNonIndexed()
  geometry.computeVertexNormals()
  const colors = []
  const panelSize = geometry.attributes.position.count / 8
  for (let i = 0; i < 8; i++) {
    const shade = i % 2 ? 0.55 : 1
    for (let j = 0; j < panelSize; j++) colors.push(shade, shade, shade)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return geometry
}

export const PITCH_MIN = 0.42
export const PITCH_MAX = 1.42

export function clampPitch(pitch) {
  return T.MathUtils.clamp(pitch, PITCH_MIN, PITCH_MAX)
}

export function cameraBounds(w, h, scale, pitch, angle, range = panLimit, edge = boundary - 16) {
  const x = w / (2 * scale),
    z = h / (2 * scale * Math.sin(pitch))
  const c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle))
  const limit = (extent) => Math.max(0, Math.min(range, edge - extent))
  return { x: limit(x * c + z * s), z: limit(x * s + z * c) }
}

// A tile has at most 96 signs, so six columns of this width are enough.
const maxSignPixels = 640

// Fill columns from top to bottom. Some mobile GPUs reject a texture side above 4096.
export function signAtlas(signs) {
  const pad = 4,
    limit = 2048
  let x = 0,
    y = pad,
    columnWidth = 0,
    bottom = pad
  const rows = signs.map((sign) => {
    const tall = sign.lines.length > 1 ? 108 : 64
    const height = Math.round(Math.min(tall, (maxSignPixels * sign.height) / sign.width))
    if (y + height + pad > limit) {
      x += columnWidth
      y = pad
      columnWidth = 0
    }
    const wide = Math.round(height * (sign.width / sign.height))
    const width = Math.min(maxSignPixels, Math.max(64, wide))
    const row = { sign, width, height, x, y }
    columnWidth = Math.max(columnWidth, width + pad * 2)
    y += height + pad
    bottom = Math.max(bottom, y)
    return row
  })
  return { rows, width: Math.max(1, x + columnWidth), height: bottom }
}

const signFont = (size) => `${size}px VT323, monospace`

function makeSignTexture(signs, maxAnisotropy) {
  const layout = signAtlas(signs)
  const canvas = document.createElement('canvas')
  canvas.width = layout.width
  canvas.height = layout.height
  const ctx = canvas.getContext('2d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (const { sign, width, height, x, y } of layout.rows) {
    const { background, text } = signPalette(sign.kind)
    ctx.fillStyle = background
    ctx.fillRect(x, y, width, height)
    // Shade the lower edge so the panel does not look flat.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
    ctx.fillRect(x, y + height - 5, width, 5)
    const { lines } = sign
    const step = (height - 8) / lines.length
    let size = Math.round(step * 1.02)
    ctx.font = signFont(size)
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width))
    if (widest > width - 14) {
      size = Math.max(10, Math.floor((size * (width - 14)) / widest))
      ctx.font = signFont(size)
    }
    // The pixel font is thin. An outline in the same color keeps it readable from far.
    ctx.fillStyle = ctx.strokeStyle = text
    ctx.lineWidth = size / 28
    lines.forEach((line, i) => {
      const cy = y + 3 + step * (i + 0.5)
      ctx.strokeText(line, x + width / 2, cy, width - 8)
      ctx.fillText(line, x + width / 2, cy, width - 8)
    })
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.ClampToEdgeWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.anisotropy = Math.min(8, maxAnisotropy)
  return { texture, layout }
}

// Only the street side has text. The other side touches the wall.
function signGeometry(signs, layout) {
  const positions = [],
    uvs = [],
    indices = []
  signs.forEach((sign, i) => {
    const row = layout.rows[i],
      dx = Math.cos(sign.angle) * (sign.width / 2),
      dz = Math.sin(sign.angle) * (sign.width / 2),
      off = sign.depth / 2 + 0.02,
      x = sign.x + Math.sin(sign.angle) * off,
      z = sign.z - Math.cos(sign.angle) * off,
      y0 = sign.y,
      y1 = sign.y + sign.height
    const u0 = row.x / layout.width,
      u1 = (row.x + row.width) / layout.width,
      v0 = 1 - (row.y + row.height) / layout.height,
      v1 = 1 - row.y / layout.height
    const base = positions.length / 3
    positions.push(x + dx, y0, z + dz, x - dx, y0, z - dz)
    positions.push(x - dx, y1, z - dz, x + dx, y1, z + dz)
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1)
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export class View {
  constructor(canvas) {
    this.canvas = canvas
    this.detailedVehicles = true
    this.quality = 'high'
    this.orbitMode = false
    this.signGroups = new Map()
    this.scene = new T.Scene()
    this.scene.background = new T.Color(0xb5da91)
    this.render = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.render.toneMapping = T.NeutralToneMapping
    this.render.toneMappingExposure = 1.04
    this.render.shadowMap.enabled = true
    this.render.shadowMap.type = T.PCFShadowMap
    this.render.shadowMap.autoUpdate = false
    this.render.shadowMap.needsUpdate = true
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2800)
    const maxAnisotropy = this.render.capabilities.getMaxAnisotropy?.() || 4
    this.maxAnisotropy = maxAnisotropy
    if (document.fonts?.load) {
      document.fonts
        .load('48px VT323', 'Aăạđ')
        .then(() => {
          for (const group of this.signGroups.values()) {
            const old = group.material.map
            group.material.map = makeSignTexture(group.signs, this.maxAnisotropy).texture
            group.material.needsUpdate = true
            old?.dispose()
          }
          this.dirty = true
        })
        .catch(() => {})
    }
    this.flat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.03 })
    this.facade = new T.MeshStandardMaterial({
      vertexColors: true,
      map: windows(maxAnisotropy),
      roughness: 0.62,
      metalness: 0.08,
    })
    this.glass = new T.MeshStandardMaterial({
      vertexColors: true,
      map: curtainWall(maxAnisotropy),
      roughness: 0.3,
      metalness: 0.24,
    })
    this.ribbon = new T.MeshStandardMaterial({
      vertexColors: true,
      map: ribbedFacade(maxAnisotropy),
      roughness: 0.56,
      metalness: 0.1,
    })
    this.industrial = new T.MeshStandardMaterial({
      vertexColors: true,
      map: industrialFacade(maxAnisotropy),
      roughness: 0.72,
      metalness: 0.14,
    })
    this.materials = {
      surface: this.flat,
      facade: this.facade,
      glass: this.glass,
      ribbon: this.ribbon,
      industrial: this.industrial,
    }
    this.boxMat = new T.MeshStandardMaterial({ roughness: 0.58, metalness: 0.06 })
    this.treeGlow = { value: 0 }
    this.treeMat = treeMaterial(this.treeGlow)
    this.paint = new T.MeshStandardMaterial({ roughness: 0.58, metalness: 0.06 })
    this.sky = new T.HemisphereLight(0xdcecff, 0xddd0bd, 1.45)
    const sun = (this.sun = new T.DirectionalLight(0xfff1d6, 2.05))
    Object.assign(sun.shadow.camera, {
      left: -390,
      right: 390,
      top: 390,
      bottom: -390,
      near: 1,
      far: 1600,
    })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.mapSize.set(4096, 4096)
    sun.castShadow = true
    sun.shadow.bias = -0.0002
    sun.shadow.normalBias = 0.18
    // Add cool opposite fill so shaded facades keep depth from any angle.
    this.fill = new T.DirectionalLight(0xbcd8ff, 0.52)
    this.scene.add(this.sky, sun, sun.target, this.fill, this.fill.target)
    this.base = new T.Mesh(
      new T.PlaneGeometry(2600, 2600),
      new T.MeshStandardMaterial({ color: loadingGround, roughness: 0.95, metalness: 0 }),
    )
    this.base.rotation.x = -Math.PI / 2
    this.base.receiveShadow = true
    this.scene.add(this.base)
    this.surfaces = surfaceUniforms()
    for (const material of [...Object.values(this.materials), this.boxMat, this.base.material])
      weatherproof(material, this.surfaces)
    Object.entries(openings).forEach(([name, panes], i) => {
      this.materials[name].emissiveMap = litWindows(
        panes,
        name === 'industrial' ? 0.2 : 0.42,
        31 + i,
      )
    })
    this.batches = new Map()
    const instances = (geometry, material, count) => {
      const mesh = new T.InstancedMesh(geometry, material, count)
      mesh.count = 0
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled = false
      this.scene.add(mesh)
      return mesh
    }
    const maxVehicles = 350,
      maxWalkers = 240
    const maxShelters = 100,
      maxSignals = 600,
      maxBarriers = 40
    this.movers = instances(
      cube,
      this.paint,
      maxVehicles * maxBoxes.vehicle +
        maxWalkers * (maxBoxes.walker + maxBoxes.dog) +
        maxShelters * maxBoxes.shelter +
        maxSignals * maxBoxes.signal +
        maxTrainCars * maxBoxes.train +
        maxBarriers * maxBoxes.barrier,
    )
    this.panes = instances(
      cube,
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }),
      maxShelters * 5,
    )
    this.umbrellas = instances(
      umbrellaGeometry(),
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.48 }),
      maxWalkers,
    )
    this.wheels = instances(
      new T.CylinderGeometry(0.5, 0.5, 1, 8, 1, false, Math.PI / 8).rotateX(Math.PI / 2),
      this.paint,
      maxVehicles * 4,
    )
    this.cabins = instances(cabinGeometry(), this.paint, maxVehicles)
    this.shadows = instances(
      new T.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: 0x101729,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
      maxVehicles + 2 * maxWalkers + maxSignals + maxTrainCars + maxBarriers,
    )
    // Lamps ignore scene light, so they stay bright at night.
    const lit = new T.MeshBasicMaterial({ toneMapped: false })
    this.lamps = instances(
      cube,
      lit,
      maxShelters * 5 + maxVehicles * 7 + maxTrainCars * 3 + maxBarriers * 2 + maxSignals * 12,
    )
    this.pools = instances(
      new T.PlaneGeometry().rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        map: lightPool(),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
      maxShelters + maxVehicles * 3 + maxSignals + maxTrainCars,
    )
    this.streetLens = new T.MeshStandardMaterial({ color: 0xc0c9cc })
    this.streetGlow = this.pools.material.clone()
    this.trafficMeshes = [
      this.movers,
      this.panes,
      this.umbrellas,
      this.wheels,
      this.cabins,
      this.shadows,
      this.lamps,
      this.pools,
    ]
    this.precipitation = new Precipitation()
    this.holidayFall = new Precipitation(100)
    this.fireworks = new Fireworks()
    this.scene.add(this.precipitation.mesh, this.holidayFall.mesh, this.fireworks.mesh)
    this.signals = []
    this.barriers = []
    this.focus = new T.Vector3()
    this.clock = 0
    this.setLook(defaultLook)
    this.vector = new T.Vector3()
    this.controls()
    window.addEventListener('resize', () => this.resize())
  }

  // Loaded tiles keep their buffers, including the original trees.
  setLook(
    look,
    current,
    { 'weather-effects': weather = true, 'lighting-effects': lighting = true } = {},
  ) {
    const a = atmosphere(look, current)
    if (a.theme !== this.look?.theme) {
      for (const group of this.batches.values()) this.setTrees(group, a.theme)
      this.render.shadowMap.needsUpdate = true
    }
    // Weather still determines clothing, activities and the sky.
    if (!weather) {
      a.fog = a.fall = a.holidayFall = null
      a.wet = a.snow = 0
    }
    this.lighting = lighting
    this.shelteredClothing = { ...a.clothing, rain: false }
    this.precipitation.set(a.fall)
    this.holidayFall.set(a.holidayFall)
    // Start from the visible light if the slider moves again during a fade.
    this.fade = this.batches.size ? { from: this.look, to: a, start: performance.now() } : null
    this.applyLight(this.fade ? blendAtmosphere(this.look, a, 0) : a)
  }

  fadeLook(timestamp) {
    if (!this.fade) return
    const { from, to, start } = this.fade
    const amount = Math.max(0, (timestamp - start) / 400)
    if (amount >= 1) this.fade = null
    this.applyLight(this.fade ? blendAtmosphere(from, to, amount) : to)
  }

  applyLight(a) {
    const previous = this.look
    this.look = a
    this.sky.color.setHex(a.sky.color)
    this.sky.groundColor.setHex(a.sky.ground)
    this.sky.intensity = a.sky.power
    this.sun.color.setHex(a.sun.color)
    this.sun.intensity = a.sun.power
    this.sun.shadow.intensity = a.sun.shadow
    this.fill.color.setHex(a.fill.color)
    this.fill.intensity = a.fill.power
    this.scene.background.setHex(a.backdrop)
    if (a.fog) {
      this.scene.fog ??= new T.Fog(a.fog.color)
      this.scene.fog.color.setHex(a.fog.color)
      if (this.region) this.updateFog()
    } else this.scene.fog = null
    this.render.toneMappingExposure = a.exposure
    for (const name of Object.keys(openings)) {
      this.materials[name].emissive.setHex(a.windows.color)
      this.materials[name].emissiveIntensity = a.windows.power
    }
    const s = this.surfaces
    s.cityWet.value = a.wet
    s.citySnow.value = a.snow
    s.cityPetals.value = a.petals
    this.treeGlow.value = this.lighting ? 0.33 + a.glow : 0
    s.cityGrade.value = a.grade.amount
    s.cityShade.value.setHex(a.grade.shade)
    s.cityLight.value.setHex(a.grade.light)
    s.citySky.value.setHex(a.sky.color).multiplyScalar(a.sky.power)
    this.paint.roughness = 0.58 - 0.36 * a.wet
    this.pools.visible = this.lighting && a.glow > 0
    this.pools.material.opacity = a.glow * (0.5 + 0.2 * a.wet)
    this.streetLens.emissive.setHex(a.windows.color)
    this.streetLens.emissiveIntensity = a.streetlights ? 3 : 0
    this.dragon?.setStreetlights(a.streetlights)
    this.streetGlow.color.setHex(a.windows.color)
    this.streetGlow.visible = this.lighting && a.streetlights
    this.streetGlow.opacity = 0.72 + 0.12 * a.wet
    if (this.region && a.sun.offset.some((v, i) => v !== previous.sun.offset[i])) this.aimSun()
    this.dirty = true
  }

  updateFog() {
    const depth = Math.max(60, this.canvas.clientHeight / 2 / this.scale / Math.tan(this.pitch))
    this.scene.fog.near = 1100 + this.look.fog.near * depth
    this.scene.fog.far = 1100 + this.look.fog.far * depth
  }

  aimSun() {
    const { cx, cz } = this.region
    const [x, y, z] = this.look.sun.offset
    this.sun.position.set(cx + x, y, cz + z)
    this.sun.target.position.set(cx, 0, cz)
    this.fill.position.set(cx - x * 0.94, 420, cz - z * 1.1)
    this.fill.target.position.set(cx, 0, cz)
    this.render.shadowMap.needsUpdate = true
  }

  setQuality(level) {
    this.quality = level
    const high = this.quality === 'high'
    this.canvas.classList.toggle('pixelated', !high)
    const size = high ? 4096 : level === 'low' ? 1024 : 2048
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size)
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null
    }
    this.render.shadowMap.needsUpdate = true
    this.resize()
  }

  setOrbitMode(active) {
    this.orbitMode = !!active
    this.canvas.classList.toggle('orbit', this.orbitMode)
    const btn = document.getElementById('orbit')
    if (btn) {
      btn.setAttribute('aria-pressed', String(this.orbitMode))
      btn.classList.toggle('yellow', this.orbitMode)
    }
  }

  reset(region, camera = {}) {
    this.setFestival(null)
    this.fireworks.reset()
    this.dragon?.dispose()
    this.dragon = null
    for (const key of this.batches.keys()) this.remove(key)
    this.region = region
    this.following = null
    for (const mesh of this.trafficMeshes) mesh.count = 0
    this.pinY = 0
    this.shelterAtPin = false
    this.defaultPitch = 0.72
    this.cam = {
      x: 0,
      z: 0,
      rotation: -0.62,
      pitch: this.defaultPitch,
      zoom: 1,
      ...camera,
    }
    const { cx, cz } = region
    this.aimSun()
    this.base.material.color.setHex(loadingGround)
    this.base.position.set(cx, 0, cz)
    this.resize()
  }

  resize() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    const dpr =
      this.quality === 'high'
        ? Math.min(window.devicePixelRatio || 1, 2)
        : this.quality === 'low'
          ? 0.75
          : 1
    this.render.setPixelRatio(dpr)
    const maxW = this.quality === 'high' ? 2400 : 1650
    const maxH = this.quality === 'high' ? 1600 : 1100
    this.render.setSize(Math.min(w, maxW), Math.min(h, maxH), false)
    if (this.region) this.update()
  }

  follow(run) {
    this.following = { run, previous: this.cam }
    const stop = run.stops?.[0]
    // Keep a steady heading through turns. Zoom and orbit remain adjustable.
    // Fit the whole chase across a portrait screen, including both officers.
    const zoom = run.riders
      ? Math.min(
          4,
          (265 * this.canvas.clientWidth) / (this.canvas.clientHeight * (run.length + 24)),
        )
      : 4
    this.cam = { ...this.cam, zoom, pitch: 1.22 }
    if (run === this.dragon) {
      const portrait = this.canvas.clientWidth < this.canvas.clientHeight
      this.cam.rotation = portrait ? 1.2 : 0.68
      this.cam.pitch = 0.46
      this.cam.zoom = portrait ? 2.5 : 3.5
      const dx = portrait ? 49 : 20
      run.focus = { x: run.mouth.x - dx, z: run.mouth.z - (portrait ? 27 : 36) }
      this.trackVehicle(run.focus)
    }
    if (run.platform) {
      this.cam.rotation = (run.side < 0 ? Math.PI : 0) - run.platform.angle + 0.31
      this.cam.pitch = 0.61
      this.cam.zoom = 9
    }
    if (stop?.door) {
      // Look across the road at the passenger, away from the building wall.
      this.cam.rotation = (stop.across > 0 ? Math.PI : 0) - run.track.points[stop.point].angle
      this.cam.pitch = 1.08
      this.cam.zoom = 6
    }
    this.dirty = true
  }

  trackVehicle({ x, z }) {
    if (this.focus.x === x && this.focus.z === z && !this.dirty) return
    this.cam.x = x - this.region.x
    this.cam.z = z - this.region.z
    this.update()
  }

  stopFollowing() {
    this.cam = this.following.previous
    this.following = null
    this.update()
  }

  update() {
    const { cam, region } = this,
      w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    const maxZoom = this.following?.run.platform ? 9 : this.following?.run.stops?.[0]?.door ? 6 : 4
    cam.zoom = T.MathUtils.clamp(cam.zoom, 0.72, maxZoom)
    cam.pitch = clampPitch(cam.pitch ?? this.defaultPitch ?? 0.72)
    this.pitch = cam.pitch
    this.scale = Math.max(w / 450, h / 265) * cam.zoom
    // Constrain the whole rotated ground footprint, including the tallest vehicle.
    // Follow beyond the normal pan limit while keeping road entrances offscreen.
    const range = this.following ? boundary : panLimit
    // A stationary show can use the full loaded tile extent, including
    // the margin where vehicles normally enter and leave the scene.
    const edge = this.dragon && this.following?.run === this.dragon ? size * 2 : undefined
    const bounds = cameraBounds(w, h, this.scale, cam.pitch, cam.rotation, range, edge)
    const limit = (n, base, span) => T.MathUtils.clamp(n, base - span, base + span)
    cam.x = limit(cam.x, region.cx - region.x, bounds.x)
    cam.z = limit(cam.z, region.cz - region.z, bounds.z)
    const x = region.x + cam.x,
      z = region.z + cam.z,
      a = cam.rotation
    const r = 1100 * Math.cos(cam.pitch)
    this.camera.position.set(x + Math.sin(a) * r, 1100 * Math.sin(cam.pitch), z + Math.cos(a) * r)
    this.camera.lookAt(x, 0, z)
    Object.assign(this.camera, {
      left: -w / 2 / this.scale,
      right: w / 2 / this.scale,
      top: h / 2 / this.scale,
      bottom: -h / 2 / this.scale,
    })
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    this.focus.set(x, 0, z)
    if (this.scene.fog) this.updateFog()
    const pin = this.vector.set(region.x, this.pinY + 1, region.z).project(this.camera)
    // Lift the pin clear of the roof while keeping its tip at the mapped location.
    this.pinLift = this.shelterAtPin ? Math.ceil(6.5 * this.scale) : 0
    const marker = document.querySelector('#marker')
    marker.style.setProperty('--lift', this.pinLift + 'px')
    marker.style.transform = `translate(${((pin.x + 1) * w) / 2 - 22}px,${((1 - pin.y) * h) / 2 - 54 - this.pinLift}px)`
    document.querySelector('#compass svg').style.transform = `rotate(${a}rad)`
    const bar = document.querySelector('#scale'),
      metres = this.scale > 7 ? 10 : this.scale < 2.5 ? 50 : 20
    bar.style.width = metres * this.scale + 'px'
    bar.textContent = metres + ' m'
    this.dirty = true
  }

  remove(key) {
    const signs = this.signGroups.get(key)
    if (signs) {
      signs.material.map?.dispose()
      this.signGroups.delete(key)
    }
    const group = this.batches.get(key)
    if (!group) return
    this.scene.remove(group)
    for (const child of group.children) {
      if (child.isInstancedMesh) child.dispose()
      else child.geometry.dispose()
    }
    this.batches.delete(key)
  }

  setTrees(group, theme) {
    const grove = group.userData.grove
    if (!grove) return
    const { boxes, fixedBoxes, sites } = grove
    boxes.count = theme === 'classic' ? boxes.instanceMatrix.count : fixedBoxes
    boxes.boundingSphere = null
    if (grove.snowmen) grove.snowmen.visible = theme === 'christmas'
    if (theme === 'classic') {
      if (grove.mesh) grove.mesh.visible = false
      return
    }
    const geometry = holidayTree(theme)
    if (!grove.mesh) {
      grove.mesh = new T.InstancedMesh(geometry, this.treeMat, sites.length / 3)
      grove.mesh.castShadow = grove.mesh.receiveShadow = true
      group.add(grove.mesh)
    }
    const mesh = grove.mesh
    mesh.geometry = geometry
    mesh.boundingSphere = null
    mesh.count = 0
    const snowmen = []
    for (let i = 0; i < sites.length; i += 3) {
      const [x, z, scale] = sites.subarray(i, i + 3)
      const seed = rng(Math.round(x * 917 + z * 761))
      const turn = seed()
      // Choose by world position so the same sites return after a tile rebuild.
      if (theme === 'christmas' && seed() < 0.18) {
        if (!grove.snowmen) snowmen.push({ x, z, scale, angle: turn * 1.25 })
        continue
      }
      const angle = (Math.floor(turn * 4) * Math.PI) / 2
      const color = theme === 'tet' ? (seed() < 0.35 ? 0xffd442 : 0xff8eb3) : 0xffffff
      transform(mesh, mesh.count++, x, 0, z, scale, scale, scale, angle, color)
    }
    mesh.visible = mesh.count > 0
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
    if (snowmen.length) {
      const figures = new T.InstancedMesh(holidayTree('snowman'), this.treeMat, snowmen.length)
      figures.castShadow = figures.receiveShadow = true
      snowmen.forEach(({ x, z, scale, angle }, i) => {
        transform(figures, i, x, 0, z, scale, scale, scale, angle, 0xffffff)
      })
      grove.snowmen = figures
      group.add(figures)
    }
  }

  add(key, data) {
    this.remove(key)
    const group = new T.Group()
    for (const part of ['surface', 'facade', 'glass', 'ribbon', 'industrial']) {
      const buf = data[part]
      if (!buf?.indices.length) continue
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.BufferAttribute(buf.positions, 3))
      geo.setAttribute('color', new T.BufferAttribute(buf.colors, 3, true))
      if (buf.uv.length) geo.setAttribute('uv', new T.BufferAttribute(buf.uv, 2))
      geo.setIndex(new T.BufferAttribute(buf.indices, 1))
      geo.setAttribute('normal', new T.BufferAttribute(buf.normals, 3, true))
      const mesh = new T.Mesh(geo, this.materials[part])
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    if (data.boxes.length) {
      const arr = data.boxes,
        mesh = new T.InstancedMesh(cube, this.boxMat, arr.length / 8)
      for (let i = 0; i < arr.length; i += 8) transform(mesh, i / 8, ...arr.subarray(i, i + 8))
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      if (data.treeSites.length) {
        group.userData.grove = { boxes: mesh, fixedBoxes: data.fixedBoxes, sites: data.treeSites }
        this.setTrees(group, this.look.theme)
      }
    }
    const lights = data.streetlights
    if (lights?.length) {
      // Share the same materials across tiles so the clock can switch them
      // all at once. Each lens gets a small halo and a pool on the road.
      const count = lights.length / 6
      const lenses = new T.InstancedMesh(cube, this.streetLens, count)
      const glow = new T.InstancedMesh(this.pools.geometry, this.streetGlow, count * 2)
      for (let i = 0; i < count; i++) {
        const [x, y, z, angle, poolY, tilt] = lights.subarray(i * 6, i * 6 + 6)
        transform(lenses, i, x, y, z, 1.16, 0.4, 1.9, angle, 0xffffff)
        transform(glow, i * 2, x, y + 0.6, z, 6, 1, 6, angle, 0xffffff)
        transform(glow, i * 2 + 1, x, poolY, z, 21, 1, poolY > 0.28 ? 9 : 15, angle, 0xf5c478, tilt)
      }
      group.add(lenses, glow)
    }
    this.scene.add(group)
    this.batches.set(key, group)
    if (data.signs?.length) {
      const { texture, layout } = makeSignTexture(data.signs, this.maxAnisotropy)
      const material = new T.MeshBasicMaterial({
        map: texture,
        side: T.DoubleSide,
        toneMapped: false,
      })
      const mesh = new T.Mesh(signGeometry(data.signs, layout), material)
      group.add(mesh)
      this.signGroups.set(key, { signs: data.signs, material })
    }
    this.dirty = true
  }

  setDragon(roads) {
    this.dragon?.dispose()
    this.dragon = null
    if (!roads.some((road) => road.dragonStart != null)) return
    this.dragon = new DragonShow(roads)
    this.dragon.setStreetlights(this.look.streetlights)
    this.scene.add(this.dragon.mesh)
  }

  setFestival(state, density, traffic) {
    const key =
      state && [state.kind, state.x, state.z, state.date, density, traffic, state.candles].join()
    if (this.festivalKey === key) {
      if (state && this.festival.hour !== state.hour) {
        this.festival.seek(state.hour)
        this.dirty = true
      }
      return
    }
    this.festivalKey = key
    this.festival?.dispose()
    this.festival =
      state &&
      (state.kind === 'diff'
        ? new FireworksFestival(state, density, traffic)
        : new LanternFestival(state, density, this.pools.material.map, traffic))
    if (this.festival) this.scene.add(this.festival.group, this.festival.people)
    this.dirty = true
  }

  traffic(sim, walkers, metro) {
    this.clock = sim.time
    this.festival?.update(this.clock, this.camera, this.lighting)
    const fireworks = this.festival?.phase.release ? 'yi-peng' : this.look.fireworks
    this.fireworks.update(this.lighting ? fireworks : null, this.clock, this.camera)
    const { camera, vector } = this
    const meshes = this.festival
      ? [...this.trafficMeshes, this.festival.people]
      : this.trafficMeshes
    for (const mesh of meshes) mesh.count = 0
    const put = (mesh, ...args) => {
      if (mesh.count < mesh.instanceMatrix.count) transform(mesh, mesh.count++, ...args)
    }
    // All parts of an actor share a heading. Cull the whole model at once,
    // leaving room for headlight pools outside the vehicle footprint.
    let x, y, z, angle, cos, sin, slope, pitch
    const beginModel = (position, margin) => {
      vector.set(position.x, position.y, position.z).applyMatrix4(camera.matrixWorldInverse)
      if (Math.abs(vector.x) > camera.right + margin || Math.abs(vector.y) > camera.top + margin)
        return false
      x = position.x
      y = position.y + 0.2
      z = position.z
      angle = position.angle
      cos = Math.cos(angle)
      sin = Math.sin(angle)
      slope = position.slope ?? 0
      pitch = Math.atan(slope)
      return true
    }
    const place =
      (mesh) =>
      (offset, height, w, h, d, color, side = 0, tilt = 0) =>
        put(
          mesh,
          x + cos * offset - sin * side,
          y + height + offset * slope,
          z + sin * offset + cos * side,
          w,
          h,
          d,
          angle,
          color,
          tilt + pitch,
        )
    const parts = {
      box: place(this.movers),
      pane: place(this.panes),
      umbrella: place(this.umbrellas),
      wheel: place(this.wheels),
      cabin: place(this.cabins),
      lamp: place(this.lamps),
      lens: place(this.lamps),
      pool: this.pools.visible ? place(this.pools) : () => {},
      detailed: this.detailedVehicles,
      shadow: (w, d) => put(this.shadows, x, y + 0.06, z, w, 1, d, angle, 0xffffff),
    }
    for (const v of sim.cars) {
      // A passenger can already be waving while the taxi is off screen.
      const stop = v.stops?.[0]
      const passenger = stop?.waiting ?? stop?.person
      if (passenger && beginModel(passenger, 4)) pedestrian(parts, passenger, this.look.clothing)
      // Once inside the portal, even tall buses must disappear below the surface.
      const position = sim.position(v)
      if (position.y < -1 || !beginModel(position, 15)) continue
      const flash = (sim.time * 1.4 + (v.style % 100) / 100) % 1 < 0.55
      vehicle(parts, v, this.look.clothing, flash ? sim.signalSide(v) : 0, flash)
      if (v.model === 'garbage') {
        const worker = collector(v, position)
        if (worker && beginModel(worker, 4)) sanitationWorker(parts, worker)
      }
    }
    for (const w of walkers?.people ?? []) {
      if (!beginModel(walkers.position(w), 4)) continue
      pedestrian(parts, w, w.platform && w.wait ? this.shelteredClothing : this.look.clothing)
      if (w.dog) {
        // The leash spans two headings when the owner has rounded a corner.
        const handX = x - 0.1 * cos + 0.36 * sin
        const handZ = z - 0.1 * sin - 0.36 * cos
        if (!beginModel(walkers.position(w.dog), 6)) continue
        dog(parts, w.dog)
        const dx = handX - (x + 0.24 * cos + 0.21 * sin),
          dz = handZ - (z + 0.24 * sin - 0.21 * cos)
        const distance = Math.hypot(dx, dz)
        put(
          this.movers,
          handX - dx / 2,
          y + 0.66,
          handZ - dz / 2,
          Math.hypot(distance, 0.16),
          0.045,
          0.045,
          Math.atan2(dz, dx),
          0x453947,
          Math.atan2(0.16, distance),
        )
      }
    }
    if (this.festival?.group.visible) {
      const { group, trips } = this.festival
      const rotation = group.rotation.y
      const c = Math.cos(rotation),
        s = Math.sin(rotation)
      const local = (actor, margin) =>
        beginModel(
          {
            x: group.position.x + c * actor.x + s * actor.z,
            z: group.position.z + c * actor.z - s * actor.x,
            y: actor.y,
            angle: actor.angle - rotation,
          },
          margin,
        )
      for (const v of trips.vehicles) if (local(v, 12)) vehicle(parts, v, this.look.clothing)
      const guestParts = { ...parts, box: place(this.festival.people) }
      for (const w of trips.walkers) if (local(w, 4)) pedestrian(guestParts, w, this.look.clothing)
    }
    for (const stop of sim.busStops) {
      if (!beginModel(stop, 10)) continue
      busShelter(parts, sim.side, this.look.streetlights || this.look.glow > 0)
      for (const person of [stop.active?.in, stop.active?.out])
        if (person && !person.hidden && beginModel(person, 4))
          pedestrian(parts, person, this.shelteredClothing)
    }
    for (const signal of this.signals) {
      if (beginModel(signal, 7.5)) trafficLight(parts, signal.edge, sim.time)
    }
    for (const car of metro?.cars(sim.time) ?? [])
      if (beginModel(car, 15)) train(parts, car, this.look.glow > 0)
    for (const p of this.barriers) if (beginModel(p, 12)) barrier(parts, p, sim.time)
    for (const bin of sim.bins) if (beginModel(bin, 2)) trashBin(parts, bin)
    for (const mesh of meshes) {
      if (!mesh.count) continue
      for (const buffer of [mesh.instanceMatrix, mesh.instanceColor]) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, mesh.count * buffer.itemSize)
        buffer.needsUpdate = true
      }
    }
  }

  // Screen position of a point above the ground.
  project({ x, y, z }, height) {
    const { x: u, y: v } = this.vector.set(x, y + height, z).project(this.camera)
    const { clientWidth: w, clientHeight: h } = this.canvas
    return {
      x: ((u + 1) * w) / 2,
      y: ((1 - v) * h) / 2,
      visible: Math.abs(u) < 1 && Math.abs(v) < 1,
    }
  }

  draw() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (this.region && w && h) {
      this.precipitation.update(this.camera, this.focus, w, h, this.scale, this.clock)
      this.holidayFall.update(this.camera, this.focus, w, h, this.scale, this.clock)
    }
    this.render.render(this.scene, this.camera)
    this.dirty = false
  }

  pan(dx, dz) {
    this.following = null
    const a = this.cam.rotation,
      c = Math.cos(a),
      s = Math.sin(a)
    this.cam.x -= (c * dx + (s * dz) / Math.sin(this.pitch)) / this.scale
    this.cam.z -= (-s * dx + (c * dz) / Math.sin(this.pitch)) / this.scale
    this.update()
  }

  orbit(dx, dy) {
    // Dragging right pulls the foreground right (turntable orbit).
    this.cam.rotation -= 0.008 * dx
    this.cam.pitch = clampPitch((this.cam.pitch ?? this.defaultPitch ?? 0.72) + 0.006 * dy)
    this.update()
  }

  controls() {
    const points = new Map(),
      el = this.canvas
    el.oncontextmenu = (e) => e.preventDefault()
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId)
      points.set(e.pointerId, e)
    }
    el.onlostpointercapture = (e) => points.delete(e.pointerId)
    el.onpointermove = (e) => {
      const prev = points.get(e.pointerId)
      if (!prev) return
      points.set(e.pointerId, e)
      if (points.size === 2) {
        const p = [...points.values()].find((p) => p.pointerId !== e.pointerId)
        const len = (v) => Math.hypot(v.clientY - p.clientY, v.clientX - p.clientX)
        const angle = (v) => Math.atan2(v.clientY - p.clientY, v.clientX - p.clientX)
        this.cam.zoom *= len(e) / Math.max(len(prev), 1)
        this.cam.rotation += angle(e) - angle(prev)
        if (this.following) this.update()
        else this.pan((e.clientX - prev.clientX) / 2, (e.clientY - prev.clientY) / 2)
      } else if (this.orbitMode || e.buttons & 6 || e.shiftKey || e.ctrlKey) {
        this.orbit(e.clientX - prev.clientX, e.clientY - prev.clientY)
      } else this.pan(e.clientX - prev.clientX, e.clientY - prev.clientY)
    }
    el.onwheel = (e) => {
      e.preventDefault()
      this.cam.zoom *= Math.exp(-e.deltaY * 0.0015)
      this.update()
    }
    window.addEventListener('keydown', (e) => {
      if (e.target.matches('input, select') || document.querySelector('dialog[open]')) return
      const offset = {
        ArrowUp: [0, 32],
        ArrowDown: [0, -32],
        ArrowLeft: [32, 0],
        ArrowRight: [-32, 0],
      }[e.key]
      if (offset) this.pan(...offset)
      const key = e.key.toLowerCase()
      if (key === 'q' || key === 'e') this.cam.rotation += key === 'q' ? -0.14 : 0.14
      if (key === 'r' || key === 'f')
        this.cam.pitch = clampPitch(
          (this.cam.pitch ?? this.defaultPitch) + (key === 'r' ? 0.08 : -0.08),
        )
      if (key === '+' || key === '=') this.cam.zoom *= 1.2
      if (key === '-') this.cam.zoom /= 1.2
      this.update()
    })
    const bind = (id, action) => {
      const btn = document.getElementById(id)
      if (!btn) return
      btn.onclick = () => {
        action()
        this.update()
      }
    }
    bind('plus', () => (this.cam.zoom *= 1.25))
    bind('minus', () => (this.cam.zoom /= 1.25))
    bind('rotate-left', () => (this.cam.rotation -= Math.PI / 4))
    bind('rotate-right', () => (this.cam.rotation += Math.PI / 4))
    bind('compass', () => (this.cam.rotation = 0))
    bind('center', () => {
      this.following = null
      Object.assign(this.cam, { x: 0, z: 0, zoom: 1, pitch: this.defaultPitch })
    })
    const orbitBtn = document.getElementById('orbit')
    if (orbitBtn) orbitBtn.onclick = () => this.setOrbitMode(!this.orbitMode)
  }
}
