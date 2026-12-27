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
  theme: ['auto', 'classic', 'christmas', 'new-year', 'tet'],
}
export const defaultLook = { time: 'auto', weather: 'auto', theme: 'auto' }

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
  christmas: {
    tint: 0xbfe3ff,
    tinted: 0.22,
    shade: 0x153e46,
    light: 0xebf8ff,
    graded: 0.13,
    lamp: 0xffbf64,
    snow: 0.21,
    fall: { count: 92, color: 0xffffff, opacity: 0.82, size: [3.1, 3.1], speed: 46, sway: 14 },
  },
  'new-year': {
    tint: 0xbfaaff,
    tinted: 0.26,
    shade: 0x291c61,
    light: 0xffefc5,
    graded: 0.19,
    lamp: 0xffd268,
  },
  tet: {
    tint: 0xffc294,
    tinted: 0.23,
    shade: 0x682435,
    light: 0xffefd1,
    graded: 0.14,
    lamp: 0xff8640,
    petals: 1,
    fall: {
      count: 76,
      color: 0xff91b5,
      accent: 0xffd15a,
      opacity: 0.9,
      size: [4.8, 3.1],
      speed: 37,
      sway: 21,
      flutter: true,
    },
  },
}

// Unknown temperatures count as mild.
function clothingTier(degrees = 25) {
  return degrees >= 30 ? 'hot' : degrees >= 22 ? 'mild' : degrees >= 15 ? 'cool' : 'cold'
}

// Sweep around the city. A straight line from night to dusk passes overhead
// and briefly lights the ground more strongly than at sunrise.
function sunOffset(from, to, lerp) {
  if (from.every((value, i) => value === to[i])) return to
  const [x, y, z] = from
  const [u, v, w] = to
  const radius = lerp(Math.hypot(x, z), Math.hypot(u, w))
  // Measuring from +Z keeps night, dusk and day in order on the same arc.
  const angle = lerp(Math.atan2(x, z), Math.atan2(u, w))
  return [radius * Math.sin(angle), lerp(y, v), radius * Math.cos(angle)]
}

// Blend the rendered light, keeping discrete choices like clothing and precipitation
// on the new setting. Push fog past the visible ground when fading to a clear sky.
export function blendAtmosphere(from, to, amount) {
  const lerp = (a, b) => a + (b - a) * amount
  const color = (a, b) => mix(a, b, amount)
  const light = (a, b) => ({ color: color(a.color, b.color), power: lerp(a.power, b.power) })
  const fog = from.fog || to.fog
  return {
    ...to,
    sun: {
      ...light(from.sun, to.sun),
      offset: sunOffset(from.sun.offset, to.sun.offset, lerp),
      shadow: lerp(from.sun.shadow, to.sun.shadow),
    },
    sky: { ...light(from.sky, to.sky), ground: color(from.sky.ground, to.sky.ground) },
    fill: light(from.fill, to.fill),
    backdrop: color(from.backdrop, to.backdrop),
    fog: fog && {
      near: lerp(from.fog?.near ?? 2, to.fog?.near ?? 2),
      far: lerp(from.fog?.far ?? 6, to.fog?.far ?? 6),
      color: color(from.fog?.color ?? fog.color, to.fog?.color ?? fog.color),
    },
    exposure: lerp(from.exposure, to.exposure),
    windows: light(from.windows, to.windows),
    glow: lerp(from.glow, to.glow),
    wet: lerp(from.wet, to.wet),
    snow: lerp(from.snow, to.snow),
    petals: lerp(from.petals, to.petals),
  }
}

export function atmosphere({ time, weather, theme }, current) {
  if (theme === 'auto') theme = current?.holiday ?? 'classic'
  const height = time === 'auto' ? current?.sunHeight : undefined
  if (time === 'auto') time = current?.time ?? 'day'
  if (weather === 'auto') weather = current?.weather ?? 'clear'
  const scene = (t) => applyWeather(t, time, weather, theme, current)
  if (height == null) return scene(times[time])

  // Twilight spans both sides of the horizon. Once the warm tint and lamps
  // fade out, direct and ambient daylight still strengthen as the sun climbs.
  if (height <= -16) return scene(times.night)
  if (height < 0) return blendAtmosphere(scene(times.night), scene(times.dusk), (height + 16) / 16)
  const day = scene(times.day)
  const strength = Math.sin((Math.max(0, height - 20) / 70) * (Math.PI / 2))
  day.sun.power *= 0.75 + 0.25 * strength
  day.sky.power *= 0.85 + 0.15 * strength
  return height < 20 ? blendAtmosphere(scene(times.dusk), day, height / 20) : day
}

function applyWeather(t, time, weather, theme, current) {
  const style = themes[theme]
  const w = weathers[weather]
  const tone = (color) => mix(color, style.tint, style.tinted)
  const cloud = (color) => mix(tone(color), t.haze, w.gray)
  // Dense storm fog would otherwise brighten the scene as the sky darkens.
  const haze = mix(tone(t.haze), 0, Math.max(0, 1 - w.sky))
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
    theme,
    fireworks: time === 'night' && (theme === 'new-year' || theme === 'tet') ? theme : null,
    snow: w.snow || style.snow || 0,
    petals: style.petals ?? 0,
    fall: w.fall,
    holidayFall: w.snow && theme === 'christmas' ? null : (style.fall ?? null),
    clothing: {
      tier: weather === 'snow' ? 'cold' : clothingTier(current?.temperature),
      rain: ['lightRain', 'rain', 'heavyRain', 'storm'].includes(weather),
      sunny: time === 'day' && ['clear', 'partlyCloudy'].includes(weather),
    },
    grade: { shade: style.shade, light: style.light, amount: style.graded },
  }
}
