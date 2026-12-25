import * as T from 'three'
import { green } from './traffic.js'
import { boundary, levelHeight, rng } from './map.js'
import { atmosphere, defaultLook } from './atmosphere.js'
import { Precipitation, surfaceUniforms, weatherproof } from './effects.js'
import { BIKE, BUS } from './vehicles.js'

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

function transform(mesh, i, x, y, z, w, h, d, angle, color) {
  pose.position.set(x, y, z)
  pose.scale.set(w, h, d)
  pose.rotation.y = -angle
  pose.updateMatrix()
  mesh.setMatrixAt(i, pose.matrix)
  mesh.setColorAt(i, tint.setHex(color))
}

const shirts = [0xff6b57, 0x3f7fd6, 0xffd24a, 0xf4f4ee, 0x44b58a, 0x8a5fc7, 0xf08bb0, 0x38424f]
const skins = [0xf3c9a0, 0xd9a273, 0xa9744b, 0x74492d]
const liveries = [0xf2b92e, 0x2f9e6e, 0xd8463c, 0x3b78c9]
const cars = [0xff4e38, 0xffdf45, 0x42aaf7, 0xfaffff, 0xf7f7e9, 0x364581, 0xff8037, 0x39d6bb]

export const PITCH_MIN = 0.42
export const PITCH_MAX = 1.42

export function clampPitch(pitch) {
  return T.MathUtils.clamp(pitch, PITCH_MIN, PITCH_MAX)
}

export function cameraBounds(w, h, scale, pitch, angle) {
  const x = w / (2 * scale),
    z = h / (2 * scale * Math.sin(pitch))
  const c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle))
  const limit = (extent) => Math.max(0, Math.min(210, boundary - 16 - extent))
  return { x: limit(x * c + z * s), z: limit(x * s + z * c) }
}

