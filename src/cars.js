import { cream, glass, headlight, ink, shade, sides, silver, tire } from './palette.js'

// Local coordinates in metres, facing +X. Parts take a center, dimensions,
// color, and optionally a side offset and rotation in the X/Y plane.

// An octagonal tire and a slightly wider, inset hub on each axle.
export function axle(wheel, x, d, width, hub = silver) {
  const y = (d / 2) * Math.cos(Math.PI / 8)
  wheel(x, y, d, d, width - 0.04, tire)
  wheel(x, y, d * 0.53, d * 0.53, width, hub)
}

function pillars(box, x, y, length, height, side, c, slope = 0.18) {
  const inset = length * slope
  for (const end of sides)
    for (const s of sides)
      box(
        x + (end * (length - inset)) / 2,
        y + height / 2,
        0.13,
        Math.hypot(inset, height),
        0.1,
        c,
        s * side,
        end * Math.atan2(inset, height),
      )
}

function lights({ lamp, pool }, brake, front, rear, y, half, lampH = 0.3) {
  for (const s of sides) {
    lamp(front, y, 0.12, lampH, 0.46, headlight, s * (half - 0.28))
    lamp(-rear, y + 0.04, 0.12, lampH + 0.06, 0.4, brake, s * (half - 0.26))
  }
  pool(5.9, 0.12, 8.4, 1, 4, 0xffe6a8)
  pool(-3, 0.12, 2.6, 1, 2.8, brake)
}

const mirrors = (box, x, y, c, side) => {
  for (const s of sides) box(x, y, 0.26, 0.19, 0.22, c, s * side)
}

