import { axle, lightBar } from './cars.js'
import { cream, glass, headlight, ink, shade, sides, silver, skins, tire } from './palette.js'
import { ride, worn } from './wardrobe.js'

const helmets = {
  bare({ box }, x, y, c) {
    box(x - 0.06, y + 0.27, 0.62, 0.18, 0.63, c)
    box(x - 0.26, y + 0.06, 0.16, 0.38, 0.62, c)
  },
  half({ box }, x, y, c) {
    box(x, y + 0.28, 0.66, 0.26, 0.66, c)
    box(x + 0.34, y + 0.2, 0.18, 0.07, 0.56, shade(c, 0.7))
  },
  full({ box }, x, y, c) {
    box(x, y + 0.02, 0.72, 0.63, 0.69, c)
    box(x + 0.21, y, 0.42, 0.26, 0.72, ink)
  },
  nonla({ box }, x, y) {
    box(x, y + 0.3, 0.78, 0.12, 0.78, 0xe6cd92)
    box(x, y + 0.42, 0.56, 0.12, 0.56, 0xf3e0ae)
    box(x, y + 0.54, 0.28, 0.12, 0.28, 0xe6cd92)
  },
}

// Seated rider with bent knees and hands on the bars.
function rider({ box }, x, y, o, skin, lean = -0.12) {
  const bulk = o.bulky ? 0.08 : 0
  box(x, 1.37 + y, 0.46 + bulk, 0.72, 0.56 + bulk, o.top, 0, lean)
  if (o.raincoat === 'cape') {
    // The cape runs over the bars and down past the seat.
    box(x + 0.3, 1.24 + y, 1.16, 0.12, 0.79, o.top, 0, -0.1)
    box(x - 0.28, 1 + y, 0.5, 0.56, 0.79, o.top, 0, 0.16)
    box(x + 0.62, 1.06 + y, 0.42, 0.42, 0.78, shade(o.top, 0.9), 0, 0.2)
  } else if (o.raincoat) {
    // Long tails cover the seat and thighs, with a reflective band.
    box(x + 0.02, 1.06 + y, 0.94, 0.32, 0.76, o.top, 0, 0.1)
    box(x + 0.02, 1.1 + y, 0.96, 0.08, 0.77, cream, 0, 0.1)
  }
  if (o.skirt) box(x + 0.18, 1 + y, 0.76, 0.24, 0.68, o.skirt)
  for (const s of sides) {
    if (!o.skirt) box(x + 0.22, 0.98 + y, 0.62, 0.24, 0.19, o.legs, s * 0.26)
    box(x + 0.44, 0.7 + y, 0.2, 0.5, 0.18, o.skirt ? (o.tights ?? skin) : o.legs, s * 0.26)
    box(x + 0.32, 1.46 + y, 0.6, 0.2, 0.17, o.top, s * 0.3, -0.24)
    if (o.gloves) box(x + 0.58, 1.4 + y, 0.17, 0.18, 0.19, o.gloves, s * 0.3)
  }
  if (o.scarf) box(x + 0.04, 1.68 + y, 0.64, 0.17, 0.7, o.scarf)
  const hx = x + 0.08 - lean * 0.2,
    hy = 1.98 + y
  if (o.helmet !== 'full') {
    box(hx, hy, 0.56, 0.56, 0.6, skin)
    if (o.hood) {
      box(hx - 0.1, hy - 0.08, 0.62, 0.52, 0.7, o.top)
      box(hx + 0.26, hy - 0.06, 0.06, 0.4, 0.46, skin)
    }
    if (o.mask) box(hx + 0.28, hy - 0.12, 0.06, 0.24, 0.54, o.mask)
    else for (const s of sides) box(hx + 0.29, hy - 0.02, 0.04, 0.12, 0.08, ink, s * 0.14)
  }
  if (o.longHair) box(hx - 0.25, hy - 0.22, 0.2, 0.8, 0.58, o.hairColor)
  helmets[o.helmet]({ box }, hx, hy, o.hatColor)
}

const fork = (box, x, c = silver) => box(x, 0.85, 0.16, 1, 0.2, c, 0, 0.26)

