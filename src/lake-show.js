import { AdditiveBlending, Color } from 'three'
import { rng } from './map.js'
import { Festival, solid, voxel } from './festival.js'
import { Fireworks, rise } from './fireworks.js'
import { seatGuests, prepareCheers, cheer } from './lake-crowd.js'
import { path } from './festival-trips.js'
import {
  hanoiPhase,
  showEnd,
  clearBy,
  gates,
  lastCall,
  lakeAngle,
  shuttleDistance,
} from './hanoi.js'

const gold = 0xffcf50
const pink = 0xff4686
const ice = 0x4feeff
const navy = 0x28204c

// Local x runs north along Đinh Tiên Hoàng. The three paths thread
// between the two rows of trees, then join the floating boardwalk.
// Set the deck back from the tree canopies while keeping the stops on the road.
const setback = 6
const lane = 44 + setback
const west = -91
const east = 55
const mainDoor = [0, lane - 1.2]
const sideDoor = (side) => [(side < 0 ? west : east) + 4.08, lane - 0.9]
const walk = 22.5
const column = 1.44
const aisleSpacing = 12 * column
function entrance(door, offset) {
  const x = door === mainDoor ? 1 : door[0]
  return [door, [x + offset, lane - 5], [x + offset, walk + offset]]
}
function routeTo({ x, z }, ride, offset, onFoot = false) {
  const side = Math.sign(x)
  const entry = entrance(ride ? mainDoor : sideDoor(side), offset)
  // Turn onto the lakeside pavement before reaching the bus door.
  if (onFoot) entry[0] = [side * shuttleDistance, lane - 5 + offset]
  const aisle = (Math.abs(x) < aisleSpacing / 2 ? 0 : side * aisleSpacing) + offset * 0.55
  const row = z + 0.7
  return path([...entry, [aisle, walk + offset], [aisle, row], [x, row], [x, z]])
}
const circuit = {
  open: gates,
  lastCall,
  arrivals: -gates - 6 * 60,
  finale: showEnd,
  busCapacity: 20,
  walkWindow: 60,
  routeTo,
  // One in five leaves early. After the finale some walk home by choice,
  // and anyone who can't get a seat takes the same way out.
  pickupTime(draw) {
    if (draw < 0.2) return 120 + (showEnd - 120) * (draw / 0.2)
    if (draw >= 0.7) return null
    const rush = showEnd + 75
    return rush + (lastCall - rush) * ((draw - 0.2) / 0.5)
  },
  shuttles: showEnd - 60,
  approach: shuttleDistance,
  exit: shuttleDistance,
  west,
  east,
  position(x) {
    if (Math.abs(x) <= shuttleDistance) return { x, z: lane, y: 0, angle: 0 }
  },
  marketRoutes: Array.from({ length: 6 }, (_, i) => {
    const offset = ((i % 3) - 1) * 0.65
    return path([
      ...entrance(sideDoor(i % 2 ? 1 : -1), offset),
      ...entrance(mainDoor, offset).reverse(),
    ])
  }),
}

function promenade(box) {
  const south = sideDoor(-1)[0],
    north = sideDoor(1)[0]
  box((south + north) / 2, 0.11, walk, north - south + 5, 0.22, 4, 0x645078)
  for (let x = -85; x < 60; x += 3) {
    if (Math.abs(x) > 36) box(x, 0.52, walk - 1.8, 0.35, 0.7, 0.35, gold)
  }
  for (const x of [south, 1, north]) {
    box(x, 0.11, (walk + lane - 4) / 2, 3.8, 0.22, lane - 4 - walk, 0x645078)
    box(x, 0.11, lane - 4, 9, 0.22, 3, 0x645078)
    box(x, 0.24, lane - 2.6, 9, 0.06, 0.25, gold)
    for (const side of [-1, 1]) box(x + side * 2.1, 2.3, 24, 0.45, 4.6, 0.45, navy)
    box(x, 4.6, 24, 5, 0.7, 0.7, x === 1 ? pink : ice)
  }
}

// A floating stage facing the east promenade. Local +z points towards the crowd.
function stage(boxes, density) {
  const box = (...parts) => boxes.push(parts)
  promenade(box)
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
  return seatGuests(boxes, density, column)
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

export class LakeShow extends Festival {
  constructor(state, density, traffic = 0.75) {
    const boxes = []
    const guests = stage(boxes, density)
    super(boxes, guests, density, traffic, circuit)
    this.group.position.set(
      state.x - setback * Math.sin(lakeAngle),
      0,
      state.z - setback * Math.cos(lakeAngle),
    )
    this.group.rotation.y = lakeAngle
    this.year = state.year
    this.midnight = state.midnight
    this.sticks = prepareCheers(guests)
    this.group.add(this.sticks)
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
    this.seconds = Math.min(seconds, clearBy)
    this.updateAttendance(this.seconds)
    cheer(this, this.seconds, lighting)
    this.phase = hanoiPhase(this.seconds, this.year)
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
