// Pure scene settings. View applies them to lights and uniforms, never to tiles.
export const looks = {
  time: ['auto', 'day', 'dusk', 'night'],
  weather: [
    'auto',
    'clear',
    'partlyCloudy',
    'cloudy',
    'fog',
    'lightRain',
    'rain',
    'heavyRain',
    'storm',
    'snow',
  ],
  theme: ['classic', 'blossom', 'neon', 'retro'],
}
export const defaultLook = { time: 'auto', weather: 'auto', theme: 'classic' }

// Unknown values can come from an edited link or old storage.
export function pickLook(read, fallback = defaultLook) {
  const look = {}
  for (const key of Object.keys(looks)) {
    const value = read(key)
    look[key] = looks[key].includes(value) ? value : fallback[key]
  }
  return look
}

export function mix(a, b, t) {
  let out = 0
  for (const shift of [16, 8, 0]) {
    const from = (a >> shift) & 255
    out |= Math.round(from + (((b >> shift) & 255) - from) * t) << shift
  }
  return out
}

// Sun and fill offsets start at the region center.
const times = {
  day: {
    sun: { color: 0xfff1d6, power: 2.05, offset: [-405, 640, -280] },
    sky: { color: 0xdcecff, ground: 0xddd0bd, power: 1.45 },
    fill: { color: 0xbcd8ff, power: 0.52 },
    backdrop: 0xb5da91,
    haze: 0xd3e2ec,
    exposure: 1.04,
    windows: 0,
    glow: 0,
  },
  dusk: {
    sun: { color: 0xff9650, power: 2.1, offset: [-690, 300, 290] },
    sky: { color: 0xa99be0, ground: 0xc98f72, power: 0.95 },
    fill: { color: 0x7d86ee, power: 0.55 },
    backdrop: 0xc78f7c,
    haze: 0xd9a08f,
    exposure: 1,
    windows: 0.75,
    glow: 0.6,
  },
  night: {
    sun: { color: 0xa9c0ff, power: 0.95, offset: [420, 640, -260] },
    sky: { color: 0x6478c4, ground: 0x343a5c, power: 1.05 },
    fill: { color: 0x4d62c4, power: 0.25 },
    backdrop: 0x151d38,
    haze: 0x232c4d,
    exposure: 1,
    windows: 1.3,
    glow: 1,
  },
}

// Fog distances are in half screens of ground depth from the view center.
const clear = { sun: 1, sky: 1, shadow: 1, gray: 0, fog: null, wet: 0, snow: 0, fall: null }
const rain = {
  sun: 0.5,
  sky: 0.92,
  shadow: 0.6,
  gray: 0.45,
  fog: { near: -1.1, far: 4.6 },
  wet: 1,
  snow: 0,
  fall: { count: 1000, color: 0xcfe2f5, opacity: 0.5, size: [1.5, 20], speed: 820, sway: 0 },
}
const heavyRain = {
  ...rain,
  sun: 0.32,
  shadow: 0.25,
  fog: { near: -1.2, far: 3.4 },
  fall: { ...rain.fall, count: 1100, size: [1.8, 26], speed: 980 },
}
const weathers = {
  clear,
  partlyCloudy: { ...clear, sun: 0.8, sky: 1.05, shadow: 0.7, gray: 0.23 },
  cloudy: { ...clear, sun: 0.45, sky: 1.12, shadow: 0.25, gray: 0.65 },
  lightRain: {
    ...rain,
    sun: 0.65,
    wet: 0.5,
    fog: { near: -1, far: 6 },
    fall: { ...rain.fall, count: 340, size: [1.2, 12], speed: 580 },
  },
  rain,
  heavyRain,
  storm: { ...heavyRain, sun: 0.18, sky: 0.72, gray: 0.75, fog: { near: -1.3, far: 2.7 } },
  fog: {
    sun: 0.55,
    sky: 1,
    shadow: 0.45,
    gray: 0.3,
    fog: { near: -1.5, far: 1.5 },
    wet: 0.15,
    snow: 0,
    fall: null,
  },
  snow: {
    sun: 0.75,
    sky: 1,
    shadow: 0.7,
    gray: 0.35,
    fog: { near: -1, far: 3.6 },
    wet: 0,
    snow: 0.85,
    fall: { count: 1100, color: 0xffffff, opacity: 0.92, size: [3.4, 3.4], speed: 75, sway: 9 },
  },
}

const themes = {
  classic: { tint: 0xffffff, tinted: 0, shade: 0, light: 0xffffff, graded: 0, lamp: 0xffcf82 },
  blossom: {
    tint: 0xffc4da,
    tinted: 0.3,
    shade: 0x7c4a78,
    light: 0xfff0f4,
    graded: 0.42,
    lamp: 0xffc1a6,
  },
  neon: {
    tint: 0x7a4dff,
    tinted: 0.42,
    shade: 0x35207a,
    light: 0xb4e4ff,
    graded: 0.55,
    lamp: 0xff6fe0,
  },
  retro: {
    tint: 0xe0b878,
    tinted: 0.34,
    shade: 0x4a3524,
    light: 0xf6e6c2,
    graded: 0.7,
    lamp: 0xffc46b,
  },
}

// Unknown temperatures count as mild.
function clothingTier(degrees = 25) {
  return degrees >= 30 ? 'hot' : degrees >= 22 ? 'mild' : degrees >= 15 ? 'cool' : 'cold'
}

export function atmosphere({ time, weather, theme }, current) {
  if (time === 'auto') time = current?.time ?? 'day'
  if (weather === 'auto') weather = current?.weather ?? 'clear'
  const t = times[time],
    w = weathers[weather],
    style = themes[theme]
  const tone = (color) => mix(color, style.tint, style.tinted)
  const cloud = (color) => mix(tone(color), t.haze, w.gray)
  const haze = tone(t.haze)
  return {
    sun: { ...t.sun, color: cloud(t.sun.color), power: t.sun.power * w.sun, shadow: w.shadow },
    sky: { color: cloud(t.sky.color), ground: tone(t.sky.ground), power: t.sky.power * w.sky },
    fill: { color: tone(t.fill.color), power: t.fill.power },
    backdrop: w.fog ? haze : tone(t.backdrop),
    fog: w.fog && { ...w.fog, color: haze },
    exposure: t.exposure,
    windows: { color: style.lamp, power: t.windows },
    // Streetlights follow the clock at the pin, even with a fixed sky.
    streetlights: current?.hour >= 18 || current?.hour < 6,
    // Rain and fog hide daylight, so drivers use their lights.
    glow: Math.max(t.glow, w.fog ? 0.35 : 0),
    wet: w.wet,
    snow: w.snow,
    fall: w.fall,
    clothing: {
      tier: weather === 'snow' ? 'cold' : clothingTier(current?.temperature),
      rain: ['lightRain', 'rain', 'heavyRain', 'storm'].includes(weather),
      sunny: time === 'day' && ['clear', 'partlyCloudy'].includes(weather),
    },
    grade: { shade: style.shade, light: style.light, amount: style.graded },
  }
}