const frames = {
  // Slim everyday underbone with a big wheel at each end.
  wave({ box, wheel, lamp }, c, brake) {
    for (const s of sides) axle(wheel, s * 0.82, 0.78, 0.22)
    box(-0.1, 0.52, 0.8, 0.3, 0.36, 0x59606e)
    box(-0.62, 0.82, 0.96, 0.2, 0.36, c)
    box(-0.36, 0.97, 1.04, 0.13, 0.4, tire)
    fork(box, 0.72)
    box(0.52, 0.86, 0.22, 0.7, 0.62, c, 0, 0.3)
    box(0.6, 1.4, 0.3, 0.26, 0.42, c)
    box(0.5, 1.48, 0.12, 0.1, 0.78, ink)
    box(-0.5, 0.42, 0.9, 0.14, 0.12, silver, 0.24)
    lamp(0.78, 1.4, 0.1, 0.2, 0.3, headlight)
    lamp(-1.12, 0.86, 0.12, 0.16, 0.28, brake)
  },
  // Flat floor, wide apron and a deep rear body.
  scooter({ box, wheel, lamp }, c, brake) {
    for (const s of sides) axle(wheel, s * 0.84, 0.64, 0.28)
    box(0.06, 0.42, 0.9, 0.16, 0.5, ink)
    box(-0.62, 0.72, 1.06, 0.5, 0.52, c)
    box(-0.42, 1.01, 1.02, 0.14, 0.48, tire)
    box(0.68, 0.92, 0.26, 0.92, 0.66, c, 0, 0.22)
    box(0.84, 0.56, 0.5, 0.16, 0.34, c)
    box(0.6, 1.44, 0.32, 0.22, 0.4, c)
    box(0.5, 1.5, 0.12, 0.1, 0.78, ink)
    lamp(0.92, 1.12, 0.12, 0.2, 0.42, headlight)
    lamp(-1.16, 0.82, 0.1, 0.18, 0.44, brake)
  },
  // Round rear cowls, chrome trim, tan seat and a lamp on the bars.
  retro({ box, wheel, lamp }, c, brake) {
    for (const s of sides) axle(wheel, s * 0.84, 0.6, 0.26, cream)
    box(0.06, 0.4, 0.9, 0.12, 0.52, silver)
    box(-0.64, 0.66, 0.86, 0.46, 0.76, c)
    box(-0.64, 0.8, 1.08, 0.3, 0.5, c)
    box(-0.36, 1.01, 0.96, 0.15, 0.46, 0xa5633a)
    box(0.66, 0.88, 0.16, 0.92, 0.72, c, 0, 0.18)
    box(0.74, 0.9, 0.06, 0.6, 0.12, cream, 0, 0.18)
    box(0.86, 0.54, 0.56, 0.2, 0.34, c)
    box(0.58, 1.44, 0.3, 0.24, 0.34, c)
    box(0.5, 1.5, 0.12, 0.1, 0.78, silver)
    lamp(0.76, 1.45, 0.1, 0.24, 0.28, headlight)
    lamp(-1.2, 0.76, 0.08, 0.16, 0.22, brake)
  },
  cub({ box, wheel, lamp }, c, brake) {
    for (const s of sides) axle(wheel, s * 0.82, 0.8, 0.2)
    box(-0.08, 0.5, 0.6, 0.3, 0.34, silver)
    box(-0.5, 0.8, 0.9, 0.28, 0.32, c)
    box(-0.26, 1, 0.62, 0.16, 0.42, 0xa5633a)
    box(-0.92, 0.99, 0.46, 0.06, 0.42, silver)
    box(-0.92, 1.18, 0.42, 0.32, 0.46, 0xc99658)
    fork(box, 0.74, c)
    box(0.48, 0.78, 0.12, 0.74, 0.7, cream, 0, 0.26)
    box(0.82, 0.86, 0.6, 0.1, 0.26, c)
    box(0.5, 1.48, 0.12, 0.1, 0.78, silver)
    lamp(0.76, 1.36, 0.14, 0.24, 0.26, headlight)
    lamp(-1.16, 0.8, 0.1, 0.14, 0.2, brake)
  },
  sport({ box, wheel, lamp }, c, brake) {
    for (const s of sides) axle(wheel, s * 0.8, 0.84, 0.28, c)
    box(-0.04, 0.6, 0.76, 0.44, 0.38, 0x59606e)
    box(0.16, 1, 0.68, 0.32, 0.44, c)
    box(-0.38, 1.02, 0.52, 0.14, 0.38, tire)
    box(-0.82, 1.16, 0.64, 0.16, 0.3, c, 0, -0.3)
    fork(box, 0.7, 0xe0a94a)
    box(0.74, 1.14, 0.46, 0.46, 0.5, c, 0, 0.35)
    box(0.68, 1.46, 0.08, 0.28, 0.4, glass, 0, 0.6)
    box(0.5, 1.34, 0.12, 0.1, 0.76, ink)
    box(-0.62, 0.62, 0.7, 0.16, 0.14, silver, 0.26, 0.25)
    lamp(0.98, 1.1, 0.1, 0.16, 0.4, headlight)
    lamp(-1.1, 1.26, 0.1, 0.12, 0.24, brake)
  },
  ebike({ box, wheel, lamp }, c, brake) {
    for (const s of sides) axle(wheel, s * 0.84, 0.72, 0.16)
    box(-0.05, 0.44, 0.84, 0.16, 0.34, c)
    box(-0.36, 0.72, 0.18, 0.5, 0.2, c)
    box(-0.3, 1, 0.44, 0.14, 0.38, tire)
    box(-0.86, 0.94, 0.56, 0.07, 0.32, ink)
    fork(box, 0.72, c)
    box(0.5, 1.46, 0.1, 0.08, 0.76, ink)
    box(0.92, 1.2, 0.42, 0.32, 0.48, silver)
    lamp(0.84, 0.94, 0.08, 0.14, 0.18, headlight)
  },
  bicycle({ box, wheel }, c) {
    for (const s of sides) axle(wheel, s * 0.78, 0.8, 0.1)
    box(-0.02, 0.78, 0.94, 0.09, 0.1, c, 0, 0.18)
    box(0.12, 0.6, 0.78, 0.08, 0.1, c, 0, 0.6)
    box(-0.3, 0.72, 0.1, 0.56, 0.1, c)
    box(-0.28, 1, 0.34, 0.1, 0.26, ink)
    fork(box, 0.68, c)
    box(0.5, 1.4, 0.08, 0.08, 0.72, silver)
  },
}

