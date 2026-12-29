import { Color, DynamicDrawUsage, Euler, MathUtils } from 'three'
import { sides, skins } from './palette.js'
import { shirts, solid, voxel } from './festival.js'
import { leaveSeatAt } from './festival-trips.js'
import { rng } from './map.js'

const cheerEnd = 4 * 60
const deck = 0.22
const leg = 0.34
const arm = 0.86
const lights = [0xffdd59, 0x54faff, 0xff659e, 0xfff5ce].map((color) =>
  new Color(color).multiplyScalar(2),
)
const { smoothstep } = MathUtils

// Keep the seat separate from the travel coordinates, which change on every step.
// The resting boxes are also the poses Festival restores on arrival or a time jump.
export function seatGuests(boxes, density, spacing) {
  const guests = []
  const random = rng(3112)
  const pick = (values) => values[Math.floor(random() * values.length)]
  const box = (...parts) => boxes.push(parts) - 1
  for (let row = 0; row < 14; row++) {
    for (let col = -23; col <= 23; col++) {
      if (col % 12 === 0) continue
      const x = col * spacing + random() * 0.4
      const z = row * 1.4 + random() * 0.4
      const present = random() < density
      const skin = pick(skins)
      const shirt = pick(shirts)
      const h = 0.88 + random() * 0.25
      const energy = random()
      if (!present) continue
      const first = box(x, deck + 0.02, z, 1.12, 0.04, 0.89, 0x342331)
      const hip = deck + leg
      const limbs = sides.map((side) => ({
        side,
        shin: box(x + side * 0.17, deck + leg / 2, z - leg, 0.24, leg, 0.26, 0x28253e),
        thigh: box(x + side * 0.17, hip, z - leg / 2, 0.25, 0.25, leg, 0x28253e),
        arm: box(x + side * 0.43, hip + 0.67 * h - arm / 2, z, 0.21, arm, 0.24, skin),
      }))
      const shirtBox = box(x, hip + 0.37 * h, z, 0.7, 0.79 * h, 0.51, shirt)
      const head = box(x, hip + 1.02 * h, z, 0.63, 0.61, 0.63, skin)
      const hair = box(x, hip + 1.29 * h, z, 0.7, 0.29, 0.7, 0x2d1d2a)
      const seat = { x, z, h, energy, limbs, shirtBox, head, hair }
      guests.push({ x, z, skin: skins.indexOf(skin), first, limit: boxes.length, seat })
    }
  }
  return guests
}

export function prepareCheers(guests) {
  const sticks = solid(voxel(), guests.length)
  sticks.frustumCulled = false
  sticks.instanceMatrix.setUsage(DynamicDrawUsage)
  for (const guest of guests) {
    const { seat } = guest
    seat.light = lights[guest.style % lights.length]
    const leave = leaveSeatAt(guest)
    // Early riders lower their arms just before walking out. Everyone
    // else takes a few more seconds to sit and watch the fireworks.
    seat.leaving = leave <= cheerEnd
    seat.lower = seat.leaving ? leave - 5 : MathUtils.lerp(15, cheerEnd - 9, seat.energy)
  }
  return sticks
}

