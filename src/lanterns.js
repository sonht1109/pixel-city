import * as T from 'three'
import { rng } from './map.js'
import { dropOffLane, leaveSeatAt } from './festival-trips.js'
import { festivalPhase, releaseHour } from './yi-peng.js'
import { Festival, solid, voxel } from './festival.js'
import { arm, seatedAudience, poseBody, poseArm, standingShoulder } from './spectators.js'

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
  const { guests, add } = seatedAudience(boxes, random, candles)
  const sites = []
  for (let row = -17; row <= 17; row++) {
    if (!row) continue
    for (let col = -32; col <= 32; col++) {
      if (col % 11 === 0) continue
      const x = col * 1.9 + (random() - 0.5) * 0.91 + Math.sign(col) * 1.6
      const z = row * 2.05 + (random() - 0.5) * 0.94 + Math.sign(row)
      if (Math.abs(x) < 13 && z < -12) continue
      const present = random() < fraction
      sites.push({ x, z })
      add(x, z, present)
    }
  }
  return { guests, sites }
}

const { smoothstep, lerp } = T.MathUtils
const overhead = 2.95
const cycle = 60
const liftTime = 5
const flightTime = cycle - liftTime

// Bring both hands forward to collect the lantern. After it leaves the
// fingertips, ease into individual waves, fist pumps and occasional jumps.
function celebrate(show, flight, elapsed, age, reach) {
  const { guest, offset, arrival, departure, wave } = flight
  const { seat, style } = guest
  const { energy, limbs } = seat
  // The first group already has a grip when the preview opens.
  const standAt = offset >= flightTime ? -1 : energy * 1.8 - 1.6
  const ready = smoothstep(elapsed - Math.max(arrival, standAt), 0, 0.6)

  // Rest between launches. Spread breaks across a wider window for guests
  // who release together, so they don't all sit down at the same time.
  const turn = Math.floor((elapsed + offset + liftTime) / cycle)
  const restAt = flightTime - 9 - ((style + turn * 7) % (wave ? 36 : 10))
  const rest = age - restAt
  const seated = smoothstep(rest, 0, 0.8) - smoothstep(rest, 6.8, 7.6)
  const armsDown = smoothstep(rest, -0.6, 0) - smoothstep(rest, 7.6, 8.2)
  // Stand in time to walk out even if the shuttle comes during a break.
  const rise = ready * (1 - seated * smoothstep(departure - elapsed, 0, 0.8))
  const hands = ready * (1 - armsDown) * smoothstep(departure - elapsed, 0, 1)
  const cheer = hands * smoothstep(age, 0, 0.6) * (1 - smoothstep(age, flightTime - 1, flightTime))
  const beat = 2.2 + energy * 2
  const t = ((age + beat / 2 - 0.6) % beat) - beat / 2
  const half = 0.16 + energy * 0.09
  const hop = cheer * 4.905 * Math.max(0, half * half - t * t)
  const contact = (Math.abs(t) - half) / 0.12
  const bend = contact > 0 && contact < 1 ? 0.54 * cheer * Math.sin(Math.PI * contact) : 0
  const shoulder = poseBody(show, seat, rise, hop, bend)
  for (const limb of limbs) {
    const phase = elapsed * (4 + energy * 3) + offset + limb.side
    const pump = limb.side === (style & 4 ? 1 : -1)
    const swing = (pump ? 0.92 : 0.33) * (1 + Math.sin(phase))
    const angle = reach * hands + cheer * (Math.PI - swing - reach)
    const spread = limb.side * cheer * (0.24 + 0.21 * Math.cos(phase))
    poseArm(show, seat, limb, shoulder, angle, spread)
  }
  return shoulder
}

export class LanternFestival extends Festival {
  constructor(state, density, glowMap, traffic = 0.75) {
    const boxes = []
    const box = (...args) => boxes.push(args)
    grounds(box, state.candles ? flame : gold)
    dropOffLane(box)
    const { guests, sites } = audience(boxes, density, state.candles)
    super(boxes, guests, density, traffic)
    this.field.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.glowMap = glowMap
    this.sites = sites
    // Set the field back from the approach road south of the arrival pin.
    this.group.position.set(state.x, 0, state.z - 24)
    this.phaseAt = festivalPhase
    this.seek(state.hour)
  }

