import { green, phaseTime } from './network.js'
import { BIKE, BUS } from './vehicles.js'

// Local coordinates in metres, facing +X. Parts take a centre, dimensions,
// colour, and optionally a side offset and rotation in the X/Y plane.
const paint = [0xf04b41, 0xffc326, 0x409ee8, 0xfffaf0, 0xc7dbe7, 0x5952ac, 0xff7838, 0x29c4ad]
const liveries = [0xffad26, 0x16b685, 0xed4e4a, 0x307ceb]
const shirts = [0xff6048, 0x468cee, 0xffc432, 0xfff9e9, 0x1ac9a2, 0x9469ed, 0xff7993, 0x33507c]
const coats = [0xad3d42, 0x345586, 0xc27b36, 0x667d62, 0x197679, 0x694886, 0xb54873, 0x374361]
const slickers = [0xffcf24, 0x14caba, 0xff7043, 0x4da4ff, 0xffbf17, 0xcaea44, 0xf35179, 0x9273fc]
const skins = [0xffd5ab, 0xe9ab7a, 0xbf7951, 0x8b523c]
const hair = [0x312336, 0x64352b, 0x282437, 0xaf5d39]
const ink = 0x1c2437
const tire = 0x161924
const silver = 0xbacedd
const glass = 0x345275
const cream = 0xfff8e6
const headlight = 0xfff6c3
const sides = [-1, 1]

// An octagonal tyre and a slightly wider, inset hub on each axle.
function axle(wheel, x, diameter, width) {
  const y = (diameter / 2) * Math.cos(Math.PI / 8)
  wheel(x, y, diameter, diameter, width - 0.04, tire)
  wheel(x, y, diameter * 0.53, diameter * 0.53, width, silver)
}

function car({ box, wheel, cabin, lamp, pool, shadow }, color, brake) {
  const c = paint[color]
  const taxi = color === 1
  const wagon = color === 2 || color === 6 || color === 7
  shadow(4.7, 2.36)
  box(0, 0.44, 4.43, 0.37, 1.94, ink)
  box(0, 0.82, 4.5, 0.65, 2.04, c)
  box(0, 1.16, 4.26, 0.12, 1.95, c)
  for (const s of sides) {
    axle(wheel, s * 1.42, 0.87, 2.22)
    box(s * 2.23, 0.46, 0.15, 0.16, 2.03, silver)
    box(0.76, 1.25, 0.29, 0.19, 0.26, c, s * 1.01)
    lamp(2.24, 0.91, 0.16, 0.32, 0.52, headlight, s * 0.73)
    lamp(-2.24, 0.91, 0.16, 0.36, 0.5, brake, s * 0.75)
  }
  box(2.25, 0.83, 0.08, 0.32, 0.81, ink)
  box(-2.25, 0.8, 0.08, 0.21, 0.6, cream)

  // Long two-tone wagons and shorter saloons share the same wheelbase.
  const x = wagon ? -0.37 : -0.19
  const length = wagon ? 3.4 : 2.95
  const height = wagon ? 0.74 : 0.61
  cabin(x, 1.22 + height / 2, length, height, 1.91, glass)
  box(x, 1.22 + height / 2, 0.14, height, 1.94, ink)
  // Painted pillars follow the slope of the glass at each corner.
  const inset = length * 0.18
  for (const end of sides) {
    for (const side of sides)
      box(
        x + (end * (length - inset)) / 2,
        1.22 + height / 2,
        0.11,
        Math.hypot(inset, height),
        0.1,
        c,
        side * 0.93,
        end * Math.atan2(inset, height),
      )
  }
  box(x, 1.29 + height, length * 0.68, 0.16, 1.89, wagon ? cream : c)
  if (taxi) {
    box(x, 2.04, 0.46, 0.13, 0.86, ink)
    box(x, 2.16, 0.36, 0.17, 0.72, cream)
    for (const i of [-1, 0, 1]) box(i * 0.45, 0.93, 0.23, 0.2, 2.07, ink)
  } else if (wagon) {
    for (const s of sides) box(x, 2.14, 1.84, 0.1, 0.1, ink, s * 0.74)
  } else if (color === 4 || color === 5) {
    box(x + 0.19, 1.99, 0.88, 0.05, 1.37, glass)
  }
  pool(5.9, 0.12, 8.4, 1, 4, 0xffe6a8)
  pool(-3, 0.12, 2.6, 1, 2.8, brake)
}

