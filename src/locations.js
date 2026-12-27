import { area, metres, parsePin, size } from './map.js'

const packs = typeof __PIXEL_PACKS__ === 'undefined' ? [] : __PIXEL_PACKS__

// Extract coordinates locally. Never follow an arbitrary pasted URL.
export function parseLocation(text) {
  const value = text.trim().replaceAll('−', '-')
  if (!/^https?:\/\//i.test(value)) return parsePin(value.replace(/^\((.*)\)$/, '$1'))
  let url
  try {
    url = new URL(value)
  } catch {
    return
  }
  const q = url.searchParams
  for (const [lat, lon] of [
    ['mlat', 'mlon'],
    ['lat', 'lon'],
  ]) {
    if (q.has(lat) && q.has(lon)) return parsePin(q.get(lat) + ',' + q.get(lon))
  }
  for (const key of ['query', 'q', 'll', 'center']) {
    if (q.has(key)) {
      const pin = parsePin(q.get(key))
      if (pin) return pin
    }
  }
  const coords =
    url.pathname.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/) ||
    url.pathname.match(/@(-?[\d.]+),(-?[\d.]+)/) ||
    url.hash.match(/#map=[\d.]+\/(-?[\d.]+)\/(-?[\d.]+)/)
  if (coords) return parsePin(coords[1] + ',' + coords[2])
}

export function locate(pin, available = packs) {
  const region = area(pin)
  if (region.sample) return region
  for (const pack of available) {
    const dx = metres * Math.cos((pack.lat * Math.PI) / 180)
    const x = (pin.lon - pack.lon) * dx,
      z = (pack.lat - pin.lat) * metres
    if (Math.max(Math.abs(x), Math.abs(z)) + size * 2.5 > pack.radius * pack.scale) continue
    return { ...area(pin, pack), pack }
  }
  return region
}

export function displayLocation(region) {
  return region.sample?.name || region.pack?.name || 'Custom location'
}

export function packCells(pack, tiles, margin = 0) {
  const ids = new Set()
  const first = (i) => Math.max(-pack.radius, Math.floor((i * size - margin) / pack.scale))
  const last = (i) => Math.min(pack.radius, Math.ceil(((i + 1) * size + margin) / pack.scale))
  for (const { i, j } of tiles) {
    for (let x = first(i); x < last(i); x++)
      for (let z = first(j); z < last(j); z++) ids.add(x + '_' + z)
  }
  return [...ids]
}

export function combineChunks(chunks) {
  const nodes = {},
    ways = new Map(),
    turns = new Map()
  for (const chunk of chunks) {
    Object.assign(nodes, chunk.nodes)
    for (const way of chunk.ways) ways.set(way[0], way)
    for (const turn of chunk.turns) turns.set(JSON.stringify(turn), turn)
  }
  return { nodes, ways: [...ways.values()], turns: [...turns.values()] }
}

export const RECENT_KEY = 'pixel-city-searches'
const lastPinKey = 'pixel-city-last-pin'
const MAX_RECENT = 12

// Recent searches group pins within 40 m and omit the sample. Keep the
// exact last successful location separately from names and view settings.
export function saveLastPin({ lat, lon }, storage) {
  try {
    const target = storage ?? globalThis.localStorage
    const playback = playbackAt({ lat, lon }, target)
    target.setItem(lastPinKey, JSON.stringify({ lat, lon, playback }))
  } catch {}
}

// Keep manual clock and playback choices with the last successful pin.
// Changing pins or clearing history also discards the previous playback state.
export function playbackAt(pin, storage) {
  try {
    const saved = JSON.parse((storage ?? globalThis.localStorage).getItem(lastPinKey))
    if (pin && saved?.lat === pin.lat && saved.lon === pin.lon) return saved.playback
  } catch {}
}

export function savePlayback(pin, changes, storage) {
  try {
    const target = storage ?? globalThis.localStorage
    const saved = JSON.parse(target.getItem(lastPinKey))
    if (!pin || saved?.lat !== pin.lat || saved.lon !== pin.lon) return
    saved.playback = { ...saved.playback, ...changes }
    target.setItem(lastPinKey, JSON.stringify(saved))
  } catch {}
}

export function loadLastPin(storage) {
  try {
    const source = storage ?? globalThis.localStorage
    const raw = source.getItem(lastPinKey)
    const pin = raw == null ? loadSearches(source)[0] : JSON.parse(raw)
    if (Number.isFinite(pin?.lat) && Number.isFinite(pin?.lon) && supported(pin))
      return { lat: pin.lat, lon: pin.lon }
  } catch {}
}

// Extract a human-readable place label from a pasted map URL when present.
export function parseLocationName(text) {
  const value = text.trim()
  if (!/^https?:\/\//i.test(value)) return ''
  let url
  try {
    url = new URL(value)
  } catch {
    return ''
  }
  const match = url.pathname.match(/\/maps\/place\/([^/@]+)/i)
  if (!match) return ''
  try {
    const decoded = decodeURIComponent(match[1].replaceAll('+', ' ')).trim()
    return decoded && !parsePin(decoded) ? decoded.slice(0, 60) : ''
  } catch {
    return ''
  }
}

export function formatPlaceName(primary, fallback) {
  const a = (primary || '').trim()
  const b = (fallback || '').trim()
  if (a && b && !a.toLowerCase().includes(b.toLowerCase())) return `${a}, ${b}`
  return a || b || 'Custom location'
}

function sameSpot(a, b) {
  const dx = metres * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180)
  return Math.hypot((a.lon - b.lon) * dx, (a.lat - b.lat) * metres) < 40
}

export function loadSearches(storage) {
  try {
    const raw = (storage ?? globalThis.localStorage).getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.name === 'string' &&
          Number.isFinite(item.lat) &&
          Number.isFinite(item.lon),
      )
      .slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

function writeSearches(list, storage) {
  try {
    const target = storage ?? globalThis.localStorage
    target.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {}
  return list
}

export function findSearch(list, pin) {
  if (!pin) return null
  return list.find((item) => sameSpot(item, pin)) || null
}

export function saveSearch(list, entry, storage) {
  const existing = findSearch(list, entry)
  const cleanName = (entry.name || '').trim().slice(0, 60)
  const custom = Boolean(entry.custom || (existing?.custom && !entry.forceName))
  const name =
    entry.custom && cleanName
      ? cleanName
      : existing?.custom && !entry.forceName
        ? existing.name
        : cleanName || existing?.name || `${entry.lat.toFixed(5)}, ${entry.lon.toFixed(5)}`
  const item = {
    id: existing?.id || `${entry.lat.toFixed(5)},${entry.lon.toFixed(5)}`,
    lat: entry.lat,
    lon: entry.lon,
    name,
    custom,
    updatedAt: Date.now(),
  }
  const next = [item, ...list.filter((x) => x !== existing)].slice(0, MAX_RECENT)
  return writeSearches(next, storage)
}

export function renameSearch(list, id, name, storage) {
  const clean = name.trim().slice(0, 60)
  if (!clean) return list
  const next = list.map((item) => (item.id === id ? { ...item, name: clean, custom: true } : item))
  return writeSearches(next, storage)
}

export function removeSearch(list, id, storage) {
  if (findSearch(list, loadLastPin(storage))?.id === id) {
    try {
      const target = storage ?? globalThis.localStorage
      target.setItem(lastPinKey, 'null')
    } catch {}
  }
  return writeSearches(
    list.filter((item) => item.id !== id),
    storage,
  )
}

export function clearSearches(storage) {
  try {
    const target = storage ?? globalThis.localStorage
    target.removeItem(lastPinKey)
  } catch {}
  return writeSearches([], storage)
}

export function supported(pin) {
  return (
    Math.abs(pin.lat) <= 85 &&
    Math.abs(pin.lon) <= 180 - 750 / (metres * Math.cos((pin.lat * Math.PI) / 180))
  )
}
