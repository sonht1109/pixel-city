import { decode, placeName, remoteChunks, revision, sliceChunks, splitMap } from './map.js'
import { streets, scenery } from './geometry.js'
import {
  CHUNK_DISK_LIMIT,
  ChunkCache,
  TILE_DISK_LIMIT,
  TileCache,
  chunkKey,
  tileKey,
} from './cache.js'
import { cacheScope, endpoints, fetchChunkBatches } from './provider.js'
import { combineChunks, packCells } from './locations.js'

const cache = new TileCache()
const chunks = new ChunkCache()
const sources = new Map()
let mirror = 0

async function readChunk(pack, cell, signal) {
  const url = `/packs.local/${pack.id}/${cell}.json.gz?v=${encodeURIComponent(pack.date)}-${pack.version ?? 1}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw Error('Local map data could not be loaded. Please retry.')
  const bytes = new Uint8Array(await res.arrayBuffer())
  // Some static hosts decode the gzip content encoding automatically.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

async function remoteSource(region, missing, signal, send) {
  const required = remoteChunks(missing)
  const items = await Promise.all(
    required.map(async (chunk) => {
      const key = chunkKey(region, chunk, cacheScope)
      return { chunk, key, hit: await chunks.read(key) }
    }),
  )
  const fresh = items.filter((item) => item.hit && !item.hit.stale).map((item) => item.hit.data)
  const staleOrMissing = items.filter((item) => !item.hit || item.hit.stale)
  if (!staleOrMissing.length) return combineChunks(fresh)

  const canFallback = items.every((item) => item.hit)
  if (!endpoints.length) {
    if (canFallback) {
      send({ type: 'warning', message: 'Using saved map data. Refresh failed.' })
      return combineChunks(items.map((item) => item.hit.data))
    }
    throw Error(
      'This location is outside local coverage. Choose Hoàn Kiếm Lake or configure a map provider.',
    )
  }

  const fetchList = staleOrMissing.map((item) => item.chunk)
  const urls = [...endpoints.slice(mirror), ...endpoints.slice(0, mirror)]
  try {
    const batches = fetchChunkBatches(region, fetchList, {
      urls,
      signal,
      progress: (message) => send({ type: 'progress', message }),
    })
    const loaded = new Map()
    for await (const { chunks: batch, elements, url } of batches) {
      signal.throwIfAborted()
      mirror = endpoints.indexOf(url)
      const sliced = sliceChunks(decode(elements), region, batch)
      for (const [id, data] of sliced) loaded.set(id, data)
      await Promise.all(
        batch.map((chunk) =>
          chunks.write(chunkKey(region, chunk, cacheScope), sliced.get(chunk.id)),
        ),
      )
    }
    if (chunks.persistent) await chunks.prune(CHUNK_DISK_LIMIT).catch(() => {})
    return combineChunks([...fresh, ...fetchList.map((chunk) => loaded.get(chunk.id))])
  } catch (error) {
    if (signal.aborted || !canFallback) throw error
    send({ type: 'warning', message: 'Using saved map data. Refresh failed.' })
    return combineChunks(items.map((item) => item.hit.data))
  }
}

async function source(region, missing, signal, send) {
  if (region.pack) {
    const loaded = await Promise.all(
      packCells(region.pack, missing).map((id) => readChunk(region.pack, id, signal)),
    )
    return combineChunks(loaded)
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
  return remoteSource(region, missing, signal, send)
}

async function load({ region, id }, signal) {
  const send = (payload) => {
    if (!signal.aborted) postMessage({ id, ...payload })
  }
  const items = await Promise.all(
    region.tiles.map(async (tile) => {
      const key = tileKey(region, tile, cacheScope)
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
  let detectedName = ''
  if (misses.length) {
    const missing = misses.map((i) => i.tile)
    try {
      if (signal.aborted) return
      const data = await source(region, missing, signal, send)
      if (signal.aborted) return
      detectedName = placeName(data, region)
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
      if (cache.persistent) await cache.prune(TILE_DISK_LIMIT).catch(() => {})
    } catch (error) {
      if (items.some((i) => !i.hit)) throw error
      send({ type: 'warning', message: 'Using saved map data. Refresh failed.' })
    }
  }
  send({ type: 'ready', built, persistent: cache.persistent, placeName: detectedName })
}
let active
let work = Promise.resolve()
self.onmessage = ({ data }) => {
  if (data.type === 'clear') {
    work = work
      .then(() => Promise.all([cache.clear(), chunks.clear()]))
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
