import { metres } from './map.js'
import { exitTime } from './shuttle-times.js'

// The east shore of Hoàn Kiếm Lake. Model other years on the 2027 programme.
// https://thanglong.baochinhphu.vn/ha-noi-to-chuc-chuoi-hoat-dong-chao-don-nam-moi-2027-103261228154431072.htm
export const lake = { lat: 21.02744, lon: 105.85314, name: 'Hoàn Kiếm Lake, Hanoi' }
export const lakeAngle = 1.44
export const countdownHour = 24 - 10 / 3600
export const crowdHour = countdownHour - 1 / 3600
export const lateCrowdHour = 3 / 60
export const showEnd = 10 * 60
// All attendance times are seconds relative to midnight, including Dec 31.
export const gates = -6 * 3600
export const lastCall = showEnd + 4 * 60
export const shuttleDistance = 205
export const clearBy = lastCall + exitTime(shuttleDistance)

export function hanoiMoments(year) {
  const eve = year - 1 + '-12-31'
  const morning = year + '-01-01'
  return [
    { label: 'Arrivals · 19:00', date: eve, hour: 19 },
    { label: 'Stage show · 20:00', date: eve, hour: 20 },
    { label: 'Crowd view · 23:59:49', date: eve, hour: crowdHour },
    { label: 'Countdown · 23:59:50', date: eve, hour: countdownHour },
    { label: 'Fireworks · 00:00', date: morning, hour: 0 },
    { label: 'Crowd view · 00:03', date: morning, hour: lateCrowdHour },
    { label: 'Departures · 00:11', date: morning, hour: 11 / 60 },
    { label: 'Last rides · 00:13', date: morning, hour: 13 / 60 },
  ]
}

// Reserve the lakeside blocks of Đinh Tiên Hoàng for the event vehicles.
const serviceRoad = new Set([
  1559267207, 1594771723, 1594771725, 1594771724, 1594774185, 599200595, 1564630164, 1594771726,
  707035045,
])
const openToTraffic = (road) => !serviceRoad.has(road.way)

export function hanoi(region, { date, hour, dateShift = 0 }, live) {
  if (!region) return null
  const eve = date.endsWith('-12-31') && hour >= 24 + gates / 3600
  if (!eve && !(date.endsWith('-01-01') && hour <= clearBy / 3600)) return null
  const x = (lake.lon - region.lon) * region.dx
  const z = (region.lat - lake.lat) * metres
  if (Math.max(Math.abs(x - region.cx), Math.abs(z - region.cz)) > 350) return null

  // Keep the same scene through the date change. A picked hour advances
  // with the simulation. Now follows the actual second in Hanoi (UTC+7).
  const year = Number(date.slice(0, 4)) + Number(eve)
  return {
    kind: 'hanoi',
    x,
    z,
    year,
    date: year - 1 + '-12-31',
    hour: eve ? hour : 24 + hour,
    midnight: live ? Date.UTC(year, 0, 1, -7) - dateShift : null,
    openToTraffic,
  }
}

export function hanoiPhase(seconds, year) {
  const countdown = seconds >= -10 && seconds < 0 ? Math.ceil(-seconds) : null
  const set = seconds >= 0 && seconds < showEnd ? 1 : 0
  const leaving = seconds >= showEnd
  const label = leaving
    ? 'Leaving the lake'
    : set
      ? 'Lake fireworks'
      : countdown
        ? 'Hanoi countdown'
        : seconds < -4 * 3600
          ? 'Arriving at the lake'
          : 'Hanoi stage show'
  return {
    year,
    seconds: Math.floor(seconds),
    countdown,
    greeting: seconds >= 0 && seconds < 8,
    set,
    leaving,
    label,
  }
}