export class View {
  constructor(canvas) {
    this.canvas = canvas
    this.quality = 'high'
    this.orbitMode = false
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
      new T.MeshStandardMaterial({ color: 0xb8db97, roughness: 0.95, metalness: 0 }),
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
      mesh.frustumCulled = false
      this.scene.add(mesh)
      return mesh
    }
    this.movers = instances(cube, this.paint, 6500)
    // Lamps ignore scene light, so they stay bright at night.
    this.lamps = instances(cube, new T.MeshBasicMaterial({ toneMapped: false }), 1600)
    this.pools = instances(
      new T.PlaneGeometry().rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        map: lightPool(),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
      1200,
    )
    this.precipitation = new Precipitation()
    this.scene.add(this.precipitation.mesh)
    this.signals = []
    this.focus = new T.Vector3()
    this.clock = 0
    this.setLook(defaultLook)
    this.vector = new T.Vector3()
    this.controls()
    window.addEventListener('resize', () => this.resize())
  }

  // Change lights and uniforms only. Loaded tiles keep their buffers.
  setLook(look) {
    const a = (this.look = atmosphere(look))
    this.sky.color.setHex(a.sky.color)
    this.sky.groundColor.setHex(a.sky.ground)
    this.sky.intensity = a.sky.power
    this.sun.color.setHex(a.sun.color)
    this.sun.intensity = a.sun.power
    this.sun.shadow.intensity = a.sun.shadow
    this.fill.color.setHex(a.fill.color)
    this.fill.intensity = a.fill.power
    this.scene.background.setHex(a.backdrop)
    this.scene.fog = a.fog ? new T.Fog(a.fog.color) : null
    this.render.toneMappingExposure = a.exposure
    for (const name of Object.keys(openings)) {
      this.materials[name].emissive.setHex(a.windows.color)
      this.materials[name].emissiveIntensity = a.windows.power
    }
    const s = this.surfaces
    s.cityWet.value = a.wet
    s.citySnow.value = a.snow
    s.cityGrade.value = a.grade.amount
    s.cityShade.value.setHex(a.grade.shade)
    s.cityLight.value.setHex(a.grade.light)
    s.citySky.value.setHex(a.sky.color).multiplyScalar(a.sky.power)
    this.paint.roughness = 0.58 - 0.36 * a.wet
    this.pools.visible = a.glow > 0
    this.pools.material.opacity = a.glow * (0.5 + 0.2 * a.wet)
    this.precipitation.set(a.fall)
    if (!this.region) return
    this.aimSun()
    this.update()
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
    this.quality = level === 'standard' ? 'standard' : 'high'
    const high = this.quality === 'high'
    this.canvas.classList.toggle('pixelated', !high)
    const size = high ? 4096 : 2048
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
    for (const key of this.batches.keys()) this.remove(key)
    this.region = region
    this.movers.count = this.lamps.count = this.pools.count = 0
    this.pinY = 0
    this.defaultPitch = region.sample?.id === 'bangkok' ? 0.93 : 0.72
    this.cam = {
      x: 0,
      z: 0,
      rotation: region.sample?.id === 'bangkok' ? 1.51 : -0.62,
      pitch: this.defaultPitch,
      zoom: 1,
      ...camera,
    }
    const { cx, cz } = region
    this.aimSun()
    this.base.position.set(cx, 0, cz)
    this.resize()
  }

  resize() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    const dpr = this.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1
    this.render.setPixelRatio(dpr)
    const maxW = this.quality === 'high' ? 2400 : 1650
    const maxH = this.quality === 'high' ? 1600 : 1100
    this.render.setSize(Math.min(w, maxW), Math.min(h, maxH), false)
    if (this.region) this.update()
  }

  update() {
    const { cam, region } = this,
      w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    cam.zoom = T.MathUtils.clamp(cam.zoom, 0.72, 4)
    cam.pitch = clampPitch(cam.pitch ?? this.defaultPitch ?? 0.72)
    this.pitch = cam.pitch
    this.scale = Math.max(w / 450, h / 265) * cam.zoom
    // Constrain the whole rotated ground footprint, including the tallest vehicle.
    const bounds = cameraBounds(w, h, this.scale, cam.pitch, cam.rotation)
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
    if (this.scene.fog) {
      const depth = Math.max(60, (h / 2 / this.scale) * (1 / Math.tan(cam.pitch)))
      this.scene.fog.near = 1100 + this.look.fog.near * depth
      this.scene.fog.far = 1100 + this.look.fog.far * depth
    }
    const pin = this.vector.set(region.x, this.pinY + 1, region.z).project(this.camera)
    document.querySelector('#marker').style.transform =
      `translate(${((pin.x + 1) * w) / 2 - 22}px,${((1 - pin.y) * h) / 2 - 54}px)`
    document.querySelector('#compass svg').style.transform = `rotate(${a}rad)`
    const bar = document.querySelector('#scale'),
      metres = this.scale > 7 ? 10 : this.scale < 2.5 ? 50 : 20
    bar.style.width = metres * this.scale + 'px'
    bar.textContent = metres + ' m'
    this.dirty = true
  }

  remove(key) {
    const group = this.batches.get(key)
    if (!group) return
    this.scene.remove(group)
    for (const child of group.children) {
      if (child.isInstancedMesh) child.dispose()
      else child.geometry.dispose()
    }
    this.batches.delete(key)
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
    }
    this.scene.add(group)
    this.batches.set(key, group)
    this.dirty = true
  }

  traffic(sim, walkers) {
    this.clock = sim.time
    const { movers, lamps, pools } = this
    const counts = new Map([
      [movers, 0],
      [lamps, 0],
      [pools, 0],
    ])
    const put = (mesh, ...pose) => {
      const n = counts.get(mesh)
      if (n >= mesh.instanceMatrix.count) return
      transform(mesh, n, ...pose)
      counts.set(mesh, n + 1)
    }
    for (const v of sim.cars) {
      const { x, y, z, angle } = sim.position(v)
      const c = cars[v.color]
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      const place =
        (mesh) =>
        (offset, h, w, t, d, color, side = 0) =>
          put(
            mesh,
            x + cos * offset - sin * side,
            y + h,
            z + sin * offset + cos * side,
            w,
            t,
            d,
            angle,
            color,
          )
      const draw = place(movers),
        lamp = place(lamps),
        pool = place(pools)
      const brake = v.speed < 1.2 ? 0xff3b30 : 0x9b2828
      if (v.kind === BIKE) {
        draw(0, 0.08, 2.55, 0.08, 1.05, 0x262e3a)
        draw(0, 0.68, 2.4, 0.9, 0.8, 0x252739)
        draw(0, 1.4, 1.45, 0.8, 0.8, c)
        draw(0.1, 2.1, 0.8, 0.75, 0.8, 0xfff4dd)
        lamp(1.2, 1.15, 0.12, 0.3, 0.34, 0xfff6c3)
        lamp(-1.2, 0.95, 0.12, 0.24, 0.34, brake)
        pool(3.4, 0.32, 5.4, 1, 2.2, 0xffe6a8)
      } else if (v.kind === BUS) {
        const livery = liveries[v.color % liveries.length]
        draw(0, 0.08, 10.3, 0.08, 2.5, 0x262e3a)
        for (const axle of [3.3, -3.1]) draw(axle, 0.42, 1.15, 0.84, 2.46, 0x1e2530)
        draw(0, 0.98, 10.36, 0.95, 2.44, livery)
        draw(0, 1.5, 10.38, 0.16, 2.46, 0xfffaf0)
        draw(0, 2.05, 10.3, 0.98, 2.4, 0x2f4259)
        for (const post of [-3.6, -1.2, 1.2, 3.6]) draw(post, 2.05, 0.2, 0.99, 2.44, livery)
        draw(0, 2.72, 10.36, 0.4, 2.44, 0xfffaf0)
        draw(-1.6, 3.06, 2.8, 0.32, 1.7, 0xc9d3da)
        draw(2.4, 3.02, 1.7, 0.22, 1.5, 0xc9d3da)
        lamp(5.18, 2.72, 0.08, 0.3, 1.7, 0xffc24a)
        for (const side of [-0.85, 0.85]) {
          lamp(5.18, 0.92, 0.1, 0.34, 0.5, 0xfff6c3, side)
          lamp(-5.18, 1.02, 0.1, 0.42, 0.42, brake, side)
        }
        pool(9.2, 0.32, 9.6, 1, 4.6, 0xffe6a8)
        pool(-6, 0.32, 3.2, 1, 3, brake)
      } else {
        draw(0, 0.08, 4.95, 0.08, 2.55, 0x262e3a)
        draw(0, 0.45, 4.65, 0.48, 2.25, 0x2c3647)
        draw(0, 1, 4.5, 0.84, 2.28, c)
        draw(-0.18, 1.66, 2.9, 0.65, 2.1, 0x354962)
        draw(-0.2, 2.05, 2.36, 0.27, 2.1, c)
        lamp(2.26, 1, 0.12, 0.37, 1.72, 0xfff6c3)
        lamp(-2.26, 1, 0.12, 0.34, 1.76, brake)
        pool(5.9, 0.32, 8.4, 1, 4, 0xffe6a8)
        pool(-3, 0.32, 2.6, 1, 2.8, brake)
      }
    }
    for (const w of walkers?.people ?? []) {
      const { x, y, z, angle } = walkers.position(w)
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      const stride = w.wait ? 0 : Math.sin(w.d * 4.4 + w.speed * 40) * 0.3
      const part = (offset, side, h, l, t, d, color) =>
        put(
          movers,
          x + cos * offset - sin * side,
          y + 0.14 + h,
          z + sin * offset + cos * side,
          l,
          t,
          d,
          angle,
          color,
        )
      part(stride, 0.15, 0.38, 0.26, 0.76, 0.24, 0x2f3a4c)
      part(-stride, -0.15, 0.38, 0.26, 0.76, 0.24, 0x2f3a4c)
      part(0, 0, 1.13, 0.4, 0.78, 0.62, shirts[w.color])
      part(0, 0, 1.76, 0.44, 0.44, 0.44, skins[w.skin])
      part(-0.05, 0, 2.02, 0.5, 0.14, 0.48, 0x33251f)
    }
    for (const edge of this.signals) {
      const { x, z } = edge.b
      const baseY = edge.yB ?? (edge.level || 0) * levelHeight
      const px = x - edge.dz * edge.post,
        pz = z + edge.dx * edge.post
      const color = green(edge, sim.time) ? 0x12ff7a : 0xff3e27
      put(lamps, px, baseY + 5, pz, 1, 1, 1, 0, color)
      put(pools, px, baseY + 0.34, pz, 9, 1, 9, 0, color)
    }
    for (const [mesh, count] of counts) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  draw() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (this.region && w && h)
      this.precipitation.update(this.camera, this.focus, w, h, this.scale, this.clock)
    this.render.render(this.scene, this.camera)
    this.dirty = false
  }

  pan(dx, dz) {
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
        this.pan((e.clientX - prev.clientX) / 2, (e.clientY - prev.clientY) / 2)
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
    bind('center', () => Object.assign(this.cam, { x: 0, z: 0, zoom: 1, pitch: this.defaultPitch }))
    const orbitBtn = document.getElementById('orbit')
    if (orbitBtn) orbitBtn.onclick = () => this.setOrbitMode(!this.orbitMode)
  }
}
