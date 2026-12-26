import { createStore, get, keys, set, delMany, clear } from 'idb-keyval'
import { generator, revision } from './map.js'

export const REMOTE_TTL_MS = 86400000 * 30
export const TILE_MEMORY_LIMIT = 96
export const TILE_DISK_LIMIT = 400
export const CHUNK_MEMORY_LIMIT = 64
export const CHUNK_DISK_LIMIT = 200
export const chunkVersion = 5

export function tileKey(region, tile, source, version = generator) {
  const scope = region.pack
    ? ['pack', region.pack.id, region.pack.date, region.pack.version ?? 1].join('/')
    : (region.sample?.id ??
      ['grid', source || 'osm', region.zone ?? `${region.lat},${region.lon}`].join('/'))
  return [version, scope, tile.id].join(':')
}

export function chunkKey(region, chunk, source, version = chunkVersion) {
  const scope = ['chunk', source || 'osm', region.zone ?? `${region.lat},${region.lon}`].join('/')
  return [version, scope, chunk.id].join(':')
}

export function eviction(entries, limit) {
  return entries
    .sort((a, b) => b[1] - a[1])
    .slice(limit)
    .map(([id]) => id)
}

class RecordCache {
  memory = new Map()
  used = new Map()
  persistent = typeof indexedDB !== 'undefined'
  constructor(dbName, storeName, timeDbName, memoryLimit, diskLimit, ttlMs = REMOTE_TTL_MS) {
    this.memoryLimit = memoryLimit
    this.diskLimit = diskLimit
    this.ttlMs = ttlMs
    if (this.persistent) {
      this.values = createStore(dbName, storeName)
      this.times = createStore(timeDbName, 'times')
    }
  }
  async readEntry(key) {
    let entry = this.memory.get(key)
    if (!entry && this.persistent) {
      try {
        entry = await get(key, this.values)
      } catch {
        this.persistent = false
      }
    }
    if (!entry) return
    this.touch(key, entry)
    return entry
  }
  touch(key, entry) {
    this.memory.set(key, entry)
    this.used.set(key, Date.now())
    for (const id of eviction([...this.used], this.memoryLimit)) {
      this.memory.delete(id)
      this.used.delete(id)
    }
    if (this.persistent) set(key, Date.now(), this.times).catch(() => {})
  }
  async prune(limit = this.diskLimit) {
    if (!this.persistent) return
    const ids = await keys(this.times)
    if (ids.length <= limit) return
    const entries = await Promise.all(ids.map(async (id) => [id, (await get(id, this.times)) || 0]))
    const remove = eviction(entries, limit)
    await delMany(remove, this.values)
    await delMany(remove, this.times)
  }
  async writeEntry(key, entry) {
    this.touch(key, entry)
    if (!this.persistent) return
    try {
      await set(key, entry, this.values)
    } catch {
      // Drop older records on storage pressure before falling back to memory.
      for (const target of [Math.floor(this.diskLimit / 4), 20]) {
        try {
          await this.prune(target)
          await set(key, entry, this.values)
          return
        } catch {}
      }
      this.persistent = false
    }
  }
  async clear() {
    this.memory.clear()
    this.used.clear()
    if (this.values) await Promise.all([clear(this.values), clear(this.times)])
  }
}

export class TileCache extends RecordCache {
  constructor(options = {}) {
    super(
      'pixel-city',
      'tiles',
      'pixel-city-times',
      options.memoryLimit ?? TILE_MEMORY_LIMIT,
      options.diskLimit ?? TILE_DISK_LIMIT,
      options.ttlMs ?? REMOTE_TTL_MS,
    )
    this.tiles = this.values
  }
  async read(key, local, now = Date.now()) {
    const entry = await this.readEntry(key)
    if (!entry) return
    const stale = local ? entry.rev !== revision : now - entry.created > this.ttlMs
    return { tile: entry.tile, stale }
  }
  async write(key, tile, now = Date.now()) {
    await this.writeEntry(key, { tile, rev: revision, created: now })
  }
}

export class ChunkCache extends RecordCache {
  constructor(options = {}) {
    super(
      'pixel-city-chunks',
      'chunks',
      'pixel-city-chunk-times',
      options.memoryLimit ?? CHUNK_MEMORY_LIMIT,
      options.diskLimit ?? CHUNK_DISK_LIMIT,
      options.ttlMs ?? REMOTE_TTL_MS,
    )
    this.chunks = this.values
  }
  async read(key, now = Date.now()) {
    const entry = await this.readEntry(key)
    if (!entry) return
    return { data: entry.data, stale: now - entry.created > this.ttlMs }
  }
  async write(key, data, now = Date.now()) {
    await this.writeEntry(key, { data, created: now })
  }
}
