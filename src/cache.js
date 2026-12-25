import { createStore, get, keys, set, delMany, clear } from 'idb-keyval'
import { generator, revision } from './map.js'

export function tileKey(region, tile, source, version = generator) {
  const scope = region.pack
    ? ['pack', region.pack.id, region.pack.date].join('/')
    : (region.sample?.id ?? [source, region.lat, region.lon].join('/'))
  return [version, scope, tile.id].join(':')
}

export function eviction(entries, limit) {
  return entries
    .sort((a, b) => b[1] - a[1])
    .slice(limit)
    .map(([id]) => id)
}

export class TileCache {
  memory = new Map()
  used = new Map()
  persistent = typeof indexedDB !== 'undefined'
  constructor() {
    if (this.persistent) {
      this.tiles = createStore('pixel-city', 'tiles')
      this.times = createStore('pixel-city-times', 'times')
    }
  }
  async read(key, local) {
    let entry = this.memory.get(key)
    if (!entry && this.persistent) {
      try {
        entry = await get(key, this.tiles)
      } catch {
        this.persistent = false
      }
    }
    if (!entry) return
    this.touch(key, entry)
    const stale = local ? entry.rev !== revision : Date.now() - entry.created > 86400000 * 7
    return { tile: entry.tile, stale }
  }
  touch(key, entry) {
    this.memory.set(key, entry)
    this.used.set(key, Date.now())
    for (const id of eviction([...this.used], 36)) {
      this.memory.delete(id)
      this.used.delete(id)
    }
    if (this.persistent) set(key, Date.now(), this.times).catch(() => {})
  }
  async prune(limit) {
    const ids = await keys(this.times)
    if (ids.length <= limit) return
    const entries = await Promise.all(ids.map(async (id) => [id, await get(id, this.times)]))
    const remove = eviction(entries, limit)
    await delMany(remove, this.tiles)
    await delMany(remove, this.times)
  }
  async write(key, tile) {
    const entry = { tile, rev: revision, created: Date.now() }
    this.touch(key, entry)
    if (!this.persistent) return
    try {
      await set(key, entry, this.tiles)
    } catch {
      try {
        await this.prune(20)
        await set(key, entry, this.tiles)
      } catch {
        this.persistent = false
      }
    }
  }
  async clear() {
    this.memory.clear()
    this.used.clear()
    if (this.tiles) await Promise.all([clear(this.tiles), clear(this.times)])
  }
}
