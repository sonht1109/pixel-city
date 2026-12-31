import { CatmullRomCurve3, Vector3 } from 'three'

// Yi Peng ends when the last shuttle clears the exit road. The picker
// and renderer use the same road length and stop timings.
const exit = [
  [0, 57],
  [50, 57],
  [87, 57],
  [125, 57],
  [145, 51],
  [154, 40],
  [171.8, -11.2],
  [194.6, -56.4],
  [220.7, -90.3],
  [238.5, -102.8],
  [268.2, -91.2],
]
export function curve(points) {
  return new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)))
}
export const outgoing = curve(exit)

// Every bus serves west, main, east in order. Cars only call at the main
// entrance. Reserve seven seconds between a bus leaving and the next vehicle
// passing its stop, including the three-second braking and acceleration ramps.
export const open = 14.5 * 3600
export const releaseEnd = 20.75 * 3600
export const lastCall = releaseEnd + 6 * 60
export const mainDwell = 10
export const cruise = 7
export const travel = (distance) => Math.abs(distance + 4) / cruise + 3
export const minInterval = 20
export const maxInterval = 32
export const clearance = 7
// Latest possible clearance time after a bus calls at the main entrance.
export function exitTime(length) {
  return mainDwell + travel(length) + (maxInterval - clearance) + 1.5
}
export const endHour = (lastCall + exitTime(outgoing.getLength())) / 3600
