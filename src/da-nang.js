import { metres } from './map.js'
import { exitTime } from './festival-trips.js'

// On the Hàn River between Hàn River Port and the Trần Hưng Đạo grandstands.
export const river = { lat: 16.08025, lon: 108.22492, name: 'Fireworks festival, Đà Nẵng' }
export const showHour = 20.5
export const shuttleDistance = 230
export const gates = 17
export const closing = 22
export const lastShuttle = closing + 0.5

// https://diff.vn/en/diff-news/all-about-diff-2026-one-of-the-worlds-most-exciting-summer-festivals/
const published = { 2026: ['05-30', '06-06', '06-13', '06-20', '06-27', '07-11'] }

export function fireworksSchedule(year) {
  if (published[year])
    return { dates: published[year].map((day) => year + '-' + day), estimated: false }
  // Until dates are announced, model five Saturdays from the last Saturday
  // in May, then a week off before the final. Label this in the picker.
  const may = new Date(Date.UTC(year, 4, 31))
  const first = may.getTime() - ((may.getUTCDay() + 1) % 7) * 86400000
  const dates = [0, 1, 2, 3, 4, 6].map((week) =>
    new Date(first + week * 7 * 86400000).toISOString().slice(0, 10),
  )
  return { dates, estimated: true }
}

// The official programme runs 20:00–22:00. Model two 20-minute sets within it.
// https://danangfantasticity.com/en/important-notes-for-attending-diff-2026
export function fireworksPhase(hour) {
  const set = [showHour, 21.25].findIndex((start) => hour >= start && hour < start + 1 / 3) + 1
  const leaving = hour >= closing
  const label = leaving
    ? 'Leaving DIFF'
    : set
      ? 'Hàn River fireworks'
      : hour < 20
        ? 'Arriving at DIFF'
        : 'DIFF stage show'
  return { set, leaving, label }
}

export function daNang(region, { date, hour }) {
  if (!region || hour < gates || hour > lastShuttle + exitTime(shuttleDistance) / 3600) return null
  const x = (river.lon - region.lon) * region.dx
  const z = (region.lat - river.lat) * metres
  if (Math.max(Math.abs(x - region.cx), Math.abs(z - region.cz)) > 400) return null
  const { dates } = fireworksSchedule(Number(date.slice(0, 4)))
  const night = dates.indexOf(date)
  if (night < 0) return null
  return { kind: 'diff', x, z, date, hour, night, ...fireworksPhase(hour) }
}