function bus({ box, wheel, lamp, pool, shadow }, color, brake) {
  const c = liveries[color % liveries.length]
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

function motorbike({ box, wheel, lamp, pool, shadow }, color, brake, { cold, rain } = {}) {
  const c = paint[color]
  shadow(2.52, 0.91)
  for (const s of sides) axle(wheel, s * 0.81, 0.76, 0.29)
  box(-0.2, 0.55, 1.46, 0.34, 0.4, ink)
  box(-0.63, 0.79, 1.03, 0.28, 0.52, c)
  box(-0.33, 0.97, 1.09, 0.17, 0.5, tire)
  box(0.7, 0.85, 0.26, 1.03, 0.24, silver, 0, 0.26)
  box(0.82, 1.15, 0.68, 0.61, 0.59, c, 0, 0.12)
  box(0.55, 1.44, 0.14, 0.13, 0.8, ink)
  lamp(1.16, 1.16, 0.16, 0.28, 0.39, headlight)
  lamp(-1.15, 0.81, 0.16, 0.21, 0.35, brake)
  // Seated rider with bent knees, hands on the bars and a wraparound visor.
  const jacket = rain ? slickers[color] : cold ? coats[color] : shirts[(color + 2) % shirts.length]
  const bundled = cold || rain
  box(-0.11, 1.37, bundled ? 0.6 : 0.49, 0.74, bundled ? 0.67 : 0.57, jacket, 0, -0.18)
  if (cold) box(-0.08, 1.68, 0.7, 0.19, 0.72, shirts[color])
  if (rain) {
    // Flared rain shell over the seat and a reflective band across the back.
    box(-0.23, 1.1, 0.91, 0.32, 0.79, jacket, 0, 0.14)
    box(-0.23, 1.15, 0.93, 0.08, 0.8, cream, 0, 0.14)
    box(-0.34, 1.59, 0.31, 0.23, 0.64, jacket)
  }
  for (const s of sides) {
    box(0.06, 0.93, 0.69, 0.28, 0.19, 0x364565, s * 0.29)
    box(0.28, 0.68, 0.24, 0.55, 0.2, ink, s * 0.29)
    box(0.21, 1.5, 0.64, bundled ? 0.28 : 0.21, 0.2, jacket, s * 0.3, -0.22)
    if (bundled) box(0.53, 1.44, 0.17, 0.17, 0.18, ink, s * 0.3)
  }
  box(0, 2.01, 0.72, 0.63, 0.69, cream)
  box(0.21, 2, 0.42, 0.26, 0.72, ink)
  box(0, 2.35, 0.53, 0.09, 0.54, c)
  pool(3.4, 0.12, 5.4, 1, 2.2, 0xffe6a8)
}

export function vehicle(parts, v, clothing) {
  const model = v.kind === BIKE ? motorbike : v.kind === BUS ? bus : car
  model(parts, v.color, v.speed < 1.2 ? 0xff3b30 : 0xb32937, clothing)
}

export function pedestrian({ box, shadow, umbrella }, w, { cold, rain } = {}) {
  const shirt = shirts[w.color]
  const knit = shirts[(w.color + 2) % shirts.length]
  const fabric = rain ? slickers[w.color] : cold ? coats[w.color] : shirt
  const bundled = cold || rain
  const skin = skins[w.skin]
  const style = Math.floor(w.speed * 40) % 4
  const cut = hair[(w.color + style) % hair.length]
  const phase = w.walked * 4.4 + w.speed * 40
  const stride = w.wait ? 0 : Math.sin(phase)
  const lift = w.wait ? 0 : Math.cos(phase)
  const hip = 0.72 - 0.035 * stride ** 2
  shadow(0.93, 0.78)
  if (bundled) {
    box(0, hip + 0.23, 0.54, 0.8, 0.68, fabric)
    box(0, hip - 0.1, 0.59, 0.19, 0.74, fabric)
    box(0.28, hip + 0.24, 0.03, 0.54, 0.05, ink)
    if (cold) {
      box(0, hip + 0.59, 0.68, 0.18, 0.74, knit)
      box(0.31, hip + 0.39, 0.1, 0.34, 0.18, knit, -0.15)
    }
  } else box(0, hip + 0.29, 0.43, 0.66, 0.57, shirt)
  const limb = (pivot, side, angle, down, l, h, d, color) =>
    box(Math.sin(angle) * down, pivot - Math.cos(angle) * down, l, h, d, color, side, angle)
  for (const s of sides) {
    // Swing from the joints, with opposite arm and leg travelling together.
    const swing = s * stride * 0.43
    const step = Math.max(0, s * lift) * 0.11
    limb(hip, s * 0.15, swing, 0.28 - step, 0.25, 0.63, 0.24, ink)
    box(
      Math.sin(swing) * 0.63 + 0.04,
      hip - Math.cos(swing) * 0.63 + step,
      0.34,
      0.17,
      0.25,
      cream,
      s * 0.15,
    )
    if (rain && s === 1) {
      // Keep the grip steady relative to the torso while the free arm swings.
      box(0.05, hip + 0.39, 0.24, 0.43, 0.21, fabric, 0.39, 0.32)
      box(0.25, hip + 0.3, 0.43, 0.2, 0.21, fabric, 0.36, 0.42)
      box(0.43, hip + 0.4, 0.19, 0.21, 0.2, cold ? ink : skin, 0.31)
    } else {
      limb(
        hip + 0.5,
        s * 0.36,
        -swing,
        bundled ? 0.22 : 0.16,
        0.25,
        bundled ? 0.59 : 0.46,
        0.18,
        fabric,
      )
      limb(hip + 0.5, s * 0.36, -swing, 0.49, 0.2, 0.24, 0.17, cold ? ink : skin)
    }
  }
  box(0, hip + 0.91, 0.59, 0.59, 0.62, skin)
  for (const s of sides) box(0.3, hip + 0.89, 0.04, 0.12, 0.08, ink, s * 0.15)
  box(-0.02, hip + 1.19, 0.68, 0.24, 0.69, cut)
  box(-0.25, hip + 0.98, 0.23, style === 1 ? 0.8 : 0.4, 0.66, cut)
  if (rain) {
    const canopy = slickers[(w.color + style + 1) % slickers.length]
    box(0.38, hip + 1.15, 0.05, 1.78, 0.05, ink, 0.31, 0.07)
    umbrella(0.32, hip + 1.81, 1.89, 0.44, 1.89, canopy, 0.31)
    box(0.32, hip + 2.05, 0.12, 0.12, 0.12, ink, 0.31)
  } else if (cold) {
    box(0, hip + 1.23, 0.76, 0.15, 0.77, knit)
    box(0, hip + 1.39, 0.66, 0.2, 0.67, fabric)
    box(0, hip + 1.54, 0.23, 0.16, 0.23, cream)
  } else if (style === 2) {
    box(0.07, hip + 1.29, 0.91, 0.12, 0.72, shirt)
    box(-0.03, hip + 1.41, 0.62, 0.16, 0.65, shirt)
  } else if (style === 3) box(-0.21, hip + 1.39, 0.33, 0.29, 0.34, cut)
  if (w.color % 3 === 0) {
    box(-0.29, hip + 0.26, 0.23, 0.5, 0.49, 0x374361)
    box(-0.41, hip + 0.21, 0.06, 0.19, 0.33, 0xe79449)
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