export const cars = {
  truck: boxTruck,
  sedan(p, c, brake, top = c) {
    const { box, wheel, cabin, shadow } = p
    shadow(4.7, 2.3)
    box(0, 0.42, 4.4, 0.34, 1.9, ink)
    box(0, 0.74, 4.5, 0.5, 2, c)
    box(1.42, 1.02, 1.56, 0.1, 1.86, top)
    box(-1.72, 1.06, 0.98, 0.18, 1.88, top)
    for (const s of sides) axle(wheel, s * 1.42, 0.84, 2.16)
    cabin(-0.28, 1.27, 2.7, 0.58, 1.76, glass)
    box(-0.28, 1.27, 0.13, 0.58, 1.79, c)
    pillars(box, -0.28, 0.98, 2.7, 0.58, 0.86, top)
    box(-0.28, 1.6, 1.78, 0.12, 1.74, top)
    box(2.24, 0.72, 0.08, 0.2, 0.9, silver)
    box(-2.24, 0.62, 0.08, 0.18, 0.6, cream)
    mirrors(box, 0.72, 1.08, c, 0.98)
    lights(p, brake, 2.24, 2.24, 0.82, 1, 0.22)
  },
  suv(p, c, brake) {
    const { box, wheel, cabin, shadow } = p
    shadow(4.7, 2.4)
    box(0, 0.6, 4.4, 0.42, 2.06, ink)
    box(0, 1.06, 4.5, 0.62, 2.06, c)
    box(1.5, 1.42, 1.4, 0.14, 1.9, c)
    for (const s of sides) {
      axle(wheel, s * 1.42, 1.06, 2.24)
      box(s * 1.42, 0.98, 1.3, 0.18, 2.14, ink)
      box(-0.6, 2.26, 2.3, 0.09, 0.1, silver, s * 0.8)
    }
    cabin(-0.62, 1.74, 3.2, 0.76, 1.94, glass)
    box(-0.62, 1.74, 0.14, 0.76, 1.97, c)
    box(-1.72, 1.74, 0.22, 0.74, 1.96, c)
    pillars(box, -0.62, 1.37, 3.2, 0.74, 0.94, c)
    box(-0.62, 2.15, 2.3, 0.14, 1.92, c)
    box(2.25, 1.06, 0.08, 0.36, 1, ink)
    mirrors(box, 0.62, 1.5, ink, 1)
    lights(p, brake, 2.24, 2.24, 1.14, 1.03, 0.24)
  },
  // Short two-door electric box: upright glass, flat contrast roof, black cladding.
  mini(p, c, brake) {
    const { box, wheel, shadow } = p
    shadow(3.6, 2.2)
    box(0, 0.56, 3.36, 0.36, 1.9, ink)
    box(0, 0.98, 3.4, 0.56, 1.9, c)
    for (const s of sides) {
      axle(wheel, s * 1.12, 0.98, 2.1)
      box(s * 1.12, 0.93, 1.2, 0.22, 2.02, ink)
      box(s * 1.72, 0.58, 0.14, 0.26, 1.7, ink)
    }
    box(1.24, 1.3, 0.88, 0.12, 1.8, c)
    box(-0.42, 1.6, 2.44, 0.7, 1.78, glass)
    for (const x of [-1.6, -0.55, 0.76]) box(x, 1.6, x === -0.55 ? 0.34 : 0.15, 0.72, 1.82, c)
    box(-0.42, 2.02, 2.6, 0.16, 1.92, c === 0xfffaf0 ? ink : cream)
    box(1.72, 1.06, 0.07, 0.3, 1.72, ink)
    box(1.76, 1.06, 0.04, 0.1, 0.5, silver)
    box(-1.74, 1, 0.08, 0.34, 0.5, cream)
    mirrors(box, 0.72, 1.42, ink, 0.98)
    lights(p, brake, 1.74, 1.72, 1.06, 0.95, 0.22)
  },
  hatch(p, c, brake) {
    const { box, wheel, cabin, shadow } = p
    shadow(3.9, 2.2)
    box(0, 0.42, 3.66, 0.34, 1.84, ink)
    box(0, 0.8, 3.76, 0.6, 1.92, c)
    box(1.3, 1.13, 1, 0.12, 1.76, c)
    for (const s of sides) axle(wheel, s * 1.2, 0.8, 2.08)
    cabin(-0.36, 1.42, 2.84, 0.68, 1.76, glass)
    box(-0.36, 1.42, 0.13, 0.68, 1.79, c)
    box(-1.46, 1.36, 0.36, 0.56, 1.79, c)
    pillars(box, -0.36, 1.08, 2.84, 0.68, 0.86, c)
    box(-0.5, 1.8, 2.06, 0.13, 1.74, c)
    box(1.88, 0.62, 0.07, 0.22, 0.9, ink)
    mirrors(box, 0.62, 1.2, c, 0.95)
    lights(p, brake, 1.86, 1.86, 0.9, 0.96, 0.3)
  },
  mpv(p, c, brake) {
    const { box, wheel, cabin, shadow } = p
    shadow(4.7, 2.36)
    box(0, 0.48, 4.42, 0.38, 1.94, ink)
    box(0, 0.94, 4.5, 0.68, 2.02, c)
    box(1.72, 1.32, 0.94, 0.12, 1.84, c)
    for (const s of sides) axle(wheel, s * 1.46, 0.88, 2.18)
    cabin(-0.32, 1.66, 3.9, 0.8, 1.9, glass)
    for (const x of [-1.24, 0.16]) box(x, 1.66, 0.14, 0.8, 1.93, c)
    pillars(box, -0.32, 1.26, 3.9, 0.8, 0.92, c)
    box(-0.44, 2.09, 2.66, 0.14, 1.86, c)
    box(2.25, 0.98, 0.07, 0.12, 1.5, silver)
    mirrors(box, 1.02, 1.38, c, 1)
    lights(p, brake, 2.24, 2.24, 1.02, 1.01, 0.24)
  },
  pickup(p, c, brake) {
    const { box, wheel, cabin, shadow } = p
    shadow(4.7, 2.4)
    box(0, 0.62, 4.42, 0.4, 2, ink)
    box(1.02, 1.06, 2.46, 0.62, 2.04, c)
    box(1.62, 1.42, 1.24, 0.14, 1.88, c)
    // Open bed: floor, two walls and a tailgate.
    box(-1.2, 0.92, 2.06, 0.2, 2.04, shade(c, 0.6))
    for (const s of sides) box(-1.2, 1.2, 2.06, 0.5, 0.14, c, s * 0.95)
    box(-2.2, 1.18, 0.12, 0.54, 2.02, c)
    for (const s of sides) axle(wheel, s * 1.44, 1.04, 2.2)
    cabin(0.28, 1.74, 2.1, 0.74, 1.86, glass)
    box(0.22, 1.74, 0.14, 0.74, 1.89, c)
    pillars(box, 0.28, 1.37, 2.1, 0.74, 0.91, c)
    box(0.28, 2.15, 1.42, 0.14, 1.84, c)
    box(-0.98, 1.3, 0.8, 0.62, 0.8, 0xc99658, -0.38)
    box(-1.62, 1.2, 0.56, 0.42, 0.7, 0x4f9b57, 0.36)
    box(2.25, 1.06, 0.08, 0.38, 1.1, ink)
    mirrors(box, 1, 1.5, ink, 1)
    lights(p, brake, 2.24, 2.24, 1.14, 1.02, 0.26)
  },
}