  play(seconds) {
    const releasing = this.phase?.release
    super.play(seconds)
    if (!this.phase.release) {
      if (releasing) {
        this.lanterns.visible = this.glow.visible = false
        for (const guest of this.trips.guests) if (guest.standing) this.setStanding(guest, true)
      }
      return
    }
    if (!this.lanterns) this.createLanterns()
    this.lanterns.visible = true
    this.release(seconds - releaseHour * 3600)
  }

  createLanterns() {
    const { glowMap, sites } = this
    const tint = new T.Color()

    const random = rng(197)
    // Keep the sky show available even when pedestrians are hidden.
    const participants = this.trips.guests
    const total = participants.length || 960
    const lanterns = (this.lanterns = solid(voxel(true), total))
    const glow = (this.glow = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        map: glowMap,
        color: 0xff6817,
        transparent: true,
        opacity: total > 1000 ? 0.26 : 0.37,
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
      const guest = participants[i]
      const { x, z } = guest?.seat ?? sites[Math.floor(random() * sites.length)]
      const wave = random() < 0.19
      return {
        guest,
        x,
        z,
        arrival: guest
          ? guest.start + guest.route.length / guest.speed - releaseHour * 3600
          : -Infinity,
        departure: guest ? leaveSeatAt(guest) - releaseHour * 3600 : Infinity,
        // A larger wave at the top of each minute, with smaller launches in between.
        wave,
        offset: wave ? cycle - 1 - random() * 3 : random() * cycle,
        speed: 1.12 + random() * 0.55,
        wind: random() * 0.55,
        size: 0.99 + random() * (total > 1000 ? 0.34 : 0.61),
      }
    })
  }

  release(elapsed) {
    const { lanterns, matrix } = this
    this.flights.forEach((flight, i) => {
      const { guest, arrival, departure, offset } = flight
      // Negative ages are the lift. The same paper and glow continue into flight.
      const age = ((elapsed + offset + liftTime) % cycle) - liftTime
      const lift =
        smoothstep(age, -liftTime + 1, 0) * (1 - smoothstep(age, flightTime - 1, flightTime))
      const reach = lerp(1.44, overhead, lift)
      let shoulder = guest ? standingShoulder(guest.seat) : 1.56
      if (guest?.standing) {
        const height = celebrate(this, flight, elapsed, age, reach)
        if (age < 0) shoulder = height
      }

      // A departing guest's last lantern keeps flying, even on a time jump.
      const launch = elapsed - age
      if (launch < arrival + liftTime || launch > departure - 1 || elapsed < arrival) {
        lanterns.setMatrixAt(i, matrix.makeScale(0, 0, 0))
        return
      }
      const air = Math.max(0, age)
      const drift = (Math.sin(i + air * 0.45) - Math.sin(i)) * 0.5
      const x = flight.x + air * flight.wind + drift * 0.6
      const angle = age < 0 ? reach : overhead
      const z = flight.z - arm * Math.sin(angle) - air * 0.21 + drift * 0.34
      const size =
        lerp(0.99, flight.size, smoothstep(air, 0, 2)) *
        smoothstep(age, -liftTime, -liftTime + 1) *
        (1 - smoothstep(age, flightTime - 6, flightTime))
      const y = shoulder - arm * Math.cos(angle) + size * 0.69 + air * flight.speed
      matrix.makeScale(size, size * 1.38, size).setPosition(x, y, z)
      lanterns.setMatrixAt(i, matrix)
    })
    this.field.instanceMatrix.needsUpdate = true
    lanterns.instanceMatrix.needsUpdate = true
  }

  update(time, camera, lighting) {
    super.update(time)
    if (!this.phase.release) return
    this.glow.visible = lighting
    if (!lighting) return
    const { matrix, scale, glow, lanterns } = this
    const poses = lanterns.instanceMatrix.array
    for (let i = 0; i < lanterns.count; i++) {
      const k = i * 16
      matrix.makeRotationFromQuaternion(camera.quaternion).scale(scale.setScalar(poses[k] * 4.3))
      glow.setMatrixAt(i, matrix.setPosition(poses[k + 12], poses[k + 13], poses[k + 14]))
    }
    glow.instanceMatrix.needsUpdate = true
  }
}
