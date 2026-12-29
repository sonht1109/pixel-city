import { FestivalScene } from './festival.js'
import { rng } from './map.js'
import { cream, sides } from './palette.js'
import { skinTone, skinWeightsFor } from './regions.js'
import { streetAngle } from './songkran.js'
import { dress } from './wardrobe.js'

const colors = [0xff4761, 0xffbe19, 0x1cdbbf, 0x3595ff, 0xff7631, 0xcf6bff]
const water = [0x2cbcff, 0x78ecff, 0xdfffff]
const halfLength = 188
const halfWidth = 3.5
// Footway entrances along Khao San, in metres in the street's local frame.
// Each short excursion ends before the path bends or reaches another road.
const lanes = [
  [-137.2, 23, -0.11],
  [-66.2, -21, -0.045],
  [-30.4, -23, -0.08],
  [18, -21, -0.26],
  [31.5, 16, -0.04],
  [38.6, -19, -0.09],
  [84.4, 25, -0.085],
  [114.2, -23, 0.06],
].map(([x, end, slope]) => ({ x, end, slope }))
const range = 7.5
const nozzle = 1.22
const burst = 0.42

const capacity = 36
const pumpTime = 1.8
const rim = 4.1

function street(spots) {
  const boxes = []
  const box = (...args) => boxes.push(args)
  const random = rng(413)
  // Wet paving and broken reflections along the pedestrian strip.
  box(0, 0.16, 0, halfLength * 2, 0.1, 10, 0x657789)
  for (let i = 0; i < 270; i++) {
    const x = (random() - 0.5) * (2 * halfLength - 4)
    const z = (random() - 0.5) * 9
    const width = 0.5 + random() * 2.6
    box(x, 0.219, z, width, 0.01, 0.23 + random() * 0.7, 0x7498af)
    box(x + width * 0.19, 0.231, z + 0.14, width * 0.42, 0.01, 0.09, 0xa7d8e5)
  }
  // Open tanks on both pavements. Three people can pump from each rim.
  for (let x = -168; x <= 168; x += 24) {
    for (const side of sides) {
      const cx = x + 3.5
      const z = side * 5.65
      box(cx, 0.62, z, 3.5, 0.86, 1.65, 0x145ab3)
      box(cx, 0.49, z, 3.55, 0.12, 1.7, 0x2186e1)
      box(cx, 1.04, z, 3.6, 0.14, 1.75, 0x2186e1)
      box(cx, 1.12, z, 3.32, 0.05, 1.49, water[0])
      for (const offset of [-1.1, 0, 1.1]) {
        box(cx + offset, 1.15, z + offset * 0.33, 0.68, 0.02, 0.16, water[1])
        box(cx + offset + 0.2, 1.15, z - 0.38, 0.32, 0.02, 0.09, water[2])
        spots.push({ x: cx + offset, z: side * rim, side })
      }
    }
    // Striped stalls and strings of pennants.
    const side = x % 48 ? 1 : -1
    const z = side * 4.75
    const color = colors[Math.floor(random() * colors.length)]
    box(x, 0.68, z, 2.9, 0.95, 1.12, color)
    box(x, 1.19, z, 3.1, 0.13, 1.3, cream)
    for (const s of sides) {
      box(x + s * 1.33, 1.85, z, 0.11, 1.4, 0.11, 0x47344a)
      box(x - 4, 2.75, s * 4.8, 0.1, 5.1, 0.1, 0x493445)
    }
    for (let i = -3; i <= 3; i++) {
      const stripe = i % 2 ? color : cream
      box(x + i * 0.5, 2.57, z, 0.5, 0.18, 1.85, stripe)
      box(x + i * 0.5, 2.39, z - side * 0.89, 0.5, 0.28, 0.12, stripe)
      box(x + i * 0.5, 1.4, z, 0.32, 0.3, 0.32, colors[(i + 3) % colors.length])
    }
    for (let i = -6; i <= 6; i++) {
      const h = 4.5 + 0.02 * i ** 2
      const tint = colors[Math.floor(random() * colors.length)]
      box(x - 4, h, i * 0.74, 0.05, 0.05, 0.77, 0x47344a)
      if (i)
        box(
          x - 4,
          h - 0.02 * Math.abs(i),
          i * 0.74 - Math.sign(i) * 0.37,
          0.05,
          0.04 * Math.abs(i),
          0.06,
          0x47344a,
        )
      for (let j = 0; j < 3; j++)
        box(x - 4, h - 0.1 - 0.18 * j, i * 0.74, 0.07, 0.19, 0.58 - 0.2 * j, tint)
    }
  }
  return boxes
}

