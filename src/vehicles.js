// Body sizes are half extents in metres. Occupancy and tracks share them.
// The stop value is the distance from the body center to the stop line.
export const CAR = 0
export const BIKE = 1
export const BUS = 2
export const kinds = [
  { half: 2.25, width: 1.14, stop: 2.25, speed: 10, spread: 6, accel: 3.4 },
  { half: 1.2, width: 0.4, stop: 2.25, speed: 10, spread: 6, accel: 4.2 },
  { half: 5.15, width: 1.26, stop: 5.2, speed: 8.5, spread: 3, accel: 2.2 },
]
// Lamps stand out from the front and the back of each body.
export const lampDepth = 0.08
