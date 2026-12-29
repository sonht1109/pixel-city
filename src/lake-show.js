import { AdditiveBlending, Color } from 'three'
import { rng } from './map.js'
import { FestivalScene, audienceBuilder, solid, voxel } from './festival.js'
import { Fireworks, rise } from './fireworks.js'
import { hanoiPhase, showEnd } from './hanoi.js'

const gold = 0xffcf50
const pink = 0xff4686
const ice = 0x4feeff
const navy = 0x28204c

// A floating stage facing the east promenade. Local +z points towards the crowd.
function stage(boxes, density) {
  const random = rng(3112)
  const box = (...parts) => boxes.push(parts)
  box(0, 0, 9, 72, 0.44, 24, 0x473869)
  box(0, 1, -9, 72, 2, 14, navy)
  box(0, 1.6, -2, 72, 0.6, 0.4, gold)
  box(0, 11, -12, 34, 18, 2, navy)
  for (const y of [3, 19]) box(0, y, -10.9, 34, 0.5, 0.4, ice)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const height = 21 - i * 2.7
      const x = side * (18 + i * 3)
      const z = -11 + i
      box(x, height / 2 + 2, z, 2.6, height, 2.5, 0x754caa)
      box(x, height + 2, z, 2.6, 0.8, 2.5, gold)
      box(x, height / 2 + 2, z + 1.3, 0.9, height, 0.4, i % 2 ? pink : ice)
    }
    for (let i = 0; i < 12; i++) {
      box(side * 35, 0.7, i * 2 - 2, 0.5, 1, 0.5, i % 2 ? gold : pink)
    }
  }
  const { guests, add } = audienceBuilder(boxes, random)
  for (let row = 0; row < 14; row++)
    for (let col = -23; col <= 23; col++) {
      if (col % 12 === 0) continue
      add(col * 1.44 + random() * 0.4, row * 1.4 + random() * 0.4, random() < density)
    }
  return guests.length
}

// Seven-segment display on the stage, readable even with the tools hidden.
const digits = [
  'abcdef',
  'bc',
  'abdeg',
  'abcdg',
  'bcfg',
  'acdfg',
  'acdefg',
  'abc',
  'abcdefg',
  'abcdfg',
]
const segments = {
  a: [0, 5],
  b: [2.5, 2.5],
  c: [2.5, -2.5],
  d: [0, -5],
  e: [-2.5, -2.5],
  f: [-2.5, 2.5],
  g: [0, 0],
}

export class LakeShow extends FestivalScene {
  constructor(state, density) {
    const boxes = []
    const guests = stage(boxes, density)
    super(boxes, 0)
    this.crowd = guests
    this.walkers = []
    this.group.position.set(state.x, 0, state.z)
    this.group.rotation.y = 1.44
    this.year = state.year
    this.midnight = state.midnight
    this.screen = solid(voxel(), 28)
    this.screen.frustumCulled = false
    this.group.add(this.screen)
    this.rockets = Array.from({ length: 5 }, () => new Fireworks())
    for (const rocket of this.rockets) this.group.add(rocket.mesh)
    this.tint = new Color()
    this.reflections = solid(voxel(), 300)
    Object.assign(this.reflections.material, {
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    this.group.add(this.reflections)
    const random = rng(101)
    for (let i = 0; i < 300; i++) {
      const x = ((i % 5) - 2) * 27 + (random() - 0.5) * 21
      this.reflections.setMatrixAt(
        i,
        this.matrix
          .makeScale(1 + random() * 6, 0.05, 0.8)
          .setPosition(x, 0.15, -84 + random() * 62),
      )
    }
    this.seek(state.hour)
  }

  seek(hour) {
    this.hour = hour
    this.start = null
    // Minute ticks update the city clock, but must not seek a paused live show.
    if (this.midnight != null && this.phase) return
    this.play(this.elapsed(0), false)
  }

  display(value) {
    if (this.value === value) return
    this.value = value
    const text = String(value)
    const screen = this.screen
    screen.count = 0
    for (let i = 0; i < text.length; i++) {
      for (const segment of digits[text[i]]) {
        const [x, y] = segments[segment]
        const offset = (i - (text.length - 1) / 2) * 8
        screen.setMatrixAt(
          screen.count,
          this.matrix
            .makeScale(x ? 1.35 : 5, x ? 4.7 : 1.35, 0.5)
            .setPosition(x + offset, y + 11, -10.7),
        )
        screen.setColorAt(screen.count++, this.tint.setHex(gold))
      }
    }
    screen.instanceMatrix.needsUpdate = screen.instanceColor.needsUpdate = true
  }

  elapsed(delta) {
    return this.midnight == null
      ? Math.round(this.hour * 3600) - 86400 + delta
      : (Date.now() - this.midnight) / 1000
  }

  update(time, camera, lighting, paused) {
    this.start ??= time
    this.play(paused ? this.seconds : this.elapsed(time - this.start), lighting)
  }

  play(seconds, lighting) {
    this.seconds = Math.min(seconds, showEnd)
    this.phase = hanoiPhase(this.seconds, this.year)
    this.group.visible = seconds < showEnd
    this.guests = this.group.visible ? this.crowd : 0
    this.display(this.phase.countdown ?? this.year)
    this.reflections.visible = lighting && !!this.phase.set
    if (!this.reflections.visible) {
      for (const rocket of this.rockets) rocket.reset()
      return
    }
    // The centre shell opens on the stroke of midnight, with ascending pairs on both sides.
    this.rockets.forEach((rocket, i) => {
      const offset = i - 2
      const elapsed = seconds + rise - Math.abs(offset) * 0.42
      rocket.shell(elapsed, i, this.year, 1, {
        x: offset * 27,
        z: -84,
        height: i % 2 ? 20 : 44,
        radius: i % 2 ? 13 : 21,
      })
    })
    for (let i = 0; i < 300; i++) {
      const rocket = this.rockets[i % 5]
      const light = rocket.flash * (0.24 + 0.21 * Math.sin(seconds * 4 + i * 17))
      this.reflections.setColorAt(i, this.tint.setHex(rocket.flare).multiplyScalar(light))
    }
    this.reflections.instanceColor.needsUpdate = true
  }
}
