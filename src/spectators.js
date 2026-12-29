import { Euler } from 'three'
import { sides, skins } from './palette.js'
import { shirts } from './festival.js'

const deck = 0.22
const leg = 0.34
export const arm = 0.86

// Keep the seat separate from the travel coordinates, which change on every step.
// The resting boxes are also the poses Festival restores on arrival or a time jump.
export function seatedAudience(boxes, random, candles = false) {
  const guests = []
  const pick = (values) => values[Math.floor(random() * values.length)]
  const box = (...parts) => boxes.push(parts) - 1
  function add(x, z, present) {
    const skin = pick(skins)
    const shirt = pick(shirts)
    const h = 0.88 + random() * 0.25
    const energy = random()
    if (!present) return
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
    if (candles && energy < 0.35) box(x + 0.48, deck + 0.18, z - 0.39, 0.19, 0.33, 0.19, 0xfff5a0)
    guests.push({ x, z, skin: skins.indexOf(skin), first, limit: boxes.length, seat })
  }

  return { guests, add }
}

export function standingShoulder(seat) {
  return deck + 2 * leg + 0.67 * seat.h
}

export function poseBody({ field, matrix, scale }, seat, up, hop, bend) {
  const { x, z, h, limbs, shirtBox, head, hair } = seat
  const box = (id, x, y, z, w, h, d, tilt = 0) => {
    matrix
      .makeRotationX(tilt)
      .scale(scale.set(w, h, d))
      .setPosition(x, y, z)
    field.setMatrixAt(id, matrix)
  }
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
  }
  return hip + 0.67 * h
}

const rotation = new Euler()
export function poseArm({ field, matrix, scale }, seat, limb, shoulder, reach, spread, stick = 0) {
  const pivot = seat.x + limb.side * 0.43
  matrix.makeRotationFromEuler(rotation.set(reach, 0, spread))
  // The hand is at the end of the arm's local -Y axis.
  const dx = -matrix.elements[4],
    dy = -matrix.elements[5],
    dz = -matrix.elements[6]
  matrix.setPosition(pivot + (dx * arm) / 2, shoulder + (dy * arm) / 2, seat.z + (dz * arm) / 2)
  matrix.scale(scale.set(0.21, arm, 0.24))
  field.setMatrixAt(limb.arm, matrix)
  if (stick) {
    const end = arm + stick / 2
    return matrix
      .makeRotationFromEuler(rotation)
      .scale(scale.set(stick * 0.45, stick, stick * 0.45))
      .setPosition(pivot + dx * end, shoulder + dy * end, seat.z + dz * end)
  }
}
