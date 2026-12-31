import { metres } from './map.js'
import { endHour, releaseEnd } from './shuttle-times.js'

// CAD Cultural Center Lanna, Mae On. Use the festival guide's on-site pin.
export const venue = { lat: 18.766364, lon: 99.242175, name: 'Yi Peng, Chiang Mai' }
export const releaseHour = 20.25

// First of two consecutive evenings. Use the published CAD programme where
// available. Otherwise estimate the November full moon from a mean lunation.
const openings = { 2024: 15, 2025: 5, 2026: 24, 2027: 13 }
export function openingDate(year) {
  const moon = Date.UTC(2026, 10, 24, 21)
  const period = 29.53059 * 86400000
  const cycles = Math.round((Date.UTC(year, 10, 15, 12) - moon) / period)
  const start = openings[year] ? Date.UTC(year, 10, openings[year]) : moon + cycles * period
  return new Date(start).toISOString().slice(0, 10)
}

export function yiPeng(region, { date, hour }) {
  if (!region || hour < 14.5 || hour > endHour) return null
  const x = (venue.lon - region.lon) * region.dx
  const z = (region.lat - venue.lat) * metres
  if (Math.max(Math.abs(x - region.cx), Math.abs(z - region.cz)) > 400) return null
  const start = openingDate(Number(date.slice(0, 4)))
  const offset = Date.parse(date) - Date.parse(start)
  if (offset !== 0 && offset !== 86400000) return null
  return {
    kind: 'yi-peng',
    x,
    z,
    date,
    hour,
    ...festivalPhase(hour),
  }
}

export function festivalPhase(hour) {
  const leaving = hour * 3600 >= releaseEnd
  const release = hour >= releaseHour && !leaving
  return {
    label: release ? 'Lantern release' : leaving ? 'Leaving Yi Peng' : 'Yi Peng festival',
    candles: hour >= 19 + 40 / 60,
    release,
    leaving,
  }
}
