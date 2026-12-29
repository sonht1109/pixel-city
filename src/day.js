import { lunarToSolar } from '@tuquet/lunar'

// The simulated day at the pin: local time, daylight and what people do at each hour.
const hourMs = 3_600_000
const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Countries of the hosted maps have one zone. The coordinate lookup can be wrong near a border.
const countryZones = { VN: 'Asia/Ho_Chi_Minh', TH: 'Asia/Bangkok' }

// Without the lookup table, use the hour that matches the longitude.
export function solarZone(lon) {
  const offset = Math.round(lon / 15)
  return offset ? `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}` : 'Etc/GMT'
}

export async function timeZone({ lat, lon }, codes = []) {
  const known = codes.find((code) => countryZones[code])
  if (known) return countryZones[known]
  try {
    const { default: lookup } = await import('@photostructure/tz-lookup')
    const zone = lookup(lat, lon)
    // An old browser can lack a new zone name, and then this throws.
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return zone
  } catch {
    return solarZone(lon)
  }
}

function weekendDays(codes) {
  try {
    const region = codes.find((code) => /^[A-Z]{2}$/.test(code))
    const locale = new Intl.Locale('und', { region })
    return (locale.getWeekInfo?.() ?? locale.weekInfo).weekend
  } catch {
    return [6, 7]
  }
}

// The pin supplies the civil date. Tết itself follows Vietnam's UTC+7 calendar.
// Compare calendar days in UTC so daylight saving cannot shorten a holiday.
export function holiday(year, month, day) {
  if (month === 12 && day >= 15) return day <= 26 ? 'christmas' : 'new-year'
  if (month === 1 && day <= 3) return 'new-year'
  if (month <= 2) {
    const tet = lunarToSolar({ year, month: 1, day: 1 })
    const offset = (Date.UTC(year, month - 1, day) - Date.UTC(year, tet.month - 1, tet.day)) / 864e5
    if (offset >= -1 && offset <= 6) return 'tet'
  }
  return 'classic'
}

/** Local time at the pin. The hour has a fraction, so 8.25 is 08:15. */
function civilTime(zone, now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(now)
  const read = (type) => parts.find((part) => part.type === type).value
  const date = Date.UTC(+read('year'), +read('month') - 1, +read('day'))
  return {
    date,
    hour: Number(read('hour')) + Number(read('minute')) / 60,
  }
}

function calendar(date, codes) {
  const d = new Date(date)
  const index = (d.getUTCDay() + 6) % 7
  return {
    weekday: names[index],
    holiday: holiday(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()),
    weekend: weekendDays(codes).includes(index + 1),
  }
}

export function localTime(zone, now, codes = []) {
  const { date, hour } = civilTime(zone, now)
  return { ...calendar(date, codes), hour }
}

export function clockText(hour) {
  const total = Math.floor(hour * 60 + 1e-6)
  const pad = (n) => String(n).padStart(2, '0')
  return pad(Math.floor(total / 60)) + ':' + pad(total % 60)
}

/** Height of the sun in degrees, within about half a degree. */
export function sunHeight({ lat, lon }, now) {
  const rad = Math.PI / 180
  const days = now / (24 * hourMs) - 10957.5
  const anomaly = (357.528 + 0.9856003 * days) * rad
  const ecliptic =
    (280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * rad
  const tilt = 23.439 * rad
  const declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic))
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic))
  const sidereal = (280.46062 + 360.98564737 * days + lon) * rad
  const height =
    Math.sin(lat * rad) * Math.sin(declination) +
    Math.cos(lat * rad) * Math.cos(declination) * Math.cos(sidereal - ascension)
  return Math.asin(height) / rad
}

function lightLabel(height) {
  return height > 4 ? 'day' : height > -6 ? 'dusk' : 'night'
}

export function daylight(pin, now) {
  return lightLabel(sunHeight(pin, now))
}

// Each list has [hour, level] points. Levels between two points change evenly.
// Traffic is the demand in percent. Crowd is a share of the largest crowd.
const levels = {
  workday: {
    traffic: [
      [0, 9],
      [4, 6],
      [6, 32],
      [7, 65],
      [8, 94],
      [10, 88],
      [11, 38],
      [15, 38],
      [16, 92],
      [18, 96],
      [19.5, 45],
      [21, 26],
      [22, 16],
      [24, 9],
    ],
    crowd: [
      [0, 0.06],
      [5, 0.08],
      [7, 0.55],
      [8, 1],
      [10, 0.9],
      [11, 0.55],
      [12, 0.8],
      [13.5, 0.5],
      [15, 0.5],
      [16, 1],
      [18, 0.95],
      [20, 0.55],
      [22, 0.2],
      [24, 0.06],
    ],
  },
  weekend: {
    traffic: [
      [0, 12],
      [4, 6],
      [8, 20],
      [10, 34],
      [18, 44],
      [20, 36],
      [22, 20],
      [24, 12],
    ],
    crowd: [
      [0, 0.1],
      [5, 0.08],
      [8, 0.4],
      [10, 0.85],
      [18, 1],
      [20, 0.8],
      [22, 0.3],
      [24, 0.1],
    ],
  },
}

