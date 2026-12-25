import { area, metres, parsePin, samples, size } from './map.js'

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
  return (
    region.sample?.name || samples.find((s) => s.id === region.pack?.id)?.name || 'Custom location'
  )
}

export function packCells(pack, tiles) {
  const ids = new Set()
  for (const { i, j } of tiles) {
    const x = Math.floor((i * size) / pack.scale)
    const z = Math.floor((j * size) / pack.scale)
    ids.add(x + '_' + z)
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

export function supported(pin) {
  return (
    Math.abs(pin.lat) <= 85 &&
    Math.abs(pin.lon) <= 180 - 750 / (metres * Math.cos((pin.lat * Math.PI) / 180))
  )
}
