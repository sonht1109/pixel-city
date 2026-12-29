import { FestivalScene } from './festival.js'
import { rng } from './map.js'
import { cream, sides } from './palette.js'
import { skinTone, skinWeightsFor } from './regions.js'
import { streetAngle } from './songkran.js'
import { dress } from './wardrobe.js'

const colors = [0xff4761, 0xffbe19, 0x1cdbbf, 0x3595ff, 0xff7631, 0xcf6bff]
const water = [0x2cbcff, 0x78ecff, 0xdfffff]
const halfLength = 155
const range = 7.5
const nozzle = 1.22
const burst = 0.42

function street() {
  const boxes = []
  const box = (...args) => boxes.push(args)
  const random = rng(413)
  // Wet paving and broken reflections along the pedestrian strip.
  box(0, 0.16, 0, 316, 0.1, 10, 0x657789)
  for (let i = 0; i < 270; i++) {
    const x = (random() - 0.5) * 310
    const z = (random() - 0.5) * 9
    const width = 0.5 + random() * 2.6
    box(x, 0.219, z, width, 0.01, 0.23 + random() * 0.7, 0x7498af)
    box(x + width * 0.19, 0.231, z + 0.14, width * 0.42, 0.01, 0.09, 0xa7d8e5)
  }
  // Striped refill stalls, open water tubs and strings of pennants.
  for (let x = -144; x <= 144; x += 24) {
    const side = x % 48 ? 1 : -1
    const z = side * 4.75
    const color = colors[Math.floor(random() * colors.length)]
    box(x, 0.68, z, 2.9, 0.95, 1.12, color)
    box(x, 1.19, z, 3.1, 0.13, 1.3, cream)
    for (const s of sides) {
      box(x + s * 1.33, 1.85, z, 0.11, 1.4, 0.11, 0x47344a)
      box(x + s * 2.4, 0.73, z, 1.25, 1.05, 1.25, 0x145ab3)
      box(x + s * 2.4, 1.21, z, 1.36, 0.16, 1.36, 0x2186e1)
      box(x + s * 2.4, 1.3, z, 1.12, 0.06, 1.12, water[1])
      box(x + s * 2.63, 1.34, z, 0.38, 0.03, 0.1, cream)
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
  return Array.from({ length: count }, (_, i) => {
    const style = Math.floor(random() * 2 ** 32)
    const outfit = dress({ style }, { tier: 'hot', sunny: true, rain: false })
    outfit.cut = pick(['aloha', 'aloha', 'tee', 'polo'])
    outfit.top = pick(colors)
    outfit.trim = cream
    outfit.bottom = 'shorts'
    const dir = pick(sides)
    return {
      x: ((i + random()) / count - 0.5) * 2 * halfLength,
      z: (random() - 0.5) * 7,
      y: 0.04,
      dir,
      angle: dir > 0 ? 0 : Math.PI,
      speed: 1 + random() * 0.85,
      walked: random() * 4,
      skin: skinTone(weights, random()),
      outfit,
      gun: pick(colors),
      tank: pick([0x60eeff, 0xb1ff34, 0xffeb32]),
      cooldown: random() * 2,
      aim: 0,
      recent: [],
      hit: 0,
    }
  })
}

// Prefer fresh encounters and return fire. Only inspect neighbours along
// the street, even when the full crowd is in view.
function findTarget(walkers, index, random) {
  const w = walkers[index]
  let best = -Infinity
  for (const side of sides) {
    for (let i = index + side; walkers[i]; i += side) {
      const other = walkers[i]
      const dx = other.x - w.x
      if (Math.abs(dx) > range) break
      const d = Math.hypot(dx, other.z - w.z)
      if (d < 2.6 || d > range) continue
      const score =
        random() +
        (w.reply === other ? 2 : 0) +
        (w.dir * dx > 0 ? 0.6 : 0) -
        (w.recent.includes(other) ? 3 : 0) -
        Math.abs(d - 4.5) * 0.2
      if (score > best) {
        best = score
        w.target = other
      }
    }
  }
  w.reply = null
  if (!w.target) w.cooldown = 0.2
}

function move(w, dt, random) {
  const target = w.target
  const dx = target ? target.x - w.x : w.dir
  const dz = target ? target.z - w.z : Math.sin(w.walked * 0.7) * 0.38
  const turn = Math.atan2(dz, dx) - w.angle
  const delta = Math.atan2(Math.sin(turn), Math.cos(turn))
  w.angle += Math.sign(delta) * Math.min(Math.abs(delta), dt * 7)
  w.wait = !!target || Math.abs(delta) > 0.6
  w.aim = target ? Math.min(1, w.aim + dt * 8) : Math.max(0, w.aim - dt * 5)
  w.hit = Math.max(0, w.hit - dt)
  w.y = 0.04 + 0.26 * Math.sin((Math.PI * w.hit) / 0.42)
  w.cooldown -= dt
  if (!w.wait) {
    const step = dt * w.speed
    w.walked += step
    w.x += step * Math.cos(w.angle)
    w.z += step * Math.sin(w.angle)
    if (Math.abs(w.x) > halfLength) w.dir = -Math.sign(w.x)
  }
  if (!target) return
  const distance = Math.hypot(dx, dz)
  if (w.shot == null && w.aim === 1 && Math.abs(delta) < 0.09) {
    w.shot = 0
    w.travel = (distance - nozzle) / 15
  }
  if (w.shot != null) {
    if (w.shot < w.travel && w.shot + dt >= w.travel) {
      target.hit = 0.42
      target.reply = w
      target.cooldown = Math.min(target.cooldown, 0.4)
    }
    w.shot += dt
  }
  if (distance < 1.65 || distance > range + 1 || w.shot >= burst + w.travel) {
    w.recent.unshift(target)
    w.recent.length = Math.min(3, w.recent.length)
    w.target = w.shot = null
    w.cooldown = 0.8 + random() * 1.2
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
  const reach = side === 1 ? 0.43 : 0.71
  box(0.11, hip + 0.39, 0.28, 0.38, 0.23, sleeve, side * 0.37, 0.72)
  box(reach / 2 + 0.13, h - 0.16, reach - 0.15, 0.19, 0.2, skin, side * 0.28)
  box(reach, h - 0.15, 0.18, 0.2, 0.3, skin, side * 0.14)
  if (side === 1) return
  box(0.45, h - 0.14, 0.16, 0.33, 0.15, 0x283372)
  box(0.68, h, 0.78, 0.25, 0.26, w.gun)
  box(0.56, h + 0.2, 0.46, 0.18, 0.23, w.tank)
  box(0.83, h - 0.1, 0.23, 0.18, 0.31, w.tank)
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
    super(street(), count * 64)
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
    walkers.sort((a, b) => a.x - b.x)
    this.jets = 0
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i]
      if (!w.target && w.cooldown <= 0) findTarget(walkers, i, random)
      move(w, dt, random)
      if (w.shot != null) this.jets++
      // Step apart on meeting. Keep clear of the refill stalls.
      for (let j = i - 1; j >= 0; j--) {
        const other = walkers[j]
        const dx = w.x - other.x
        if (dx > 1.3) break
        const dz = w.z - other.z
        const d = Math.hypot(dx, dz)
        if (d >= 1.05 || !d) continue
        const push = (1.05 - d) / (2 * d)
        w.x += dx * push
        w.z += dz * push
        other.x -= dx * push
        other.z -= dz * push
      }
      w.z = Math.max(-3.5, Math.min(3.5, w.z))
    }
  }
}