function crowd(count, random) {
  const weights = skinWeightsFor(['TH'])
  const pick = (list) => list[Math.floor(random() * list.length)]
  const visitors = Math.round(count * 0.1)
  return Array.from({ length: count }, (_, i) => {
    const style = Math.floor(random() * 2 ** 32)
    const outfit = dress({ style }, { tier: 'hot', sunny: true, rain: false })
    outfit.cut = pick(['aloha', 'aloha', 'tee', 'polo'])
    outfit.top = pick(colors)
    outfit.trim = cream
    outfit.bottom = 'shorts'
    const dir = pick(sides)
    const lane = i < visitors ? lanes[i % lanes.length] : null
    const z = lane ? lane.end * random() : (random() * 2 - 1) * halfWidth
    const x = lane
      ? lane.x + z * lane.slope + dir * 0.55
      : ((i - visitors + random()) / (count - visitors) - 0.5) * 2 * halfLength
    return {
      x,
      z,
      lane,
      outbound: lane && dir === 1,
      y: 0.04,
      dir,
      angle: dir > 0 ? 0 : Math.PI,
      speed: 1 + random() * 0.85,
      walked: random() * 4,
      skin: skinTone(weights, random()),
      outfit,
      gun: pick(colors),
      tank: pick([0x60eeff, 0xb1ff34, 0xffeb32]),
      water: 1 + Math.floor(random() * capacity),
      pump: 0,
      cooldown: random() * 2,
      aim: 0,
      recent: [],
      hit: 0,
    }
  })
}

// Only claim a spot on arrival, so a distant walker cannot block the rim.
function refill(w, dt, spots) {
  let spot = w.refill
  if (!spot) {
    let best = Infinity
    for (const candidate of spots) {
      if (candidate.busy) continue
      const d = (candidate.x - w.x) ** 2 + (candidate.z - w.z) ** 2
      if (d < best) {
        best = d
        spot = candidate
      }
    }
    if (!spot) {
      w.walkAngle = Math.atan2(-w.z, w.dir)
      return
    }
    if (best < 9) {
      spot.busy = true
      w.refill = spot
    }
  }
  const dx = spot.x - w.x
  // Stay inside the stalls until directly in front of the tank.
  const dz = (Math.abs(dx) < 0.6 ? spot.z : spot.side * 2.7) - w.z
  if (Math.hypot(dx, dz) > 0.22) {
    w.walkAngle = Math.atan2(dz, dx)
    return
  }
  w.walkAngle = (spot.side * Math.PI) / 2
  w.pump += dt
  if (w.pump >= pumpTime) {
    spot.busy = false
    w.refill = null
    w.pump = 0
    w.water = capacity
    w.rejoining = true
  }
}

// Walk independently of the gun. Pass on opposite sides of the narrow
// paths, then merge back into the crowd without stopping to take aim.
function walk(w, dt, random, spots) {
  const step = w.speed * dt * (w.water ? 1 : 1.25)
  if (!w.water && w.shot == null && !w.lane) {
    refill(w, dt, spots)
    if (w.pump || w.rejoining) return
  } else if (w.rejoining) {
    w.walkAngle = Math.atan2(-w.z, w.dir * 0.9)
    if (Math.abs(w.z) < 1.5) w.rejoining = false
  } else if (w.lane) {
    const { x, slope, end } = w.lane
    const side = Math.sign(end)
    if (!w.water || w.z * side >= Math.abs(end)) w.outbound = false
    const dz = side * (w.outbound ? 1 : -1)
    const dx = slope * dz + (x + w.z * slope + dz * 0.55 - w.x) * 1.5
    if (!w.outbound && w.z * side < 1) w.lane = null
    w.walkAngle = Math.atan2(dz, dx)
  } else {
    if (Math.abs(w.x) >= halfLength) w.dir = -Math.sign(w.x)
    w.walkAngle = Math.atan2(Math.sin(w.walked * 0.7) * 0.38, w.dir)
    for (const lane of lanes) {
      const ahead = (lane.x - w.x) * w.dir
      if (ahead >= 0 && ahead < 0.4 && w.lastLane !== lane) {
        w.lastLane = lane
        if (random() < 0.16) {
          w.lane = lane
          w.outbound = true
        }
        break
      }
    }
  }
  w.walked += step
  w.x += step * Math.cos(w.walkAngle)
  w.z += step * Math.sin(w.walkAngle)
}

