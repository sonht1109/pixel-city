import { cyclo, motorbike, tuktuk } from './bikes.js'
import { axle, cars, responseCar, taxi } from './cars.js'
import { garbageTruck } from './sanitation.js'
import { green, phaseTime } from './network.js'
import { cream, glass, headlight, ink, paint, sides, silver, skins, tire } from './palette.js'
import { barrierLift, carLength } from './metro.js'
import { BIKE, BUS, CYCLO, TUKTUK, kinds } from './vehicles.js'
export { dog, pedestrian } from './figures.js'

// The most boxes that one actor can use. The renderer sizes its buffers from these.
export const maxBoxes = {
  vehicle: 46,
  walker: 33,
  dog: 15,
  train: 28,
  barrier: 8,
  shelter: 44,
  signal: 11,
}

// The front door lines up with x=0. Keep the street side open and
// leave space beyond the other end for people getting off at the rear.
export function busShelter({ box, pane, lamp, pool }, side, dark) {
  const blue = 0x1464cc,
    trim = 0x163756,
    yellow = 0xffbf25
  const light = dark ? lamp : box
  const center = -1.25
  box(center, -0.045, 6.4, 0.16, 2.6, 0xb6c8d2, side * 0.12)
  box(center, 0.045, 6.38, 0.025, 0.17, yellow, -side * 1.03)
  // Keep the middle of the pavement open through both ends.
  for (const end of sides) {
    const x = center + end * 2.98
    for (const z of [-0.83, 1.25]) {
      box(x, 1.49, 0.14, 2.98, 0.14, trim, side * z)
      box(x, 0.22, 0.22, 0.42, 0.22, blue, side * z)
    }
    pane(x, 1.55, 0.07, 2.69, 0.56, 0x60c8e8, side * 0.94)
    box(x, 1.08, 0.1, 0.09, 0.56, blue, side * 0.94)
    pane(center + end * 1.49, 1.54, 2.9, 2.7, 0.07, 0x77c7df, side * 1.25)
  }
  box(center, 1.45, 0.1, 2.9, 0.14, trim, side * 1.25)
  box(center, 0.2, 6, 0.34, 0.13, trim, side * 1.25)
  box(center, 1.08, 6, 0.09, 0.1, blue, side * 1.25)
  // Route board behind the waiting area.
  box(-3.46, 1.63, 1.16, 1.84, 0.16, cream, side * 1.14)
  box(-3.46, 2.4, 1.18, 0.3, 0.18, blue, side * 1.14)
  for (const i of [0, 1, 2, 3]) {
    box(-3.78, 1.04 + i * 0.32, 0.18, 0.17, 0.19, i % 2 ? blue : yellow, side * 1.14)
    box(-3.31, 1.04 + i * 0.32, 0.52, 0.1, 0.19, trim, side * 1.14)
  }
  // Recessed skylight inside a blue canopy with a lit curb edge.
  pane(center, 3.07, 5.6, 0.13, 2, 0x55b8ec, side * 0.14)
  for (const end of sides) {
    box(center + end * 3.04, 3.05, 0.56, 0.32, 2.8, blue, side * 0.14)
    box(center, 3.05, 6.65, 0.33, 0.44, blue, side * (0.14 + end * 1.18))
    box(center, 3.13, 6.66, 0.085, 0.46, yellow, side * (0.14 + end * 1.18))
    box(center + end * 1.68, 3.12, 0.09, 0.12, 2, silver, side * 0.14)
  }
  light(center, 2.87, 5.72, 0.065, 0.15, headlight, -side * 1.08)
  if (dark) pool(center, 0.1, 7.2, 1, 4, 0xffe3a6)
  // A double-sided bus pictogram above the end post.
  const sign = 1.67
  light(sign, 3.95, 1.45, 1.5, 0.18, blue, -side * 0.88)
  light(sign, 4, 0.99, 0.94, 0.2, cream, -side * 0.88)
  box(sign, 4.12, 0.8, 0.4, 0.22, trim, -side * 0.88)
  for (const end of sides) {
    box(sign + end * 0.31, 3.7, 0.15, 0.14, 0.23, trim, -side * 0.88)
    light(sign + end * 0.31, 3.47, 0.18, 0.2, 0.21, cream, -side * 0.88)
  }
}

