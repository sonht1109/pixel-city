import { axle } from './cars.js'
import { cream, glass, headlight, ink, sides, silver, skins, tire } from './palette.js'

const green = 0x24b36b
const yellow = 0xffce32
const orange = 0xff6c1c

export function garbageTruck({ box, wheel, lamp, pool, shadow }, brake, flash) {
  shadow(4.7, 2.4)
  box(0, 0.49, 4.5, 0.36, 2, ink)
  for (const x of [-1.44, 1.45]) axle(wheel, x, 0.9, 2.26)
  // White cab, wraparound windshield and roof beacon.
  box(1.43, 1.09, 1.62, 0.94, 2.12, cream)
  box(1.43, 1.94, 1.56, 0.82, 2.04, glass)
  box(1.44, 2.14, 1.56, 0.13, 2.06, 0x76a4bf)
  for (const x of [0.74, 2.1]) box(x, 1.94, 0.14, 0.83, 2.08, cream)
  box(1.43, 2.4, 1.64, 0.19, 2.15, cream)
  box(1.43, 1.3, 1.64, 0.18, 2.14, orange)
  box(2.24, 0.97, 0.09, 0.36, 1.02, ink)
  box(1.4, 2.56, 0.48, 0.12, 1.52, ink)
  lamp(1.4, 2.73, 0.43, 0.25, 1.4, flash ? 0xffbd24 : 0xd96117)
  // Ribbed compactor and a recessed loading hatch on either side.
  box(-0.85, 1.59, 2.76, 1.84, 2.1, green)
  box(-0.85, 2.61, 2.44, 0.23, 1.92, green)
  for (const x of [-2.08, -0.38, 0.39]) box(x, 1.62, 0.15, 1.98, 2.22, 0x167950)
  for (const x of [-1.68, -1.11, -0.54]) box(x, 2.74, 0.13, 0.12, 1.94, 0x69d487)
  box(-1.19, 1.87, 1.31, 0.95, 2.14, ink)
  box(-1.19, 1.35, 1.46, 0.18, 2.24, yellow)
  box(-0.85, 0.95, 2.78, 0.16, 2.23, cream)
  for (const s of sides) {
    lamp(2.25, 0.98, 0.12, 0.27, 0.38, headlight, s * 0.8)
    lamp(-2.25, 1.11, 0.12, 0.43, 0.28, brake, s * 0.9)
    box(-2.24, 1.86, 0.09, 1.12, 0.22, yellow, s * 0.75)
  }
  pool(4.8, 0.12, 6, 1, 3.9, 0xffe6a8)
  pool(-2.8, 0.12, 2.6, 1, 3, brake)
}

function sack(box, x, y) {
  box(x, y, 0.58, 0.48, 0.65, 0x37405b)
  box(x, y + 0.27, 0.34, 0.16, 0.41, ink)
  box(x, y + 0.41, 0.21, 0.15, 0.23, silver)
}

export function trashBin({ box, shadow }, bin) {
  shadow(1.18, 1.3)
  box(-0.25, 0.14, 0.29, 0.28, 1.04, tire)
  box(0, 0.68, 0.83, 1.03, 0.94, 0x168455)
  box(0, 1.12, 0.95, 0.19, 1.04, green)
  box(0.43, 0.78, 0.05, 0.22, 0.52, cream)
  if (!bin.empty) sack(box, 0.1, 1.27)
  box(-0.04, bin.empty ? 1.28 : 1.64, 1.04, 0.15, 1.12, yellow, 0, bin.empty ? 0 : 0.88)
}

// High-visibility vest, reflective tape, gloves and work boots.
export function sanitationWorker({ box, lamp, shadow }, { skin, stride, carrying, lift }) {
  shadow(0.93, 0.78)
  for (const s of sides) {
    const step = s * stride
    box(0.13 * step, 0.43, 0.26, 0.68, 0.26, ink, s * 0.15, step * 0.4)
    box(0.25 * step + 0.04, 0.11, 0.36, 0.2, 0.27, tire, s * 0.15)
    const reach = carrying ? 1.25 + lift * 1.12 : -step * 0.42
    box(
      Math.sin(reach) * 0.28,
      1.26 - Math.cos(reach) * 0.28,
      0.23,
      0.56,
      0.2,
      orange,
      s * 0.38,
      reach,
    )
    box(Math.sin(reach) * 0.59, 1.26 - Math.cos(reach) * 0.59, 0.2, 0.21, 0.21, ink, s * 0.38)
  }
  box(0, 1.03, 0.52, 0.67, 0.61, orange)
  lamp(0, 1, 0.54, 0.14, 0.63, 0xedff87)
  box(0, 1.63, 0.59, 0.57, 0.62, skins[skin])
  for (const s of sides) box(0.3, 1.63, 0.04, 0.12, 0.08, ink, s * 0.15)
  box(0.08, 1.88, 0.88, 0.12, 0.73, yellow)
  lamp(0, 2, 0.64, 0.2, 0.67, yellow)
  if (carrying) sack(box, 0.61 + lift * 0.28, 1 + lift * 0.86)
}
