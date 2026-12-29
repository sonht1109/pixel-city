import * as T from 'three'
import { holiday } from './day.js'
import { drawDragon } from './bridges.js'

// Đà Nẵng follows UTC+7 year round. Use the civil date, independent of any
// visual theme. Weekend is also a way to preview the show on a weekday.
export function showNight(date, type) {
  const local = new Date(date + 7 * 3600000)
  const month = local.getUTCMonth() + 1,
    day = local.getUTCDate()
  const special =
    (month === 1 && day === 1) ||
    (month === 4 && day === 30) ||
    (month === 5 && day === 1) ||
    (month === 9 && day === 2) ||
    holiday(local.getUTCFullYear(), month, day) === 'tet'
  const weekday = local.getUTCDay()
  return special || type === 'weekend' || (type === 'auto' && [5, 6, 0].includes(weekday))
}

export function showPhase(seconds) {
  if (seconds < 0 || seconds >= 900) return null
  // Nine pulses in each minute with a longer rest between rounds.
  if (seconds < 120) {
    const t = seconds % 60
    if (t < 54 && t % 6 < 3.6) return { kind: 'fire', age: t % 6, round: Math.floor(seconds / 60) }
  } else if (seconds < 300 && seconds % 60 < 55) {
    return { kind: 'water', age: seconds % 60, round: Math.floor((seconds - 120) / 60) }
  }
  return { kind: 'lights' }
}

const particles = 360
const yellow = new T.Color(0xffda28)
const gradient = [0xff4019, 0xffc535, 0xff3695, 0x8862ff, 0x16dbff, 0x18ff98].map(
  (c) => new T.Color(c),
)
const hash = (i) => {
  const n = Math.sin(i * 174.31 + 41.37) * 43758.5453
  return n - Math.floor(n)
}

// Self-lit cubes keep the top and side faces distinct at night.
function litCube() {
  const cube = new T.BoxGeometry()
  const normals = cube.getAttribute('normal')
  const colors = []
  for (let i = 0; i < normals.count; i++) {
    const value = normals.getY(i) > 0 ? 1 : normals.getX(i) ? 0.8 : 0.58
    colors.push(value, value, value)
  }
  cube.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return cube
}

// Use the same local frame as the sculpture. Segment ownership is half-open,
// so the nozzle is placed exactly once even on a tile boundary.
export class DragonShow {
  constructor(roads) {
    const lamps = []
    for (const r of roads) {
      if (r.dragonStart == null) continue
      const { a, b, length, dragonStart } = r
      const dx = (b.x - a.x) / length,
        dz = (b.z - a.z) / length
      const u = (516.5 - dragonStart) / dx
      if (u >= 0 && u < length) {
        this.mouth = {
          x: a.x + dx * u + 8.5 * dz,
          z: a.z + dz * u - 8.5 * dx,
          y: r.yA + ((r.yB - r.yA) * u) / length + 18.5,
          dx,
          dz,
        }
      }
      const lamp = (x, y, z, w, h, d, color, angle) => {
        if (y < r.yA + 1 || color === 0xb93b19 || color === 0x29314c) return
        const matrix = new T.Matrix4()
          .makeRotationY(-angle)
          .scale(new T.Vector3(w + 0.055, h + 0.055, d + 0.055))
          .setPosition(x, y + h / 2, z)
        const warm = color === 0xee8113
        lamps.push({
          matrix,
          offset: x * 0.012,
          brightness: warm ? 0.45 : color === 0xffbf12 ? 0.8 : 1.25,
        })
      }
      if (!r.mappedDragon) drawDragon(r, lamp)
      // Run lights along the bridge as well as on the sculpture.
      for (let d = 2; d < length; d += 4) {
        const side = r.width / 2 + 0.85
        const y = r.yA + ((r.yB - r.yA) * d) / length + 1.1
        lamp(
          a.x + dx * d - dz * side,
          y,
          a.z + dz * d + dx * side,
          2.8,
          0.26,
          0.42,
          0xffffff,
          Math.atan2(dz, dx),
        )
      }
    }
    this.lamps = lamps
    this.mesh = new T.InstancedMesh(
      litCube(),
      new T.MeshBasicMaterial({ toneMapped: false, fog: false, vertexColors: true }),
      lamps.length + particles,
    )
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    lamps.forEach(({ matrix }, i) => this.mesh.setMatrixAt(i, matrix))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.active = false
    this.streetlights = false
    this.matrix = new T.Matrix4()
    this.tint = new T.Color()
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }

