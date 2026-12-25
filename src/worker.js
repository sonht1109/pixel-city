import { decode, overpassQuery, splitMap, revision } from './map.js'
import { streets, scenery } from './geometry.js'
import { TileCache, tileKey } from './cache.js'

const cache = new TileCache()
const sources = new Map()
const endpoint =
  import.meta.env.VITE_MAP_ENDPOINT ||
  (import.meta.env.DEV ? 'https://overpass-api.de/api/interpreter' : '')

async function source(region, missing, signal) {
  if (region.sample) {
    const id = region.sample.id
    if (!sources.has(id)) {
      const res = await fetch(`/data/${id}.json?v=${revision}`, { signal })
      if (!res.ok) throw Error('Sample unavailable. Check your connection and try again.')
      sources.set(id, await res.json())
    }
    return sources.get(id)
  }
  if (!endpoint)
    throw Error(
      'This build covers Hanoi and Bangkok. Choose a sample or configure a map provider for other places.',
    )
  if (Math.abs(region.lat) > 85 || Math.abs(region.lon) > 179.98)
    throw Error('This pin is outside the supported map bounds.')
  const url = new URL(endpoint, self.location.href)
  url.searchParams.set('data', overpassQuery(region, missing))
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(32000)]),
  })
  if (!response.ok) throw Error('The map provider is unavailable. Please retry or choose a sample.')
  const json = await response.json()
  if (json.remark || !Array.isArray(json.elements))
    throw Error('The map provider returned incomplete data. Please retry.')
  return decode(json.elements)
}

async function load({ region, id }, signal) {
  const send = (payload) => {
    if (!signal.aborted) postMessage({ id, ...payload })
  }
  const items = await Promise.all(
    region.tiles.map(async (tile) => {
      const key = tileKey(region, tile, endpoint)
      return { tile, key, hit: await cache.read(key, region.sample) }
    }),
  )
  const misses = items.filter((i) => !i.hit || i.hit.stale)
  for (const { tile, hit } of items) if (hit) send({ type: 'tile', key: tile.id, ...hit.tile })
  let built = 0
  if (misses.length) {
    const missing = misses.map((i) => i.tile)
    try {
      const data = await source(region, missing, signal)
      if (signal.aborted) return
      const buckets = splitMap(data, region, missing)
      for (const { tile } of misses) {
        const b = buckets.get(tile.id)
        b.street = streets(b.roads)
        send({ type: 'street', key: tile.id, street: b.street })
      }
      const writes = []
      for (const { tile, key } of misses) {
        const b = buckets.get(tile.id)
        const result = { roads: b.roads, turns: b.turns, detail: scenery(b) }
        send({ type: 'tile', key: tile.id, ...result })
        writes.push(cache.write(key, { ...result, street: b.street }))
        built++
      }
      await Promise.all(writes)
      if (cache.persistent) await cache.prune(80).catch(() => {})
    } catch (error) {
      if (items.some((i) => !i.hit)) throw error
      send({ type: 'warning', message: 'Using saved map data. Refresh failed.' })
    }
  }
  send({ type: 'ready', built, persistent: cache.persistent })
}
let active
let work = Promise.resolve()
self.onmessage = ({ data }) => {
  if (data.type === 'clear') {
    work = work
      .then(() => cache.clear())
      .then(() => {
        sources.clear()
        postMessage({ type: 'cleared' })
      })
      .catch(() =>
        postMessage({ type: 'warning', message: 'Browser storage could not be cleared.' }),
      )
    return
  }
  active?.abort()
  active = new AbortController()
  const { signal } = active
  work = work
    .then(() => load(data, signal))
    .catch((e) => {
      const message =
        e.name === 'TimeoutError' || e instanceof TypeError
          ? 'Map data could not be reached. Retry or choose a sample location.'
          : e.message
      if (!signal.aborted) postMessage({ id: data.id, type: 'error', message })
    })
}
