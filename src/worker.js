import {
  chunkMargin,
  decode,
  hostedChunks,
  placeName,
  remoteChunks,
  revision,
  sliceChunks,
  splitMap,
} from './map.js'
import { unpackSample } from './sample.js'
import { addStopLayer, stopLayer } from './stop-layer.js'
import { streets, scenery } from './geometry.js'
import {
  CHUNK_DISK_LIMIT,
  ChunkCache,
  TILE_DISK_LIMIT,
  TileCache,
  chunkKey,
  tileKey,
} from './cache.js'
import {
  configuredEndpoint,
  decodeGzip,
  defaultMapUrl,
  endpointScope,
  fetchChunkBatches,
  fetchHostedChunk,
  fetchMapManifest,
  hostedChunkUrl,
  validateEndpoint,
} from './provider.js'
import { combineChunks, packCells } from './locations.js'

const cache = new TileCache()
const chunks = new ChunkCache()
const sources = new Map()
const MANIFEST_TTL_MS = 300000
let manifestCache = { service: '', expires: 0, data: null }

async function readChunk(pack, cell, signal) {
  const url = `/packs.local/${pack.id}/${cell}.json.gz?v=${encodeURIComponent(pack.date)}-${pack.version ?? 1}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw Error('Local map data could not be loaded. Please retry.')
  return decodeGzip(new Uint8Array(await res.arrayBuffer()))
}

async function fetchHostedStops(url, signal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw Error('Bus stops unavailable')
  return decodeGzip(new Uint8Array(await response.arrayBuffer()))
}

async function getManifest(service, signal) {
  if (manifestCache.service === service && manifestCache.data && Date.now() < manifestCache.expires)
    return manifestCache.data
  const data = await fetchMapManifest(service, { signal })
  manifestCache = { service, expires: Date.now() + MANIFEST_TTL_MS, data }
  return data
}

async function resolveSource(descriptor, signal) {
  if (configuredEndpoint) {
    const valid = validateEndpoint(configuredEndpoint)
    if (!valid.error)
      return {
        type: 'custom',
        urls: [valid.url],
        scope: endpointScope(valid.url),
      }
  }
  if (!descriptor) descriptor = { type: 'custom', url: defaultMapUrl }
  if (descriptor.type === 'hosted') {
    const data = await getManifest(descriptor.service, signal)
    const entry = data.countries?.[descriptor.country]
    if (!entry || typeof entry.revision !== 'string' || !entry.revision)
      throw Error('This country is not published yet. Retry later or choose a sample.')
    return {
      type: 'hosted',
      service: descriptor.service,
      country: descriptor.country,
      revision: entry.revision,
      format: entry.settings_digest,
      scope: `hosted/${descriptor.country}/${entry.revision}`,
    }
  }
  const valid = validateEndpoint(descriptor.url)
  if (valid.error) throw Error(valid.error)
  return { type: 'custom', urls: [valid.url], scope: endpointScope(valid.url) }
}

async function customSource(region, missing, signal, send, active) {
  const required = remoteChunks(missing)
  const items = await Promise.all(
    required.map(async (chunk) => {
      const key = chunkKey(region, chunk, active.scope)
      return { chunk, key, hit: await chunks.read(key) }
    }),
  )
  const fresh = items.filter((item) => item.hit && !item.hit.stale).map((item) => item.hit.data)
  const staleOrMissing = items.filter((item) => !item.hit || item.hit.stale)
  if (!staleOrMissing.length) return combineChunks(fresh)

  const canFallback = items.every((item) => item.hit)
  const fetchList = staleOrMissing.map((item) => item.chunk)
  try {
    const batches = fetchChunkBatches(region, fetchList, {
      urls: active.urls,
      signal,
      progress: (message) => send({ type: 'progress', message }),
    })
    const loaded = new Map()
    for await (const { chunks: batch, elements } of batches) {
      signal.throwIfAborted()
      const sliced = sliceChunks(decode(elements), region, batch)
      for (const [id, data] of sliced) loaded.set(id, data)
      await Promise.all(
        batch.map((chunk) =>
          chunks.write(chunkKey(region, chunk, active.scope), sliced.get(chunk.id)),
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

async function hostedSource(region, missing, signal, send, active) {
  const zone = String(region.zone || '')
  if (!/^-?\d+,-?\d+$/.test(zone)) throw Error('Map area is unavailable. Retry or choose a sample.')
  const required = hostedChunks(missing)
  const items = await Promise.all(
    required.map(async (chunk) => {
      const key = chunkKey(region, chunk, active.scope)
      return { chunk, key, hit: await chunks.read(key) }
    }),
  )
  const fresh = items.filter((item) => item.hit && !item.hit.stale).map((item) => item.hit.data)
  const staleOrMissing = items.filter((item) => !item.hit || item.hit.stale)
  if (!staleOrMissing.length) return combineChunks(fresh)

  const canFallback = items.every((item) => item.hit)
  send({ type: 'progress', message: 'Loading streets from OpenStreetMap · Pixel City…' })
  try {
    const loaded = new Map()
    let incomplete = false
    await Promise.all(
      staleOrMissing.map(async ({ chunk, key }) => {
        const url = hostedChunkUrl(active.service, active.country, active.revision, zone, chunk)
        const data = await fetchHostedChunk(url, { signal })
        if (!data) {
          incomplete = true
          loaded.set(chunk.id, { nodes: {}, ways: [], trees: [], turns: [] })
          return
        }
        loaded.set(chunk.id, data)
        await chunks.write(key, data)
      }),
    )
    if (chunks.persistent) await chunks.prune(CHUNK_DISK_LIMIT).catch(() => {})
    if (incomplete)
      send({ type: 'warning', message: 'Map coverage ends here. Showing available data.' })
    return combineChunks([...fresh, ...staleOrMissing.map((item) => loaded.get(item.chunk.id))])
  } catch (error) {
    if (signal.aborted || !canFallback) throw error
    send({ type: 'warning', message: 'Using saved map data. Refresh failed.' })
    return combineChunks(items.map((item) => item.hit.data))
  }
}

async function source(region, missing, signal, send, active) {
  if (region.pack) {
    // Unlike remote chunks, pack cells have no built-in margin. A canal or
    // road in an adjacent cell can extend into a tile rebuilt on its own.
    const loaded = await Promise.all(
      packCells(region.pack, missing, chunkMargin).map((id) => readChunk(region.pack, id, signal)),
    )
    return combineChunks(loaded)
  }
  if (region.sample) {
    const id = region.sample.id
    if (!sources.has(id)) {
      const suffix = import.meta.env.PROD ? 'v1.json.gz' : 'json'
      const res = await fetch(`/data/${id}.${suffix}?v=${revision}`, { signal })
      if (!res.ok) throw Error('Sample unavailable. Check your connection and try again.')
      const sample = import.meta.env.PROD
        ? unpackSample(await decodeGzip(new Uint8Array(await res.arrayBuffer())))
        : await res.json()
      sources.set(id, sample)
    }
    return sources.get(id)
  }
  if (active.type === 'hosted') return hostedSource(region, missing, signal, send, active)
  return customSource(region, missing, signal, send, active)
}

async function load({ region, id, source: descriptor }, signal) {
  const send = (payload) => {
    if (!signal.aborted) postMessage({ id, ...payload })
  }
  const active =
    region.sample || region.pack ? { scope: 'local' } : await resolveSource(descriptor, signal)
  const layer = stopLayer(region, active)
  const items = await Promise.all(
    region.tiles.map(async (tile) => {
      // Rebuild only affected tiles. Reuse cached roads from this release.
      const key = tileKey(region, tile, active.scope) + (layer ? ':stops-1' : '')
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
      const data = await source(region, missing, signal, send, active)
      if (signal.aborted) return
      let completeStops = true
      if (layer) {
        const url = `/data/bus-stops-${layer}.json.gz`
        try {
          if (!sources.has(url)) sources.set(url, await fetchHostedStops(url, signal))
          addStopLayer(data, region, sources.get(url))
        } catch (error) {
          if (signal.aborted) return
          completeStops = false
          send({
            type: 'warning',
            message: 'Bus stops unavailable. Showing streets without stops.',
          })
        }
      }
      detectedName = placeName(data, region)
      const buckets = splitMap(data, region, missing)
      if (!complete) showHits()
      for (const { tile } of misses) {
        const b = buckets.get(tile.id)
        b.street = streets(b.roads, b)
        send({ type: 'street', key: tile.id, street: b.street })
      }
      const writes = []
      for (const { tile, key } of misses) {
        const b = buckets.get(tile.id)
        const { roads, turns, stations, busStops } = b
        const result = { roads, turns, stations, busStops, detail: scenery(b) }
        send({ type: 'tile', key: tile.id, ...result })
        if (completeStops) writes.push(cache.write(key, { ...result, street: b.street }))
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
          ? 'Map data could not be reached. Retry or choose a sample.'
          : e.message
      if (!signal.aborted) postMessage({ id: data.id, type: 'error', message })
    })
}