  setStreetlights(on) {
    if (this.streetlights === on) return
    this.streetlights = on
    if (!this.active) this.restoreLighting()
  }

  restoreLighting() {
    this.mesh.visible = this.streetlights
    if (!this.streetlights) return
    // The steady color only needs uploading once, even during a sky fade.
    this.mesh.count = this.lamps.length
    this.lamps.forEach(({ brightness }, i) => {
      this.mesh.setColorAt(i, this.tint.copy(yellow).multiplyScalar(brightness))
    })
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }

  play(day, time, paused, stamp = Date.now()) {
    const changed = this.day !== day
    if (!changed && paused) return
    if (changed) {
      this.day = day
      this.start = time
    }
    const date = Math.floor((stamp + 7 * 3600000) / 86400000)
    if (changed || this.date !== date) {
      this.date = date
      this.scheduled = showNight(stamp, day.type)
    }
    // In live mode join at the actual local second. A selected hour starts
    // after the traffic warm-up and follows playback, including pauses.
    const seconds =
      day.hour === 'auto'
        ? (stamp % 86400000) / 1000 - 14 * 3600
        : (day.hour - 21) * 3600 + time - this.start
    this.update(this.scheduled && (day.hour === 'auto' || day.hour >= 21) ? seconds : -1)
  }

  update(seconds) {
    const phase = showPhase(seconds)
    const mesh = this.mesh
    if (!phase) {
      if (this.active) {
        this.active = false
        this.restoreLighting()
      }
      return
    }
    this.active = true
    mesh.visible = true
    mesh.count = this.lamps.length
    const shift = seconds / 3
    this.lamps.forEach(({ offset, brightness }, i) => {
      const wave = (shift + offset) % gradient.length
      const k = Math.floor(wave < 0 ? wave + gradient.length : wave)
      this.tint.copy(gradient[k]).lerp(gradient[(k + 1) % gradient.length], wave - Math.floor(wave))
      mesh.setColorAt(i, this.tint.multiplyScalar(brightness))
    })
    if (this.mouth && phase.kind !== 'lights') this.jet(phase)
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }

  jet({ kind, age, round }) {
    const fire = kind === 'fire'
    const { x, y, z, dx, dz } = this.mouth
    const life = fire ? 1.35 : 3.15
    for (let i = 0; i < particles; i++) {
      const seed = i + particles * round
      const t = (age + hash(seed) * life) % life
      const emitted = age - t
      if (emitted < 0 || emitted > (fire ? 2.25 : 51.85)) continue
      const p = t / life,
        spread = hash(seed + 1200)
      const angle = hash(seed + 2400) * Math.PI * 2
      const spark = fire && i % 7 === 0
      const radius = (spark ? 9 : fire ? 5 : 3.5) * p * Math.sqrt(spread)
      const side = radius * Math.cos(angle)
      const forward = fire
        ? (32 + 9 * hash(seed + 3600)) * (1 - Math.exp(-1.8 * t))
        : t * (13 + 2 * spread)
      const up =
        radius * Math.sin(angle) +
        (fire ? 5 * t * t + p * Math.sin(9 * emitted) : 8 * t - 4.9 * t * t)
      if (y + up < 5) continue
      const size = spark ? 0.5 : fire ? (1.35 + 1.4 * p) * (1 - p ** 4) : 0.44 + 0.55 * (1 - spread)
      this.matrix
        .makeScale(size, size, size)
        .setPosition(x + forward * dx - side * dz, y + up, z + forward * dz + side * dx)
      const color = fire
        ? p < 0.24
          ? 0xfffaca
          : spark || p + spread * 0.35 < 0.86
            ? 0xffba22
            : 0xff4912
        : spread < 0.4
          ? 0xeaffff
          : spread < 0.75
            ? 0x75dfff
            : 0x269fff
      this.mesh.setMatrixAt(this.mesh.count, this.matrix)
      this.mesh.setColorAt(this.mesh.count++, this.tint.setHex(color))
    }
  }
}