function keepOnPath(w) {
  if (w.lane) {
    if (Math.abs(w.z) < halfWidth) return
    const center = w.lane.x + w.lane.slope * w.z
    if (Math.abs(w.x - center) > 1 && Math.abs(w.z) < 4) {
      w.z = Math.sign(w.z) * halfWidth
      return
    }
    w.x = Math.max(center - 0.85, Math.min(center + 0.85, w.x))
  } else {
    const width = w.refill || w.rejoining ? rim : halfWidth
    w.z = Math.max(-width, Math.min(width, w.z))
  }
}

// A jet from a side path must pass through its mouth, not a shop wall.
function clearShot(a, b) {
  if (a.lane === b.lane) return true
  const outside = Math.abs(a.z) > 5 ? a : b
  if (Math.abs(outside.z) <= 5) return true
  const street = outside === a ? b : a
  if (Math.abs(street.z) > 5) return false
  const edge = Math.sign(outside.z) * 5
  const t = (edge - outside.z) / (street.z - outside.z)
  const x = outside.x + (street.x - outside.x) * t
  return Math.abs(x - outside.lane.x - edge * outside.lane.slope) < 1.25
}

function findTarget(walkers, index, random) {
  const w = walkers[index]
  let best = -Infinity
  for (const side of sides) {
    for (let i = index + side; walkers[i]; i += side) {
      const other = walkers[i]
      const dx = other.x - w.x
      if (Math.abs(dx) > range) break
      const d = Math.hypot(dx, other.z - w.z)
      if (other.pump || d < 1.8 || d > range || !clearShot(w, other)) continue
      const score =
        random() +
        (w.reply === other ? 3 : 0) +
        (other.target === w ? 0.8 : 0) -
        (w.recent.includes(other) ? 3.5 : 0) -
        Math.abs(d - 4.5) * 0.2
      if (score > best) {
        best = score
        w.target = other
      }
    }
  }
  w.reply = null
  if (!w.target) w.cooldown = 0.12
}

function sprayNearby(w, dt, random) {
  const target = w.target
  const turn = (target ? Math.atan2(target.z - w.z, target.x - w.x) : w.walkAngle) - w.angle
  const delta = Math.atan2(Math.sin(turn), Math.cos(turn))
  w.angle += Math.sign(delta) * Math.min(Math.abs(delta), dt * 7)
  w.aim = target ? Math.min(1, w.aim + dt * 8) : Math.max(0, w.aim - dt * 5)
  w.hit = Math.max(0, w.hit - dt)
  w.y = 0.04 + 0.26 * Math.sin((Math.PI * w.hit) / 0.42)
  w.cooldown -= dt
  if (!target) return
  const distance = Math.hypot(target.x - w.x, target.z - w.z)
  if (target.pump || distance < 1.5 || distance > range || !clearShot(w, target)) {
    w.target = w.shot = null
    w.cooldown = 0
    return
  }
  if (w.shot == null && w.aim === 1 && Math.abs(delta) < 0.09) {
    w.water--
    w.shot = 0
    w.travel = (distance - nozzle) / 15
  }
  if (w.shot == null) return
  if (w.shot < w.travel && w.shot + dt >= w.travel) {
    target.hit = 0.42
    target.reply = w
    target.cooldown = 0
  }
  w.shot += dt
  if (w.shot >= burst + w.travel) {
    w.recent.unshift(target)
    w.recent.length = Math.min(3, w.recent.length)
    w.target = w.shot = null
    w.cooldown = 0.1 + random() * 0.18
  }
}

// Break the arc into beads that travel from the muzzle to the other
// person's chest. Leave a fan of falling drops on impact.
function spray(box, w, height) {
  const distance = Math.hypot(w.target.x - w.x, w.target.z - w.z)
  const reach = distance - nozzle
  for (let i = 0; i < 20; i++) {
    const t = (w.shot - (i * burst) / 20) / w.travel
    if (t < 0 || t > 1) continue
    const y = height + 4 * (0.12 + reach * 0.09) * t * (1 - t)
    box(nozzle + t * reach, y, 0.3, 0.115, 0.115, water[i % 3], 0.08 * Math.sin(i) * t)
  }
}

