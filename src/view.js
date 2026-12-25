import * as T from 'three'
import { green } from './traffic.js'
import { boundary } from './map.js'

const cube = new T.BoxGeometry()
const pose = new T.Object3D(),
  tint = new T.Color()
function windows() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')
  function fill(x, y, w, h, color) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  fill(0, 0, 64, 64, '#ffffff')
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) * 16,
      y = Math.floor(i / 4) * 16
    fill(x, y + 14, 16, 2, '#ebe7e3')
    fill(x + 3, y + 2, 10, 10, '#61758b')
    fill(x + 4, y + 4, 9, 7, ['#87bbdf', '#88b9df', '#ffd383', '#779abe', '#8cc3ec'][i % 5])
    fill(x + 8, y + 3, 1, 8, '#66839b')
    fill(x + 2, y + 12, 12, 1, '#ced6da')
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(0.25, 0.25)
  tex.colorSpace = T.SRGBColorSpace
  tex.magFilter = T.NearestFilter
  tex.minFilter = T.NearestMipmapNearestFilter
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

const cars = [0xff4e38, 0xffdf45, 0x42aaf7, 0xfaffff, 0xf7f7e9, 0x364581, 0xff8037, 0x39d6bb]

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
    this.scene = new T.Scene()
    this.scene.background = new T.Color(0xb5da91)
    this.render = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.render.shadowMap.enabled = true
    this.render.shadowMap.type = T.BasicShadowMap
    this.render.shadowMap.autoUpdate = false
    this.render.shadowMap.needsUpdate = true
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2600)
    this.flat = new T.MeshLambertMaterial({ vertexColors: true })
    this.facade = new T.MeshLambertMaterial({ vertexColors: true, map: windows() })
    this.boxMat = new T.MeshLambertMaterial()
    this.sky = new T.HemisphereLight(0xe5edff, 0xf4d3ff, 1.82)
    const sun = (this.sun = new T.DirectionalLight(0xfff0d7, 2.08))
    Object.assign(sun.shadow.camera, {
      left: -390,
      right: 390,
      top: 390,
      bottom: -390,
      near: 1,
      far: 1600,
    })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.mapSize.set(2048, 2048)
    sun.castShadow = true
    sun.shadow.bias = -0.00015
    sun.shadow.normalBias = 0.22
    this.scene.add(this.sky, sun, sun.target)
    this.base = new T.Mesh(
      new T.PlaneGeometry(2600, 2600),
      new T.MeshLambertMaterial({ color: 0xb8db97 }),
    )
    this.base.rotation.x = -Math.PI / 2
    this.base.receiveShadow = true
    this.scene.add(this.base)
    this.batches = new Map()
    this.movers = new T.InstancedMesh(cube, this.boxMat, 2400)
    this.movers.count = 0
    this.movers.frustumCulled = false
    this.scene.add(this.movers)
    this.vector = new T.Vector3()
    this.controls()
    window.addEventListener('resize', () => this.resize())
  }

  reset(region, camera = {}) {
    for (const key of this.batches.keys()) this.remove(key)
    this.region = region
    this.movers.count = 0
    this.pinY = 0
    this.pitch = region.sample?.id === 'bangkok' ? 0.93 : 0.72
    this.cam = {
      x: 0,
      z: 0,
      rotation: region.sample?.id === 'bangkok' ? 1.51 : -0.62,
      zoom: 1,
      ...camera,
    }
    const { cx, cz } = region
    this.sun.position.set(cx - 405, 640, cz - 280)
    this.sun.target.position.set(cx, 0, cz)
    this.base.position.set(cx, 0, cz)
    this.resize()
  }

  resize() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    this.render.setSize(Math.min(w, 1650), Math.min(h, 1100), false)
    this.update()
  }

  update() {
    const { cam, region } = this,
      w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    cam.zoom = T.MathUtils.clamp(cam.zoom, 0.72, 4)
    this.scale = Math.max(w / 450, h / 265) * cam.zoom
    // Constrain the whole rotated ground footprint, including the tallest vehicle.
    const bounds = cameraBounds(w, h, this.scale, this.pitch, cam.rotation)
    const limit = (n, base, span) => T.MathUtils.clamp(n, base - span, base + span)
    cam.x = limit(cam.x, region.cx - region.x, bounds.x)
    cam.z = limit(cam.z, region.cz - region.z, bounds.z)
    const x = region.x + cam.x,
      z = region.z + cam.z,
      a = cam.rotation
    const r = 1100 * Math.cos(this.pitch)
    this.camera.position.set(x + Math.sin(a) * r, 1100 * Math.sin(this.pitch), z + Math.cos(a) * r)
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
    for (const part of ['surface', 'facade']) {
      const buf = data[part]
      if (!buf?.indices.length) continue
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.BufferAttribute(buf.positions, 3))
      geo.setAttribute('color', new T.BufferAttribute(buf.colors, 3, true))
      if (buf.uv.length) geo.setAttribute('uv', new T.BufferAttribute(buf.uv, 2))
      geo.setIndex(new T.BufferAttribute(buf.indices, 1))
      geo.setAttribute('normal', new T.BufferAttribute(buf.normals, 3, true))
      const mesh = new T.Mesh(geo, part === 'facade' ? this.facade : this.flat)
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
    for (const v of sim.cars) {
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
        draw(0, 0.68, 2.4, 0.9, 0.8, 0x252739)
        draw(0, 1.4, 1.45, 0.8, 0.8, c)
        draw(0.1, 2.1, 0.8, 0.75, 0.8, 0xfff4dd)
      } else {
        draw(0, 0.45, 4.65, 0.48, 2.25, 0x354052)
        draw(0, 1, 4.5, 0.84, 2.28, c)
        draw(-0.18, 1.66, 2.9, 0.65, 2.1, 0x354962)
        draw(-0.2, 2.05, 2.36, 0.27, 2.1, c)
        draw(2.26, 1, 0.12, 0.37, 1.72, 0xfff6c3)
      }
    }
    for (const edge of this.signals) {
      if (n >= this.movers.instanceMatrix.count) break
      const { x, z } = edge.b
      transform(
        this.movers,
        n++,
        x - edge.dz * edge.post,
        5,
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
      } else if (e.buttons === 2 || e.shiftKey) {
        this.cam.rotation += 0.008 * (e.clientX - prev.clientX)
        this.update()
      } else this.pan(e.clientX - prev.clientX, e.clientY - prev.clientY)
    }
    el.onwheel = (e) => {
      e.preventDefault()
      this.cam.zoom *= Math.exp(-e.deltaY * 0.0015)
      this.update()
    }
    window.addEventListener('keydown', (e) => {
      if (e.target.matches('input') || document.querySelector('dialog[open]')) return
      const offset = {
        ArrowUp: [0, 32],
        ArrowDown: [0, -32],
        ArrowLeft: [32, 0],
        ArrowRight: [-32, 0],
      }[e.key]
      if (offset) this.pan(...offset)
      const key = e.key.toLowerCase()
      if (key === 'q' || key === 'e') this.cam.rotation += key === 'q' ? -0.14 : 0.14
      if (key === '+' || key === '=') this.cam.zoom *= 1.2
      if (key === '-') this.cam.zoom /= 1.2
      this.update()
    })
    for (const [id, action] of Object.entries({
      plus: () => (this.cam.zoom *= 1.25),
      minus: () => (this.cam.zoom /= 1.25),
      compass: () => (this.cam.rotation = 0),
      center: () => Object.assign(this.cam, { x: 0, z: 0, zoom: 1 }),
    }))
      document.getElementById(id).onclick = () => {
        action()
        this.update()
      }
  }
}
