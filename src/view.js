import * as T from 'three'
import { green } from './traffic.js'
import { boundary, levelHeight } from './map.js'

const cube = new T.BoxGeometry()
const pose = new T.Object3D(),
  tint = new T.Color()
function makeTexture(maxAnisotropy, draw) {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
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

function transform(mesh, i, x, y, z, w, h, d, angle, color) {
  pose.position.set(x, y, z)
  pose.scale.set(w, h, d)
  pose.rotation.y = -angle
  pose.updateMatrix()
  mesh.setMatrixAt(i, pose.matrix)
  mesh.setColorAt(i, tint.setHex(color))
}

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
    this.batches = new Map()
    this.movers = new T.InstancedMesh(cube, this.boxMat, 4000)
    this.movers.count = 0
    this.movers.frustumCulled = false
    this.scene.add(this.movers)
    this.vector = new T.Vector3()
    this.controls()
    window.addEventListener('resize', () => this.resize())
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
    this.movers.count = 0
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
    this.sun.position.set(cx - 405, 640, cz - 280)
    this.sun.target.position.set(cx, 0, cz)
    this.fill.position.set(cx + 380, 420, cz + 310)
    this.fill.target.position.set(cx, 0, cz)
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

  traffic(sim) {
    let n = 0
    const cap = this.movers.instanceMatrix.count
    for (const v of sim.cars) {
      if (n + 8 > cap) break
      const { x, y, z, angle } = sim.position(v)
      const c = cars[v.color]
      const draw = (offset, h, w, t, d, color) =>
        transform(
          this.movers,
          n++,
          x + Math.cos(angle) * offset,
          y + h,
          z + Math.sin(angle) * offset,
          w,
          t,
          d,
          angle,
          color,
        )
      if (v.bike) {
        draw(0, 0.08, 2.55, 0.08, 1.05, 0x262e3a)
        draw(0, 0.68, 2.4, 0.9, 0.8, 0x252739)
        draw(0, 1.4, 1.45, 0.8, 0.8, c)
        draw(0.1, 2.1, 0.8, 0.75, 0.8, 0xfff4dd)
      } else {
        draw(0, 0.08, 4.95, 0.08, 2.55, 0x262e3a)
        draw(0, 0.45, 4.65, 0.48, 2.25, 0x2c3647)
        draw(0, 1, 4.5, 0.84, 2.28, c)
        draw(-0.18, 1.66, 2.9, 0.65, 2.1, 0x354962)
        draw(-0.2, 2.05, 2.36, 0.27, 2.1, c)
        draw(2.26, 1, 0.12, 0.37, 1.72, 0xfff6c3)
        draw(-2.26, 1, 0.12, 0.34, 1.76, v.speed < 1.2 ? 0xff3b30 : 0x9b2828)
      }
    }
    for (const edge of this.signals) {
      if (n >= cap) break
      const { x, z } = edge.b
      const baseY = edge.yB ?? (edge.level || 0) * levelHeight
      transform(
        this.movers,
        n++,
        x - edge.dz * edge.post,
        baseY + 5,
        z + edge.dx * edge.post,
        1,
        1,
        1,
        0,
        green(edge, sim.time) ? 0x12ff7a : 0xff3e27,
      )
    }
    this.movers.count = n
    this.movers.instanceMatrix.needsUpdate = true
    if (this.movers.instanceColor) this.movers.instanceColor.needsUpdate = true
  }

  draw() {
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
