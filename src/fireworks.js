import * as T from 'three'

const palettes = {
  'yi-peng': [0xffc451, 0xff6633, 0xffecac],
  'new-year': [0x12dfff, 0x9940ff, 0xffbd21],
  tet: [0xff1b0d, 0xffaa0d, 0xff3276],
}
const rise = 0.9
const lifetime = 1.85
const sparks = 72
const trail = 5

// One rocket at a time. A single instanced mesh holds the rocket, then the
// sparks and their fading trails. All motion uses the city's simulation clock.
export class Fireworks {
  constructor(random = Math.random) {
    this.random = random
    const material = new T.MeshBasicMaterial({
      // Screen blending keeps the color of overlapping trails.
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcColorFactor,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
    this.mesh = new T.InstancedMesh(new T.BoxGeometry(), material, sparks * trail)
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.matrix = new T.Matrix4()
    this.tint = new T.Color()
    this.center = new T.Vector3()
    this.reset()
  }

  reset() {
    this.mesh.visible = false
    this.theme = null
    this.particles = null
  }

  launch(camera) {
    const random = this.random
    const colors = palettes[this.theme]
    const main = Math.floor(random() * colors.length)
    const angle = random() * Math.PI * 2
    this.radius = Math.min(camera.top, camera.right) * (0.25 + random() * 0.1)
    // Pick a visible spot above the roofs, then stay there as the camera moves.
    const x = (random() < 0.5 ? -1 : 1) * (0.25 + random() * 0.29)
    const y = 0.12 + random() * 0.23
    this.center.set(x, y, 0).unproject(camera)
    const back = camera.getWorldDirection(new T.Vector3()).negate()
    const height = Math.max(40, camera.top * 0.68)
    this.center.addScaledVector(back, (height - this.center.y) / back.y)

    // Evenly spaced directions on a sphere, with a shorter contrasting inner burst.
    this.particles = Array.from({ length: sparks }, (_, i) => {
      const inner = i % 4 === 0
      const a = angle + i * Math.PI * (3 - Math.sqrt(5))
      const vertical = (2 * i + 1) / sparks - 1
      const horizontal = Math.sqrt(1 - vertical * vertical)
      const direction = new T.Vector3(horizontal * Math.cos(a), vertical, horizontal * Math.sin(a))
      return {
        velocity: direction.multiplyScalar(this.radius * ((inner ? 0.43 : 0.86) + random() * 0.2)),
        color: colors[(main + (inner ? 1 : 0)) % colors.length],
        life: lifetime * (0.68 + random() * 0.32),
      }
    })
  }

  pixel(x, y, z, size, color, brightness) {
    const mesh = this.mesh
    this.matrix.makeScale(size, size, size).setPosition(x, y, z)
    mesh.setMatrixAt(mesh.count, this.matrix)
    mesh.setColorAt(mesh.count++, this.tint.setHex(color).multiplyScalar(brightness))
  }

  update(theme, time, camera) {
    if (theme !== this.theme) {
      this.reset()
      this.theme = theme
      if (theme) this.start = time + 2 + this.random() * 2
    }
    if (!theme || time < this.start) return
    const t = time - this.start
    if (t >= rise + lifetime) {
      this.mesh.visible = false
      this.particles = null
      this.start = time + 8 + this.random() * 12
      return
    }
    if (!this.particles) this.launch(camera)
    const { x, y, z } = this.center
    const size = this.radius * 0.05
    this.mesh.count = 0
    if (t < rise) {
      for (let i = 0; i < 14; i++) {
        const u = (t - 0.016 * i) / rise
        if (u < 0) break
        const h = y * u * (1.5 - 0.5 * u)
        this.pixel(x, h, z, size * (1 - i / 16), i ? 0xff991c : 0xfff5c4, 1 - i / 14)
      }
    } else {
      for (const { velocity: v, color, life } of this.particles) {
        for (let i = 0; i < trail; i++) {
          const age = t - rise - 0.058 * i
          if (age < 0) break
          if (age >= life) continue
          const fade = (1 - i / trail) * (1 - (age / life) ** 2)
          const distance = 1 - Math.exp(-2.6 * age)
          const fall = 4.9 * age ** 2
          this.pixel(
            x + v.x * distance,
            y + v.y * distance - fall,
            z + v.z * distance,
            size * Math.sqrt(fade),
            color,
            fade ** 3,
          )
        }
      }
    }
    this.mesh.visible = this.mesh.count > 0
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true
  }
}