// Where the rider sits on each frame.
const seats = {
  wave: -0.14,
  scooter: -0.22,
  retro: -0.22,
  cub: -0.16,
  sport: -0.26,
  ebike: -0.2,
  delivery: -0.02,
  flowers: -0.22,
}
const blooms = [0xff7993, 0xffc432, 0xf04b41, 0xfffaf0]

export function motorbike(parts, v, c, brake, clothing, flash) {
  const { box, pool, shadow } = parts
  const [front, back] = worn(v, clothing, ride)
  const skin = skins[v.skin]
  shadow(2.52, 0.91)
  if (v.emergency) {
    frames.sport(parts, cream, brake)
    rider(parts, seats.sport, 0, front, skin)
    box(-0.88, 1, 0.5, 0.45, 0.79, 0x184184)
    lightBar(parts, 0.64, 1.54, flash, 0.7)
  } else if (v.model === 'delivery') {
    frames.wave(parts, ink, brake)
    box(-0.82, 1.42, 0.68, 0.74, 0.78, v.brand.color)
    box(-0.82, 1.62, 0.7, 0.1, 0.79, cream)
    rider(parts, seats.delivery, 0, front, skin)
  } else if (v.model === 'flowers') {
    frames.bicycle(parts, c)
    box(-0.86, 0.96, 0.6, 0.34, 0.76, 0xc99658)
    blooms.forEach((bloom, i) =>
      box(-1 + (i % 2) * 0.3, 1.26, 0.27, 0.3, 0.34, bloom, i < 2 ? -0.19 : 0.19),
    )
    rider(parts, seats.flowers, 0, { ...front, helmet: 'nonla' }, skin)
  } else {
    const taxi = v.model === 'biketaxi'
    if (taxi) frames.wave(parts, ink, brake)
    else frames[v.model](parts, c, brake)
    if (v.pillion || taxi) {
      rider(parts, 0, 0, front, skin)
      if (v.pillion || !v.stops) rider(parts, -0.64, 0.06, back, skin)
    } else rider(parts, seats[v.model], 0, front, skin, v.model === 'sport' ? -0.34 : undefined)
  }
  if (v.model !== 'flowers') pool(3.4, 0.12, 5.4, 1, 2.2, 0xffe6a8)
}

