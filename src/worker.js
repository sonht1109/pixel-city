import { decode, overpassQuery, splitMap, revision } from './map.js'
import { streets, scenery } from './geometry.js'
import { TileCache, tileKey } from './cache.js'
import { endpoint } from './provider.js'
import { combineChunks, packCells } from './locations.js'

const cache = new TileCache()
const sources = new Map()

async function readChunk(pack, cell, signal) {
  const url = `/packs.local/${pack.id}/${cell}.json.gz?v=${encodeURIComponent(pack.date)}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw Error('Local map data could not be loaded. Please retry.')
  const bytes = new Uint8Array(await res.arrayBuffer())
  // Some static hosts decode the gzip content encoding automatically.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

async function source(region, missing, signal) {
  if (region.pack) {
    const chunks = await Promise.all(
      packCells(region.pack, missing).map((id) => readChunk(region.pack, id, signal)),
    )
    return combineChunks(chunks)
  }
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
  const url = new URL(endpoint, self.location.href)
  url.searchParams.set('data', overpassQuery(region, missing))
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(32000)]),
  })
  if ([429, 502, 503, 504].includes(response.status))
    throw Error('The map service is busy. Wait a moment and retry, or pick a sample.')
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
      return { tile, key, hit: await cache.read(key, region.sample || region.pack) }
    }),
  )
  const misses = items.filter((i) => !i.hit || i.hit.stale)
  function showHits() {
    for (const { tile, hit } of items) if (hit) send({ type: 'tile', key: tile.id, ...hit.tile })
  }
  const complete = items.every((i) => i.hit)
  if (complete) showHits()
  let built = 0
  if (misses.length) {
    const missing = misses.map((i) => i.tile)
    try {
      if (signal.aborted) return
      const data = await source(region, missing, signal)
      if (signal.aborted) return
      const buckets = splitMap(data, region, missing)
      if (!complete) showHits()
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
  if (data.type === 'cancel') return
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