// The country's brand gives the body and colors of a taxi.
export function taxi(p, { body, color, top, belt, checks }, brake, occupied) {
  cars[body](p, color, brake, top)
  const { box, lamp } = p
  if (checks) for (const i of sides) box(-0.3 + i * 0.45, 0.86, 0.26, 0.18, 2.04, ink)
  if (belt) box(0, 0.84, 1.5, 0.2, 2.06, belt)
  const [x, y] = { sedan: [-0.28, 1.72], hatch: [-0.4, 1.92], mpv: [-0.44, 2.22] }[body]
  box(x, y, 0.34, 0.12, 0.8, ink)
  if (!occupied) lamp(x, y + 0.12, 0.26, 0.16, 0.7, 0xfff1ae)
}

// Compact cab-over truck. Keep the cargo body inside the standard car envelope.
function boxTruck(p, c, brake, rescue = false) {
  const { box, wheel, shadow } = p
  shadow(4.7, 2.4)
  box(0, 0.58, 4.46, 0.54, 2.04, ink)
  for (const s of sides) axle(wheel, s * 1.42, 1.02, 2.22)
  box(1.46, 1.08, 1.56, 0.76, 2.04, c)
  box(1.46, 1.8, 1.5, 0.7, 1.98, glass)
  box(0.84, 1.8, 0.28, 0.72, 2, c)
  box(1.46, 2.24, 1.58, 0.22, 2.06, c)
  box(2.23, 1.06, 0.08, 0.3, 0.88, ink)
  mirrors(box, 1.98, 1.63, ink, 1.02)
  box(-0.83, 1.83, 2.82, 2.12, 2.16, cream)
  box(-2.25, 1.88, 0.04, 1.94, 0.06, silver)
  box(-0.83, 1.04, 2.86, 0.24, 2.18, rescue ? 0xe3313d : c)
  if (rescue) {
    for (const [l, h] of [
      [1.06, 0.32],
      [0.32, 1.06],
    ]) {
      box(-0.83, 2, l, h, 2.2, 0xe3313d)
      box(-0.83, 2.91, l, 0.06, h, 0xe3313d)
    }
  } else {
    for (const x of [-2.18, -1.52, -0.86, -0.2, 0.46]) box(x, 2, 0.06, 1.62, 2.18, silver)
  }
  lights(p, brake, 2.24, 2.24, 0.88, 1.02)
}

export function lightBar({ box, lamp, pool }, x, y, flash, width = 1.5) {
  box(x, y, 0.36, 0.15, width, ink)
  const side = flash ? 1 : -1
  const color = flash ? 0x258aff : 0xff2438
  lamp(x, y + 0.17, 0.32, 0.24, width / 2, color, (side * width) / 4)
  pool(x, 0.14, 6, 1, 5, color, side)
}

export function responseCar(p, model, brake, flash) {
  if (model === 'ambulance') {
    boxTruck(p, cream, brake, true)
    lightBar(p, 1.28, 2.42, flash)
  } else {
    cars.sedan(p, 0x184184, brake, cream)
    p.box(-0.28, 0.82, 2.1, 0.36, 2.04, cream)
    p.box(-0.3, 0.86, 0.42, 0.32, 2.06, 0xffb42c)
    lightBar(p, -0.28, 1.73, flash)
  }
}