// The passenger sits in front of the driver, between two wheels.
export function cyclo(p, v, c, clothing) {
  const [driver, fare] = worn(v, clothing, ride)
  const { box, wheel, shadow } = p
  shadow(2.9, 1.3)
  wheel(-1.02, 0.42, 0.9, 0.9, 0.1, tire)
  wheel(-1.02, 0.42, 0.4, 0.4, 0.12, silver)
  wheel(0.62, 0.42, 0.9, 0.9, 1.12, tire)
  wheel(0.62, 0.42, 0.4, 0.4, 1.14, silver)
  box(0.62, 0.62, 0.94, 0.2, 0.9, c)
  box(0.18, 1.06, 0.16, 0.9, 0.92, c, 0, 0.16)
  for (const s of sides) box(0.62, 0.92, 0.84, 0.12, 0.1, silver, s * 0.46)
  box(0.62, 0.78, 0.74, 0.14, 0.76, 0xf04b41)
  box(0.4, 2.02, 1.16, 0.1, 1.06, 0xf04b41)
  box(0.4, 1.92, 1.18, 0.12, 1.08, 0xffc432)
  for (const s of sides) box(0.02, 1.6, 0.08, 0.8, 0.08, silver, s * 0.46)
  box(1.22, 0.4, 0.4, 0.08, 0.7, silver)
  box(-0.42, 0.66, 1.1, 0.1, 0.1, silver)
  box(-0.86, 0.94, 0.3, 0.12, 0.26, ink)
  // Passenger in the seat.
  box(0.44, 1.14, 0.34, 0.56, 0.5, fare.top)
  box(0.7, 0.92, 0.5, 0.2, 0.5, fare.legs)
  box(0.5, 1.58, 0.42, 0.42, 0.46, skins[v.skin])
  rider(p, -0.9, 0.1, { ...driver, helmet: 'nonla' }, skins[v.skin])
}

// Thai three-wheeler with the driver in front and an open bench below a canopy.
export function tuktuk({ box, wheel, lamp, pool, shadow }, v, c, brake, clothing) {
  const [driver, fare] = worn(v, clothing, ride)
  const skin = skins[v.skin]
  shadow(3, 1.5)
  axle(wheel, 1.02, 0.66, 0.2)
  axle(wheel, -0.78, 0.66, 1.42)
  box(-0.1, 0.42, 2.4, 0.16, 1.16, ink)
  box(-0.74, 0.68, 1.16, 0.38, 1.36, c)
  box(-1.28, 0.98, 0.14, 0.66, 1.34, c)
  box(-0.72, 0.93, 0.6, 0.14, 1.16, 0xad3d42)
  box(-1.1, 1.2, 0.14, 0.46, 1.16, 0xad3d42)
  box(1.02, 0.78, 0.34, 0.3, 0.42, c)
  box(0.84, 0.98, 0.2, 0.36, 1.16, c, 0, 0.14)
  box(0.78, 1.48, 0.06, 0.62, 1.08, glass, 0, 0.14)
  box(-0.24, 1.9, 2.3, 0.08, 1.4, 0xffc432)
  box(-0.24, 1.98, 2.16, 0.12, 1.3, c)
  for (const s of sides) {
    box(0.72, 1.5, 0.08, 0.78, 0.08, silver, s * 0.6)
    box(-1.26, 1.56, 0.08, 0.66, 0.08, silver, s * 0.6)
    box(-0.7, 1.08, 0.94, 0.08, 0.06, silver, s * 0.65)
    box(0.52, 1.22, 0.5, 0.16, 0.15, driver.top, s * 0.26)
    lamp(-1.38, 0.8, 0.08, 0.2, 0.2, brake, s * 0.5)
  }
  for (const [x, side, o] of [
    [0.24, 0, driver],
    [-0.76, -0.26, fare],
  ]) {
    box(x, 1.18, 0.34, 0.54, 0.46, o.top, side)
    box(x + 0.24, 0.94, 0.42, 0.18, 0.44, o.legs, side)
    box(x + 0.04, 1.6, 0.4, 0.38, 0.44, skin, side)
    box(x, 1.76, 0.44, 0.14, 0.47, o.hairColor, side)
  }
  lamp(1.24, 0.92, 0.1, 0.2, 0.26, headlight)
  pool(3.8, 0.12, 5.4, 1, 2.4, 0xffe6a8)
}
