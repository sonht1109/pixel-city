import { metres } from './map.js'

// Midpoint and heading of the straight stretch of Khao San Road, Bangkok.
export const khaoSan = { lat: 13.7589, lon: 100.4973, name: 'Songkran, Khao San Road, Bangkok' }
export const streetAngle = 0.458
export const splashHour = 15
export const songkranDates = (year) => ['04-13', '04-14', '04-15'].map((day) => year + '-' + day)

export function khaoSanLocation(region) {
  const x = (khaoSan.lon - region.lon) * region.dx
  const z = (region.lat - khaoSan.lat) * metres
  if (Math.max(Math.abs(x - region.cx), Math.abs(z - region.cz)) > 300) return null
  return { x, z }
}

export function songkran(region, { date, hour }) {
  if (!region || hour < 12 || hour >= 22 || !songkranDates(date.slice(0, 4)).includes(date))
    return null
  const location = khaoSanLocation(region)
  if (!location) return null
  return {
    kind: 'songkran',
    openToTraffic,
    ...location,
    date,
    hour,
    label: 'Songkran water fight',
    // Reserve the road and both refill pavements up to the cross streets.
    pedestrianClosure: {
      ...location,
      c: Math.cos(streetAngle),
      s: Math.sin(streetAngle),
      h: 195,
      w: 7,
    },
  }
}

// Keep the cached street and its pavements intact when closing the vehicle graph.
export function openToTraffic(road) {
  return road.way !== 23610119
}