function hold({ box, hip }, w, side, skin, sleeve) {
  // Both hands rise with the pump and reservoir as the player takes aim.
  const h = hip + 0.26 + 0.27 * w.aim
  const stroke = w.pump ? Math.sin(w.pump * 4 * Math.PI) * 0.13 : 0
  const reach = side === 1 ? 0.43 : 0.71 + stroke
  box(0.11, hip + 0.39, 0.28, 0.38, 0.23, sleeve, side * 0.37, 0.72)
  box(reach / 2 + 0.13, h - 0.16, reach - 0.15, 0.19, 0.2, skin, side * 0.28)
  box(reach, h - 0.15, 0.18, 0.2, 0.3, skin, side * 0.14)
  if (side === 1) return
  box(0.45, h - 0.14, 0.16, 0.33, 0.15, 0x283372)
  box(0.68, h, 0.78, 0.25, 0.26, w.gun)
  box(0.56, h + 0.2, 0.46, 0.18, 0.23, w.tank)
  const fill = w.pump ? w.pump / pumpTime : w.water / capacity
  if (fill) box(0.36 + fill * 0.2, h + 0.2, fill * 0.4, 0.11, 0.24, water[0])
  if (w.pump) {
    // Dip the intake into the pool as the front hand slides the pump.
    box(1.17, h - 0.12, 0.07, 0.25, 0.07, 0x2755b5)
    for (let i = 0; i < 4; i++) {
      const t = (w.pump * 2 + i / 4) % 1
      box(1.17 - t * 0.6, h - 0.12 + t * 0.4, 0.08, 0.08, 0.08, water[i % 3], 0.15)
    }
  }
  box(0.83 + stroke, h - 0.1, 0.23, 0.18, 0.31, w.tank)
  box(1.1, h, 0.24, 0.15, 0.15, 0x2755b5)
  box(1.17, h, 0.11, 0.23, 0.24, 0xff8136)
  if (w.shot != null) spray(box, w, h)
  if (w.hit) {
    const age = 1 - w.hit / 0.42
    for (let i = 0; i < 10; i++) {
      const radius = 0.32 + age * (0.55 + 0.16 * (i % 4))
      const y = 1.4 + age * (3.4 + Math.sin(i * 7)) - 4.7 * age ** 2
      if (y > 0)
        box(
          radius * Math.cos(i * 2.4),
          y,
          0.13,
          0.16,
          0.13,
          water[i % 3],
          radius * Math.sin(i * 2.4),
        )
    }
  }
}

export class WaterFight extends FestivalScene {
  constructor(state, density) {
    const count = Math.round(768 * density)
    const spots = []
    super(street(spots), count * 64)
    this.spots = spots
    this.group.position.set(state.x, 0, state.z)
    this.group.rotation.y = -streetAngle
    this.phase = state
    this.hold = hold
    this.margin = range + 2
    this.guests = count
    this.seek(state.hour)
  }

  seek(hour) {
    this.hour = hour
    this.start = null
    this.random = rng(Date.parse(this.phase.date) / 86400000 + Math.floor(hour * 60))
    for (const spot of this.spots) spot.busy = false
    this.walkers = crowd(this.guests, this.random)
    // Open in the middle of a volley, even when loading a paused link.
    for (let i = 0; i < 60; i++) this.step(0.05)
  }

  update(time) {
    this.start ??= time
    let elapsed = time - this.start
    this.start = time
    while (elapsed > 0) {
      const dt = Math.min(elapsed, 0.05)
      this.step(dt)
      elapsed -= dt
    }
  }

  step(dt) {
    const { walkers, random } = this
    for (const w of walkers) walk(w, dt, random, this.spots)
    walkers.sort((a, b) => a.x - b.x)
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i]
      // Step apart on meeting. Keep clear of the refill stalls.
      for (let j = i - 1; j >= 0; j--) {
        const other = walkers[j]
        const dx = w.x - other.x
        if (dx > 1.3) break
        const dz = w.z - other.z
        const d = Math.hypot(dx, dz)
        const space = !w.water || !other.water ? 0.82 : 1.05
        if (d >= space || !d || (w.pump && other.pump)) continue
        const push = Math.min(space - d, dt * 2) / d
        // Give way to people stepping up to a tank. Keep pumping hands at the rim.
        let share = 0.5
        if (w.pump) share = 0
        else if (other.pump) share = 1
        else if (w.refill && !other.refill) share = 0.15
        else if (other.refill && !w.refill) share = 0.85
        w.x += dx * push * share
        w.z += dz * push * share
        other.x -= dx * push * (1 - share)
        other.z -= dz * push * (1 - share)
      }
    }
    for (const w of walkers) keepOnPath(w)
    this.jets = 0
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i]
      w.wait = !!w.pump
      if (w.water && !w.target && w.cooldown <= 0) findTarget(walkers, i, random)
      sprayNearby(w, dt, random)
      if (w.shot != null) this.jets++
    }
  }
}
