import { checkedPreference, preference } from './preferences.js'

const balanced = {
  quality: 'standard',
  fps: '60',
  traffic: 'medium',
  pedestrians: 'low',
  shadows: false,
  'detailed-vehicles': true,
  'weather-effects': true,
  'lighting-effects': true,
  'show-bubbles': true,
  pets: true,
}

export const presets = {
  balanced,
  performance: {
    quality: 'low',
    fps: '30',
    traffic: 'low',
    pedestrians: 'off',
    shadows: false,
    'detailed-vehicles': false,
    'weather-effects': false,
    'lighting-effects': false,
    'show-bubbles': false,
    pets: false,
  },
  quality: {
    ...balanced,
    quality: 'high',
    fps: '0',
    traffic: 'full',
    pedestrians: 'full',
    shadows: true,
  },
}

export const trafficScale = { low: 0.5, medium: 0.75, full: 1 }
export const pedestrianScale = { off: 0, low: 0.5, full: 1 }

const options = {
  quality: ['low', 'standard', 'high'],
  fps: ['15', '30', '60', '0'],
  traffic: Object.keys(trafficScale),
  pedestrians: Object.keys(pedestrianScale),
}

// Keep existing per-control choices, including those saved before presets.
export function loadPerformance(storage) {
  const settings = { ...balanced }
  for (const [key, fallback] of Object.entries(balanced)) {
    if (typeof fallback === 'boolean') settings[key] = checkedPreference(key, fallback, storage)
    else {
      const saved = preference(key, storage)
      if (options[key].includes(saved)) settings[key] = saved
    }
  }
  return settings
}

export function presetName(settings) {
  for (const [name, preset] of Object.entries(presets))
    if (Object.keys(preset).every((key) => preset[key] === settings[key])) return name
  return 'custom'
}

// Preserve fractional intervals across refreshes and skip missed slots after a stall.
export function frameLimiter() {
  let next = 0
  return (timestamp, fps) => {
    if (!fps) {
      next = 0
      return true
    }
    if (timestamp + 0.5 < next) return false
    const interval = 1000 / fps
    next = (next && timestamp - next < interval ? next : timestamp) + interval
    return true
  }
}
