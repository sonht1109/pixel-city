import { Color, DynamicDrawUsage, MathUtils } from 'three'
import { seatedAudience, poseBody, poseArm } from './spectators.js'
import { solid, voxel } from './festival.js'
import { leaveSeatAt } from './festival-trips.js'
import { rng } from './map.js'

const cheerEnd = 4 * 60
const lights = [0xffdd59, 0x54faff, 0xff659e, 0xfff5ce].map((color) =>
  new Color(color).multiplyScalar(2),
)
const { smoothstep } = MathUtils

export function seatGuests(boxes, density, spacing) {
  const random = rng(3112)
  const { guests, add } = seatedAudience(boxes, random)
  for (let row = 0; row < 14; row++) {
    for (let col = -23; col <= 23; col++) {
      if (col % 12 === 0) continue
      const x = col * spacing + random() * 0.4
      const z = row * 1.4 + random() * 0.4
      add(x, z, random() < density)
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
  const { field, sticks, trips } = show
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
  const beat = Math.round(seconds)
  const finale = beat === 0
  const afterMidnight = smoothstep(seconds, 4, 16)
  for (let i = 0; i < trips.guests.length; i++) {
    const guest = trips.guests[i]
    const { seat } = guest
    if (!guest.standing) continue
    const { x, energy, limbs, lower, leaving } = seat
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
    const shoulder = poseBody(show, seat, up, hop, bend)
    for (const limb of limbs) {
      const { side } = limb
      // Rotate about each shoulder. Some guests pump a fist while waving
      // the other hand high, then stretch both arms up on the big jump.
      const lead = side === (guest.style & 4 ? 1 : -1)
      const phase = seconds * (7 + energy * 3) + i + side
      const wave = Math.sin(phase)
      const pump = !lead && energy < 0.55
      const swing = pump ? 1.28 + 0.92 * wave : 0.33 + 0.4 * wave
      const reach = hands * (Math.PI - swing * (1 - 1.55 * hop))
      const spread = side * hands * (0.18 + 0.21 * Math.cos(phase))
      const length = lighting && lead ? 0.64 * smoothstep(hands, 0.65, 1) : 0
      const stick = poseArm(show, seat, limb, shoulder, reach, spread, length)
      if (stick) {
        sticks.setColorAt(sticks.count, seat.light)
        sticks.setMatrixAt(sticks.count++, stick)
      }
    }
  }
  field.instanceMatrix.needsUpdate = true
  sticks.visible = sticks.count > 0
  if (sticks.visible) sticks.instanceMatrix.needsUpdate = sticks.instanceColor.needsUpdate = true
}