function bus({ box, wheel, lamp, pool, shadow }, { color: c }, brake, open) {
  shadow(10.5, 2.65)
  box(0, 0.45, 10.22, 0.35, 2.24, ink)
  box(0, 0.99, 10.3, 0.96, 2.35, c)
  for (const x of [-3.24, 3.12]) axle(wheel, x, 1.12, 2.5)
  box(0, 1.36, 10.31, 0.18, 2.39, cream)
  box(0, 2.04, 10.25, 1.18, 2.32, glass)
  box(0, 2.42, 10.26, 0.14, 2.34, 0x6282a0)
  for (const x of [-4.94, -3.55, -2, -0.45, 1.1, 2.65, 4.94]) box(x, 2.04, 0.15, 1.19, 2.36, ink)
  // Recessed double doors, with a bright threshold.
  for (const x of [-1.22, 4.08]) {
    box(x, 1.51, 1.11, 2.24, 2.4, ink)
    for (const s of sides) box(x + s * (open ? 0.65 : 0.24), 1.64, 0.39, 1.65, 2.42, glass)
    box(x, 0.45, 1.12, 0.08, 2.43, 0xffc434)
  }
  box(0, 2.72, 10.3, 0.2, 2.4, c)
  box(0, 2.91, 10.15, 0.2, 2.34, cream)
  box(-1.95, 3.1, 2.96, 0.25, 1.8, silver)
  for (const x of [-2.59, -1.31]) box(x, 3.23, 0.92, 0.07, 1.18, 0x74869c)
  box(2.21, 3.08, 1.39, 0.17, 1.42, silver)
  box(5.12, 2.61, 0.12, 0.4, 2.14, ink)
  lamp(5.19, 2.61, 0.06, 0.2, 1.53, 0xffbd43)
  for (const s of sides) {
    lamp(5.14, 0.91, 0.15, 0.33, 0.5, headlight, s * 0.86)
    lamp(-5.14, 0.97, 0.15, 0.45, 0.33, brake, s * 0.95)
  }
  pool(9.2, 0.12, 9.6, 1, 4.6, 0xffe6a8)
  pool(-6, 0.12, 3.2, 1, 3, brake)
}

const amber = 0xffa01e

// Lamps at the front and the rear corner on the side of the turn.
function turnSignal({ lamp, pool }, kind, side) {
  const { half, width } = kinds[kind]
  const [size, y] = kind === BUS ? [0.5, 1.4] : kind === BIKE ? [0.22, 1.16] : [0.42, 0.98]
  for (const end of sides) {
    const x = end * (kind === BIKE ? half - 0.24 : half - size / 2 + 0.06)
    lamp(x, y, size, size, size, amber, side * (width - size / 2))
  }
  pool(half * 0.6, 0.13, 3.4, 1, 3, amber, side * width)
}

// A few solid shapes retain the footprint, fleet colors and lights of street
// traffic. Keep special vehicles recognizable during events and collections.
function simpleVehicle({ box, wheel, lamp, shadow, pool }, v, brake) {
  const { half, width } = kinds[v.kind]
  const color = v.brand?.color ?? paint[v.color]
  const bike = v.kind === BIKE || v.kind === CYCLO
  const bus = v.kind === BUS
  const length = half * 2
  const depth = width * 1.8
  shadow(length, depth)
  for (const s of sides) wheel(s * half * 0.65, 0.36, 0.76, 0.76, bike ? 0.24 : depth, tire)
  if (bike) {
    box(0, 0.7, length * 0.8, 0.51, depth, color)
    box(0, 1.23, 0.53, 0.69, 0.55, v.brand?.color ?? ink)
    box(0.06, 1.76, 0.43, 0.43, 0.43, skins[v.skin])
    box(0.06, 1.94, 0.5, 0.23, 0.5, color)
  } else {
    box(0, 0.78, length, bus ? 1.32 : 0.78, depth, color)
    const long = bus ? length : length * 0.62
    box(0, bus ? 2 : 1.43, long, bus ? 1.2 : 0.56, depth * 0.9, glass)
    box(0, bus ? 2.7 : 1.78, long, 0.2, depth * 0.94, bus ? cream : color)
    if (v.model === 'taxi') lamp(0, 2, 0.4, 0.24, 0.8, headlight)
  }
  const front = bike ? half * 0.8 : half
  lamp(front, 0.85, 0.14, 0.21, depth * 0.6, headlight)
  lamp(-front, 0.85, 0.14, 0.21, depth * 0.6, brake)
  pool(half + 3, 0.12, 7, 1, 3, headlight)
}