// A trip without a role uses normal clothes. A stroll has no places: people walk around.
export const trips = {
  commute: { role: 'worker', from: 'home', to: 'work' },
  leave: { role: 'worker', from: 'work', to: 'home' },
  treat: { role: 'worker', from: 'work', to: 'shop' },
  lunch: { role: 'worker', from: 'work', to: 'food' },
  lunchBack: { role: 'worker', from: 'food', to: 'work' },
  school: { role: 'student', from: 'home', to: 'school' },
  schoolOut: { role: 'student', from: 'school', to: 'home' },
  snack: { role: 'student', from: 'school', to: 'shop' },
  shop: { from: 'home', to: 'shop' },
  back: { role: 'shopper', from: 'shop', to: 'home' },
  stroll: {},
}

// Weights of the trips that start in each part of the day.
const night = { name: 'Quiet night', trips: { back: 2, stroll: 1 } }
const office = { name: 'Working hours', trips: { shop: 2, back: 2, stroll: 2, commute: 0.5 } }
const phases = {
  workday: [
    { until: 6, ...night },
    { until: 8, name: 'Early morning', trips: { commute: 3, school: 1, stroll: 2 } },
    {
      until: 10,
      name: 'Morning commute',
      trips: { commute: 6, school: 1.2, shop: 0.4, stroll: 0.4 },
    },
    { until: 12, ...office },
    { until: 13.5, name: 'Lunch break', trips: { lunch: 4, lunchBack: 3, shop: 1, stroll: 1 } },
    { until: 16, ...office },
    {
      until: 18,
      name: 'Heading home',
      trips: { leave: 4, treat: 2, schoolOut: 0.9, snack: 0.5, back: 0.5 },
    },
    { until: 22, name: 'Evening out', trips: { shop: 3, back: 3, stroll: 2, leave: 0.6 } },
    { until: 24, ...night },
  ],
  weekend: [
    { until: 6, ...night },
    { until: 9, name: 'Slow morning', trips: { stroll: 3, shop: 2, back: 1 } },
    {
      until: 18,
      name: 'Weekend',
      trips: { shop: 5, back: 4, stroll: 2, commute: 0.3, school: 0.2 },
    },
    { until: 22, name: 'Weekend evening', trips: { shop: 4, back: 4, stroll: 2 } },
    { until: 24, ...night },
  ],
}

function level(points, hour) {
  const i = Math.max(
    1,
    points.findIndex(([at]) => at >= hour),
  )
  const [a, from] = points[i - 1],
    [b, to] = points[i]
  return from + ((to - from) * (hour - a)) / (b - a)
}

export function activity(hour, weekend) {
  const kind = weekend ? 'weekend' : 'workday'
  return {
    ...phases[kind].find(({ until }) => hour < until),
    hour,
    traffic: level(levels[kind].traffic, hour),
    crowd: level(levels[kind].crowd, hour),
  }
}

// "auto" follows the clock at the pin.
export const liveDay = { hour: 'auto', type: 'auto' }

// Unknown values can come from an edited link.
export function pickDay(read) {
  const hour = Number(read('hour') || NaN)
  const type = read('day')
  const date = read('date')
  return {
    hour: hour >= 0 && hour < 24 ? hour : 'auto',
    ...(/^\d{4}-\d{2}-\d{2}$/.test(date) ? { date } : {}),
    type: ['workday', 'weekend'].includes(type) ? type : 'auto',
  }
}

/** Resolve the picked day at one moment, with the light of its hour. */
export function resolveDay({ hour, type, date }, { zone, pin, codes, newYearEvent = false }, now) {
  const local = civilTime(zone, now)
  const year = new Date(local.date).getUTCFullYear()
  // Reject impossible dates (including rolled-over February 29) and stale links.
  const picked =
    typeof date === 'string' &&
    Number.isFinite(Date.parse(date)) &&
    (date.startsWith(year + '-') ||
      (newYearEvent && (date === year - 1 + '-12-31' || date === year + 1 + '-01-01'))) &&
    new Date(date).toISOString().slice(0, 10) === date
  const selected = picked ? Date.parse(date) : local.date
  const civil = calendar(selected, codes)
  const at = hour === 'auto' ? local.hour : hour
  const weekend = type === 'auto' ? civil.weekend : type === 'weekend'
  let instant = +now + (selected - local.date) + (at - local.hour) * hourMs
  if (selected !== local.date) {
    // The UTC offset may differ on the chosen day due to daylight saving.
    const actual = civilTime(zone, instant)
    instant += selected - actual.date + (at - actual.hour) * hourMs
  }
  const height = sunHeight(pin, instant)
  return {
    ...activity(at, weekend),
    date: new Date(selected).toISOString().slice(0, 10),
    picked,
    dateShift: selected - local.date,
    holiday: civil.holiday,
    weekend,
    clock:
      (type === 'auto' && (picked || hour === 'auto') ? civil.weekday + ' ' : '') + clockText(at),
    light: lightLabel(height),
    sunHeight: height,
  }
}
