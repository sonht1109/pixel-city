import { cyclo, motorbike, tuktuk } from './bikes.js'
import { axle, cars, taxi } from './cars.js'
import { green, phaseTime } from './network.js'
import { cream, glass, headlight, ink, paint, sides, silver } from './palette.js'
import { BIKE, BUS, CYCLO, TUKTUK, kinds } from './vehicles.js'
export { pedestrian } from './figures.js'

// The most boxes that one actor can use. The renderer sizes its buffers from these.
export const maxBoxes = { vehicle: 46, walker: 33 }

function bus({ box, wheel, lamp, pool, shadow }, { color: c }, brake) {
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
    for (const s of sides) box(x + s * 0.24, 1.64, 0.39, 1.65, 2.42, glass)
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

export function vehicle(parts, v, clothing, turning = 0) {
  const brake = v.speed < 1.2 ? 0xff3b30 : 0xb32937
  const color = paint[v.color]
  if (v.kind === BUS) bus(parts, v.brand, brake)
  else if (v.kind === BIKE) motorbike(parts, v, color, brake, clothing)
  else if (v.kind === CYCLO) cyclo(parts, v, color, clothing)
  else if (v.kind === TUKTUK) tuktuk(parts, v, color, brake, clothing)
  else if (v.model === 'taxi') taxi(parts, v.brand, brake)
  else cars[v.model](parts, color, brake)
  if (turning) turnSignal(parts, v.kind, turning)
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

const lights = [0xff383b, 0xffbb1e, 0x24ff89]
const highlights = [0xff8980, 0xffec7b, 0x9bffd8]
const unlit = [0x652833, 0x604329, 0x155445]

export function trafficLight({ box, lens, pool, shadow }, edge, time) {
  // Amber warns of the upcoming stop without changing junction reservations.
  const remaining = phaseTime - ((time + edge.signal.offset) % phaseTime)
  const active = !green(edge, time) ? 0 : remaining <= 1.5 ? 1 : 2

  shadow(1.05, 1.05)
  box(0, 0.29, 0.64, 0.62, 0.64, ink)
  box(0, 1.93, 0.29, 3.02, 0.29, 0x485364)
  box(0, 0.79, 0.33, 0.28, 0.33, 0xffbb29)
  box(0, 3.27, 0.53, 0.42, 0.51, ink)
  // Double-faced case with a yellow surround and a hood above each lens.
  box(0, 5, 0.59, 3.36, 1.45, 0xffbb29)
  box(0, 5, 0.74, 3.14, 1.25, ink)
  for (let i = 0; i < 3; i++) {
    const h = 6 - i
    box(0, h + 0.45, 1.12, 0.11, 1.02, 0x30394b)
    if (i === active) {
      // The bright rim extends beyond the hood so it reads from overhead.
      lens(0, h, 1.32, 0.94, 0.94, lights[i])
      lens(0, h + 0.06, 1.35, 0.45, 0.45, highlights[i])
    } else lens(0, h, 1.04, 0.88, 0.88, unlit[i])
  }
  pool(0, 0.14, 9, 1, 9, lights[active])
}