// The crowd rises in a wave at ten. Each beat has a short knee bend,
// a ballistic hop and a soft landing. Everyone peaks together at midnight.
export function cheer(show, seconds, lighting) {
  const { field, sticks, matrix, scale, trips } = show
  const active = seconds >= -10 && seconds < cheerEnd
  sticks.count = 0
  sticks.visible = false
  if (!active) {
    // On a seek, leave any guests who are walking or already gone hidden.
    if (show.cheering) {
      for (const guest of trips.guests) if (guest.standing) show.setStanding(guest, true)
      show.cheering = false
    }
    return
  }
  show.cheering = true
  const rotation = new Euler()
  const beat = Math.round(seconds)
  const finale = beat === 0
  const afterMidnight = smoothstep(seconds, 4, 16)
  const box = (id, x, y, z, w, h, d, tilt = 0) => {
    matrix
      .makeRotationX(tilt)
      .scale(scale.set(w, h, d))
      .setPosition(x, y, z)
    field.setMatrixAt(id, matrix)
  }
  for (let i = 0; i < trips.guests.length; i++) {
    const guest = trips.guests[i]
    const { seat } = guest
    if (!guest.standing) continue
    const { x, z, h, energy, limbs, shirtBox, head, hair, lower, leaving } = seat
    if (!leaving && seconds >= lower + 9) {
      if (seat.animated) show.setStanding(guest, true)
      seat.animated = false
      continue
    }
    seat.animated = true
    const delay = (x + 34) * 0.006 + energy * 0.18
    const rise = smoothstep(seconds + 10 - delay, 0, 0.38)
    const hands = rise * (1 - smoothstep(seconds, lower, lower + 3))
    const up = leaving ? rise : rise * (1 - smoothstep(seconds, lower + 6, lower + 9))
    const offset = finale ? 0 : (energy - 0.5) * 0.16
    const t = seconds - beat - offset
    const duration = finale ? 0.7 : 0.38 + energy * 0.22
    const half = duration / 2
    // After the countdown, individual guests bounce on occasional beats.
    const bounce = (beat + i) % (4 + (guest.style % 5)) === 0 ? 0.55 : 0
    const intensity = hands * (1 - afterMidnight * (1 - bounce))
    const hop = intensity * 4.905 * Math.max(0, half * half - t * t)
    // Fold shins and thighs in opposite directions so planted feet stay put.
    const contact = (Math.abs(t) - half) / 0.12
    const bend = contact > 0 && contact < 1 ? 0.64 * intensity * Math.sin(Math.PI * contact) : 0
    const angle = ((1 - up) * Math.PI) / 2 + bend
    const knee = leg * Math.sin(angle)
    const foot = deck + hop
    const kneeY = foot + leg * Math.cos(bend)
    const hip = kneeY + leg * Math.cos(angle)
    box(shirtBox, x, hip + 0.37 * h, z, 0.7, 0.79 * h, 0.51)
    box(head, x, hip + 1.02 * h, z, 0.63, 0.61, 0.63)
    box(hair, x, hip + 1.29 * h, z, 0.7, 0.29, 0.7)
    for (const limb of limbs) {
      const { side } = limb
      const legX = x + side * 0.17
      box(
        limb.shin,
        legX,
        (foot + kneeY) / 2,
        z - knee + (leg * Math.sin(bend)) / 2,
        0.24,
        leg,
        0.26,
        -bend,
      )
      box(limb.thigh, legX, (kneeY + hip) / 2, z - knee / 2, 0.25, leg, 0.25, angle)

      // Rotate about each shoulder. Some guests pump a fist while waving
      // the other hand high, then stretch both arms up on the big jump.
      const lead = side === (guest.style & 4 ? 1 : -1)
      const phase = seconds * (7 + energy * 3) + i + side
      const wave = Math.sin(phase)
      const pump = !lead && energy < 0.55
      const swing = pump ? 1.28 + 0.92 * wave : 0.33 + 0.4 * wave
      const reach = hands * (Math.PI - swing * (1 - 1.55 * hop))
      const spread = side * hands * (0.18 + 0.21 * Math.cos(phase))
      const shoulder = hip + 0.67 * h
      const pivot = x + side * 0.43
      matrix.makeRotationFromEuler(rotation.set(reach, 0, spread))
      // The hand and light follow the same local -Y axis as the arm.
      const dx = -matrix.elements[4],
        dy = -matrix.elements[5],
        dz = -matrix.elements[6]
      matrix.setPosition(pivot + (dx * arm) / 2, shoulder + (dy * arm) / 2, z + (dz * arm) / 2)
      matrix.scale(scale.set(0.21, arm, 0.24))
      field.setMatrixAt(limb.arm, matrix)
      if (lighting && lead && hands > 0.65) {
        const length = 0.64 * smoothstep(hands, 0.65, 1)
        const end = arm + length / 2
        matrix
          .makeRotationFromEuler(rotation)
          .scale(scale.set(length * 0.45, length, length * 0.45))
          .setPosition(pivot + dx * end, shoulder + dy * end, z + dz * end)
        sticks.setColorAt(sticks.count, seat.light)
        sticks.setMatrixAt(sticks.count++, matrix)
      }
    }
  }
  field.instanceMatrix.needsUpdate = true
  sticks.visible = sticks.count > 0
  if (sticks.visible) sticks.instanceMatrix.needsUpdate = sticks.instanceColor.needsUpdate = true
}