export function vehicle(parts, v, clothing, turning = 0, flash = false) {
  const brake = v.speed < 1.2 ? 0xff3b30 : 0xb32937
  const color = paint[v.color]
  if (parts.detailed === false && !v.emergency && !v.racer && v.model !== 'garbage')
    simpleVehicle(parts, v, brake)
  else if (v.kind === BUS) bus(parts, v.brand, brake, v.stops?.[0]?.group)
  else if (v.kind === BIKE) motorbike(parts, v, color, brake, clothing, flash)
  else if (v.kind === CYCLO) cyclo(parts, v, color, clothing)
  else if (v.kind === TUKTUK) tuktuk(parts, v, color, brake, clothing)
  else if (v.emergency) responseCar(parts, v.model, brake, flash)
  else if (v.model === 'garbage') {
    garbageTruck(parts, brake, flash)
    const stop = v.stops?.[0]
    if (stop?.worker) parts.pool(-1, 0.13, 6, 1, 6, headlight, stop.across * 0.8)
  } else if (v.model === 'taxi') taxi(parts, v.brand, brake, v.pillion)
  else cars[v.model](parts, color, brake)
  if (turning) turnSignal(parts, v.kind, turning)
}

const liveries = [0x2f9e5b, 0xe2483d, 0x2b6fd0, 0xf0a020, 0x8a4fb5, 0x16a3a3]

// Tracks of the same line share its name, so their trains have the same color.
function livery(line) {
  let hash = 7
  for (const c of line) hash = (hash * 31 + c.codePointAt(0)) >>> 0
  return liveries[hash % liveries.length]
}

export function train({ box, lamp, pool, shadow }, { line, end }, dark) {
  // The lights inside are on after sunset.
  const pane = (...args) => (dark ? lamp(...args, 0xffe3a6) : box(...args, glass))
  const color = livery(line)
  const long = carLength
  shadow(long, 3.1)
  for (const x of [-4.6, 4.6]) box(x, 0.36, 2.9, 0.56, 1.9, ink)
  box(0, 0.62, long - 0.5, 0.36, 2.3, 0x3a4453)
  box(0, 1.28, long, 1.1, 2.7, 0xeef1f3)
  box(0, 0.94, long + 0.02, 0.32, 2.74, color)
  pane(0, 2.22, long - 0.04, 0.96, 2.66)
  box(0, 2.84, long, 0.36, 2.7, color)
  box(0, 3.1, long - 0.3, 0.2, 2.34, silver)
  for (const x of [-3.4, 3.4]) box(x, 3.27, 2.6, 0.2, 1.6, 0x8d9aa8)
  for (const x of [-6.7, -2.2, 2.2, 6.7]) box(x, 2.2, 0.5, 1, 2.7, 0xeef1f3)
  for (const x of [-4.4, 0, 4.4]) {
    box(x, 1.72, 1.5, 1.96, 2.76, 0xd3dae0)
    for (const s of sides) box(x + s * 0.36, 2.1, 0.52, 0.86, 2.78, dark ? 0xc9a868 : glass)
  }
  if (!end) return
  const front = (end * long) / 2
  box(front, 2.16, 0.16, 1.1, 2.3, ink)
  box(front, 1.22, 0.14, 0.5, 2.5, color)
  for (const s of sides)
    lamp(front + end * 0.06, 1.3, 0.1, 0.26, 0.42, end > 0 ? headlight : 0xff3b30, s * 0.92)
  if (end > 0) pool(front + 6, 0.12, 12, 1, 5, 0xffe6a8)
}

