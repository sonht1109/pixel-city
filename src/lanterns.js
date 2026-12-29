import * as T from 'three'
import { rng } from './map.js'
import { dropOffLane } from './festival-trips.js'
import { festivalPhase } from './yi-peng.js'
import { Festival, audienceBuilder, solid, voxel } from './festival.js'

const gold = 0xffae38
const flame = 0xfff5a0

// The seating and pagoda are illustrative. Leave wide aisles between blocks
// and keep launch positions clear of the spire, stalls and access road.
function grounds(box, candle) {
  box(0, 0.09, 0, 141, 0.14, 96, 0x544046)
  box(0, 0.18, 0, 5, 0.06, 96, 0x9e3938)
  for (const z of [-40, 40, 0]) {
    box(0, 0.18, z, 140, 0.05, 3, 0x904236)
    for (let x = -66; x <= 66; x += 2) {
      for (const side of [-1, 1]) box(x, 0.42, z + side * 1.4, 0.31, 0.48, 0.31, candle)
    }
  }
  for (const s of [-1, 1]) {
    for (let x = -60; x <= 60; x += 10) {
      if (!x) continue
      const z = s * 45
      // Lantern market, with striped stepped awnings.
      const roof = x % 20 ? 0xaa3646 : 0x227878
      box(x, 1, z, 7, 1.75, 3, 0x72383a)
      box(x, 2.4, z, 6.5, 1.15, 2.7, candle)
      for (let i = 0; i < 4; i++) {
        box(x, 3.25 + i * 0.48, z, 8.4, 0.5, 5.8 - i * 1.4, i === 0 ? gold : roof)
      }
    }
    for (let z = -40; z <= 40; z += 2) {
      const h = 6 - 1.3 * Math.abs(Math.sin((z * Math.PI) / 20))
      // Keep the center of each side gate open to walkers.
      if (z && z % 20 === 0) box(s * 65, 3, z, 0.35, 6, 0.35, 0x894634)
      box(s * 65, h, z, 0.12, 0.12, 2.1, 0x391e35)
      box(s * 65, h - 0.6, z, 0.95, 1.1, 0.95, z % 4 ? 0xff5640 : candle)
    }
  }
  // Whitewashed stepped base, bell, gilded rings and finial.
  let y = 0.2
  const tier = (width, h, color) => {
    box(0, y + h / 2, -26, width, h, width, color)
    y += h
  }
  for (let i = 0; i < 4; i++) {
    tier(21 - 2 * i, 1.1, 0xffe3b0)
    tier(21.4 - 2 * i, 0.29, gold)
  }
  for (const w of [13, 11, 10, 9, 8, 6]) tier(w, 1.45, w === 11 ? flame : gold)
  for (let i = 0; i < 10; i++) {
    tier(5 - 0.45 * i, 0.7, gold)
    tier(5.4 - 0.45 * i, 0.24, flame)
  }
  tier(0.39, 3, gold)
  tier(0.72, 0.72, flame)
}

function audience(boxes, fraction, candles) {
  const random = rng(426)
  const { guests, add } = audienceBuilder(boxes, random, candles)
  const sites = []
  for (let row = -17; row <= 17; row++) {
    if (!row) continue
    for (let col = -32; col <= 32; col++) {
      if (col % 11 === 0) continue
      const x = col * 1.9 + (random() - 0.5) * 0.91 + Math.sign(col) * 1.6
      const z = row * 2.05 + (random() - 0.5) * 0.94 + Math.sign(row)
      if (Math.abs(x) < 13 && z < -12) continue
      const present = random() < fraction
      if (present || !fraction) sites.push({ x, z })
      add(x, z, present)
    }
  }
  return { guests, sites }
}

export class LanternFestival extends Festival {
  constructor(state, density, glowMap, traffic = 0.75) {
    const boxes = []
    const box = (...args) => boxes.push(args)
    grounds(box, state.candles ? flame : gold)
    dropOffLane(box)
    const { guests, sites } = audience(boxes, density, state.candles)
    super(boxes, guests, density, traffic)
    this.glowMap = glowMap
    this.sites = sites
    // Set the field back from the approach road south of the arrival pin.
    this.group.position.set(state.x, 0, state.z - 24)
    this.phaseAt = festivalPhase
    this.seek(state.hour)
  }

  play(seconds) {
    super.play(seconds)
    if (this.phase.release && !this.lanterns) this.createLanterns()
    if (this.lanterns) {
      this.lanterns.visible = this.phase.release
      this.glow.visible = this.phase.release
    }
  }

  createLanterns() {
    const { glowMap, sites } = this
    const tint = new T.Color()

    const random = rng(197)
    const total = 960
    const lanterns = (this.lanterns = solid(voxel(true), total))
    const glow = (this.glow = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        map: glowMap,
        color: 0xff6817,
        transparent: true,
        opacity: 0.37,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
      total,
    ))
    this.group.add(lanterns, glow)
    for (const mesh of [lanterns, glow]) {
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    this.flights = Array.from({ length: total }, (_, i) => {
      lanterns.setColorAt(i, tint.setRGB(1, 0.54 + random() * 0.46, 0.55 + random() * 0.45))
      return {
        ...sites[Math.floor(random() * sites.length)],
        offset: random() * 60,
        speed: 1.12 + random() * 0.55,
        wind: random() * 0.55,
        size: 0.99 + random() * 0.61,
      }
    })
  }

  update(time, camera, lighting) {
    super.update(time)
    if (!this.phase.release) return
    this.glow.visible = lighting
    const m = this.matrix
    this.flights.forEach((site, i) => {
      const age = (time + site.offset) % 60
      const drift = Math.sin(i + age * 0.45)
      const x = site.x + age * site.wind + drift * 0.6
      const z = site.z - age * 0.21 + drift * 0.34
      const y = 2.8 + age * site.speed
      const size = site.size * Math.min(1, age + 0.3, (60 - age) / 6)
      m.makeScale(size, size * 1.38, size).setPosition(x, y, z)
      this.lanterns.setMatrixAt(i, m)
      if (lighting) {
        m.makeRotationFromQuaternion(camera.quaternion).scale(
          this.scale.setScalar(size * (5 + drift * 0.3)),
        )
        this.glow.setMatrixAt(i, m.setPosition(x, y, z))
      }
    })
    this.lanterns.instanceMatrix.needsUpdate = true
    if (lighting) this.glow.instanceMatrix.needsUpdate = true
  }
}
