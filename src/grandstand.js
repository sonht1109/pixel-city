import { AdditiveBlending, Color } from 'three'
import { rng } from './map.js'
import { Festival, audienceBuilder, solid, voxel } from './festival.js'
import { path } from './festival-trips.js'
import { Fireworks } from './fireworks.js'
import { gates, closing, lastShuttle, fireworksPhase, shuttleDistance } from './da-nang.js'

// Local x follows the east bank north. Negative z faces the water.
const lane = 24
const stop = 119
const sideDoor = (side) => [side * stop + 4.08, lane - 0.9]
const mainDoor = [0, lane - 1.2]
const circuit = {
  open: gates * 3600,
  lastCall: lastShuttle * 3600,
  arrivals: 2.5 * 3600,
  departures: 28 * 60,
  early: 19 * 3600,
  shuttles: (closing - 0.1) * 3600,
  approach: shuttleDistance,
  exit: shuttleDistance,
  west: -stop,
  east: stop,
  position(x) {
    if (Math.abs(x) <= shuttleDistance) return { x, z: lane, y: 0, angle: 0 }
  },
  routeTo({ x, z }, ride, offset) {
    const door = ride ? mainDoor : sideDoor(Math.sign(x))
    const aisle = Math.round(x / 32) * 32 + offset
    return path([door, [door[0], 17 + offset], [aisle, 17 + offset], [aisle, z], [x, z]])
  },
  marketRoutes: Array.from({ length: 6 }, (_, i) => {
    const door = sideDoor(i % 2 ? 1 : -1)
    const z = 18 + (i % 3) * 0.65
    return path([door, [door[0], z], [0, z], mainDoor])
  }),
}

const gold = 0xffc64e
const aqua = 0x37ebff
const pink = 0xff437c
const navy = 0x232341
function grounds(boxes, density) {
  const box = (...args) => boxes.push(args)
  const random = rng(717)
  const { guests, add } = audienceBuilder(boxes, random)
  box(0, 0.09, lane, shuttleDistance * 2, 0.18, 5.8, 0x343342)
  box(0, 0.12, 17, 266, 0.24, 8, 0x8a6e74)
  for (let i = -54; i <= 54; i++) box(i * 4, 0.22, 21, 2, 0.06, 0.35, gold)
  for (const x of [-stop + 4, 0, stop + 4]) {
    for (const s of [-1, 1]) box(x + s * 4, 2.6, 19, 0.6, 5, 0.6, navy)
    box(x, 5.4, 19, 9, 1, 1, aqua)
    box(x, 6, 19, 8, 0.25, 1, pink)
  }
  // Six seating blocks with stair aisles between them.
  box(0, 0.12, 1, 198, 0.24, 24, navy)
  for (let row = 0; row < 15; row++) {
    const z = row * 1.5 - 8.5,
      lift = row * 0.36
    box(0, (lift + 0.2) / 2, z, 196, lift + 0.2, 1.5, 0x35305a)
    for (let block = -3; block < 3; block++) {
      const center = block * 32 + 16
      box(center, lift + 0.21, z, 28, 0.02, 1.44, block % 2 ? 0x334896 : 0x76395b)
      for (let col = 0; col < 20; col++)
        add(center + (col - 9.5) * 1.36, z, random() < density, lift)
    }
    for (let i = -3; i <= 3; i++) box(i * 32, lift + 0.23, z, 2.9, 0.04, 0.24, gold)
  }
  for (let i = -3; i <= 3; i++) {
    for (let step = 0; step < 10; step++) {
      const height = 0.52 * (10 - step)
      box(i * 32, height / 2, 12.7 + step * 0.35, 3.5, height, 0.36, 0x795571)
    }
  }
  // Floating stage, stepped illuminated wings and a central starburst.
  box(0, 0.55, -29, 76, 1.4, 25, navy)
  box(0, 1.3, -17, 76, 0.24, 1, aqua)
  for (let i = -12; i <= 12; i++) {
    const h = 5 + 12 * Math.cos(i * 0.34) ** 2
    box(i * 2.8, h / 2 + 1, -36, 2.5, h, 1.4, 0x34316a)
    box(i * 2.8, h + 1, -36, 2.5, 0.9, 1.6, i % 2 ? aqua : pink)
    for (const z of [-35, -37]) box(i * 2.8, h / 2 + 1, z, 0.4, h, 0.5, i % 2 ? pink : aqua)
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    for (let r = 3; r < 11; r += 1.2)
      for (const z of [-32, -38])
        box(r * Math.cos(a), 13 + r * Math.sin(a), z, 1, 1, 1, i % 2 ? gold : 0xfffaca)
  }
  for (const s of [-1, 1]) {
    box(s * 28, 0.6, -13, 4, 1, 10, 0x605479)
    for (let i = 0; i < 22; i++) box(s * (5 + 4 * i), 1, -10, 0.6, 1.5, 0.6, i % 2 ? aqua : gold)
  }
  return guests
}

export class FireworksFestival extends Festival {
  constructor(state, density, traffic) {
    const boxes = []
    const guests = grounds(boxes, density)
    super(boxes, guests, density, traffic, circuit)
    this.group.position.set(state.x + 378, 0, state.z)
    this.group.rotation.y = Math.PI / 2
    this.phaseAt = fireworksPhase
    this.seek(state.hour)
    this.night = state.night
    this.rockets = Array.from({ length: 5 }, () => new Fireworks())
    for (const rocket of this.rockets) this.group.add(rocket.mesh)
    // Short broken bands of light along the water below the stage and shells.
    const random = rng(281)
    this.shimmer = solid(voxel(), 480)
    Object.assign(this.shimmer.material, {
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    this.group.add(this.shimmer)
    this.tint = new Color()
    this.ripples = Array.from({ length: 480 }, (_, i) => {
      const source = i % 8
      const stage = source >= this.rockets.length
      const distance = random()
      const x =
        (stage ? (source - 6) * 24 : (source - 2) * 22) + (random() - 0.5) * (12 + distance * 50)
      const z = stage ? -44 - distance * 110 : -413 + distance * 150
      this.shimmer.setMatrixAt(
        i,
        this.matrix.makeScale(1 + random() * 5, 0.05, 0.4 + random()).setPosition(x, 0.13, z),
      )
      return {
        source,
        color: [aqua, gold, pink][source - 5],
        strength: (1 - distance) * random() * 0.56,
      }
    })
  }

  play(seconds) {
    super.play(seconds)
    // Ramp from the promenade up to the back row, then down the stepped aisles.
    for (const walker of this.trips.walkers) {
      const { z } = walker
      walker.y = 0.04 + Math.max(0, Math.min((z + 8.5) * 0.24, (16 - z) * 1.44))
    }
  }

  update(time, camera, lighting) {
    super.update(time)
    const { set } = this.phase
    for (let i = 0; i < this.rockets.length; i++) {
      const rocket = this.rockets[i]
      if (!lighting || !set) {
        rocket.reset()
        continue
      }
      rocket.volley(time, i, this.night, set)
    }
    this.shimmer.visible = lighting
    if (!lighting) return
    this.ripples.forEach(({ source, color, strength }, i) => {
      const rocket = this.rockets[source]
      const power = rocket ? rocket.flash : 1
      const flicker = 0.6 + Math.sin(time * 3 + i * 17) * 0.4
      this.tint.setHex(color ?? rocket.flare).multiplyScalar(power * strength * flicker)
      this.shimmer.setColorAt(i, this.tint)
    })
    this.shimmer.instanceColor.needsUpdate = true
  }
}