// The arm reaches from the edge of the road over the lanes that come to the tracks.
export function barrierPosition({ a, b, dx, dz, yB, post, width, one, length, rail }, side) {
  const back = Math.min(b.radius + 1.4, length * 0.9)
  return {
    rail,
    reach: one ? width + 0.4 : post,
    x: b.x - dx * back - dz * post * side,
    y: yB,
    z: b.z - dz * back + dx * post * side,
    angle: Math.atan2(-dx * side, dz * side),
  }
}

export function barrier({ box, lamp, shadow }, { rail, reach }, time) {
  const lift = barrierLift(rail, time)
  const tilt = lift * 1.35
  shadow(0.9, 0.9)
  box(0, 0.6, 0.5, 1.2, 0.5, 0xffbb29)
  box(0, 1.5, 0.16, 2.6, 0.16, 0x485364)
  box(0, 2.75, 0.3, 0.5, 1.1, ink)
  const parts = 5
  for (let i = 0; i < parts; i++) {
    const d = ((i + 0.5) * reach) / parts
    const color = i % 2 ? 0xfffaf0 : 0xe2483d
    box(Math.cos(tilt) * d, 1.15 + Math.sin(tilt) * d, reach / parts, 0.16, 0.14, color, 0.2, tilt)
  }
  // Two red lamps blink in turn while the barrier is down.
  for (const s of sides) {
    const on = lift < 1 && Math.floor(time * 2) % 2 === (s > 0 ? 1 : 0)
    lamp(0, 2.75, 0.36, 0.32, 0.32, on ? 0xff383b : 0x652833, s * 0.3)
  }
}

export function signalPosition(edge, side) {
  const { b, dx, dz, post, yB } = edge
  return {
    edge,
    x: b.x - dz * post * side,
    y: yB,
    z: b.z + dx * post * side,
    angle: Math.atan2(dz, dx) + side * 0.18,
  }
}

const lights = [0xe30a22, 0xffb914, 0x00e58a]
const unlit = [0x20091a, 0x0b0a15, 0x021c27]

export function trafficLight({ box, lens, pool, shadow }, edge, time) {
  // Amber warns of the upcoming stop without changing junction reservations.
  const remaining = phaseTime - ((time + edge.signal.offset) % phaseTime)
  const active = !green(edge, time) ? 0 : remaining <= 1.5 ? 1 : 2

  shadow(1.05, 1.05)
  const frame = 0x486182
  box(0, 0.12, 0.92, 0.28, 0.92, frame)
  box(0, 0.7, 0.7, 0.9, 0.7, ink)
  for (const h of [0.6, 0.97]) box(0, h, 0.73, 0.15, 0.73, 0xffc123)
  box(0, 2.36, 0.41, 2.44, 0.41, 0x8597aa)
  box(0, 3.55, 0.67, 0.3, 0.74, ink)
  // A narrow blue frame separates the three dark panels.
  const center = 5.32
  box(0, center, 1, 3.36, 1.45, frame)
  box(0, center, 0.86, 3.4, 1.3, ink)
  for (let i = 0; i < 3; i++) {
    const h = center + (1 - i) * 1.08
    const color = i === active ? lights[i] : unlit[i]
    box(0, h, 1.04, 0.96, 1.26, 0x0a1020)
    // Stepped pixels on both broad faces, plus a narrow repeater on each side.
    lens(0, h, 1.1, 0.48, 0.92, color)
    lens(0, h, 1.09, 0.6, 0.76, color)
    lens(0, h, 1.08, 0.7, 0.52, color)
    lens(0, h, 0.54, 0.52, 1.49, color)
  }
  pool(0, 0.14, 5, 1, 5, lights[active])
}
