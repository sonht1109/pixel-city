import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clearSearches,
  combineChunks,
  findSearch,
  formatPlaceName,
  loadSearches,
  locate,
  packCells,
  parseLocation,
  parseLocationName,
  removeSearch,
  renameSearch,
  saveSearch,
  supported,
} from '../src/locations.js'
import { area, metres, placeName, samples } from '../src/map.js'
import { tileKey } from '../src/cache.js'
import { fetchOverpass } from '../src/provider.js'
import { clampPitch, PITCH_MIN, PITCH_MAX, cameraBounds } from '../src/view.js'

test('accept decimal pins and full map links, preferring a selected marker over the viewport', () => {
  for (const input of [
    '  (21.0285, 105.8542)  ',
    'https://www.google.com/maps/place/Example/@22,104,14z/data=!3d21.0285!4d105.8542',
    'https://maps.google.com/?q=21.0285%2C105.8542',
    'https://maps.apple.com/?ll=21.0285,105.8542',
    'https://www.openstreetmap.org/#map=17/21.0285/105.8542',
    'http://localhost:5174/?lat=21.0285&lon=105.8542&zoom=1',
  ])
    assert.deepEqual(parseLocation(input), { lat: 21.0285, lon: 105.8542 })
  assert.deepEqual(parseLocation('44.045, −121.314'), { lat: 44.045, lon: -121.314 })
  for (const input of [
    'https://maps.app.goo.gl/abc',
    'javascript:alert(1)',
    '91,1',
    '12,180.1',
    'https://maps.google.com/?q=Paris',
  ]) {
    assert.equal(parseLocation(input), undefined)
  }
  assert.equal(supported({ lat: 85, lon: 179.99 }), false)
  assert.equal(supported({ lat: 0, lon: 0 }), true)
})

test('pack coverage includes the buffer and has a separate revisioned cache', () => {
  const pack = { ...samples[0], date: '2026-12-24', scale: 1000, radius: 12 }
  const pin = { lat: 21.0285, lon: 105.8542 }
  const target = locate(pin, [pack])
  assert.equal(locate(samples[0], [pack]).sample.id, 'hanoi')
  assert.equal(target.pack.id, 'hanoi')
  assert.equal(target.z, (pack.lat - pin.lat) * metres)
  assert.equal(locate({ lat: pack.lat + 11900 / metres, lon: pack.lon }, [pack]).pack, undefined)
  const cells = packCells(pack, target.tiles)
  assert.ok(cells.length >= 1 && cells.length <= 4)
  assert.deepEqual(
    packCells(pack, [
      { i: -1, j: 0 },
      { i: 0, j: 0 },
      { i: 1, j: 3 },
    ]),
    ['-1_0', '0_0'],
  )
  const key = tileKey(target, target.tiles[0])
  assert.notEqual(
    key,
    tileKey({ ...target, pack: { ...pack, date: '2026-12-25' } }, target.tiles[0]),
  )
  assert.notEqual(key, tileKey(locate(pin, []), target.tiles[0]))
})

test('chunk merging retains shared nodes once and deduplicates ways and restrictions', () => {
  const a = {
    nodes: { 1: [1, 2], 2: [3, 4] },
    ways: [[9, [1, 2], { highway: 'primary' }]],
    turns: [[9, 2, 10, 'no_left_turn']],
  }
  const b = {
    nodes: { 2: [3, 4], 3: [5, 6] },
    ways: [...a.ways, [10, [2, 3], { highway: 'service' }]],
    turns: a.turns,
  }
  const result = combineChunks([a, b])
  assert.deepEqual(result.ways, b.ways)
  assert.deepEqual(result.turns, a.turns)
  assert.equal(Object.keys(result.nodes).length, 3)
})

test('fetchOverpass falls back across mirrors and stops immediately when cancelled', async () => {
  const seen = []
  const urls = [
    'https://a.test/interpreter',
    'https://b.test/interpreter',
    'https://c.test/interpreter',
  ]
  const res = await fetchOverpass('[out:json];out;', {
    urls,
    fetchImpl: async (url) => {
      seen.push(url.origin)
      if (url.origin === 'https://a.test') return { ok: false, status: 429 }
      if (url.origin === 'https://b.test')
        return { ok: true, status: 200, json: async () => ({ remark: 'timeout' }) }
      return {
        ok: true,
        status: 200,
        json: async () => ({ elements: [{ type: 'node', id: 1, lat: 0, lon: 0 }] }),
      }
    },
  })
  assert.deepEqual(seen, ['https://a.test', 'https://b.test', 'https://c.test'])
  assert.equal(res.url, 'https://c.test/interpreter')
  assert.equal(res.elements.length, 1)

  const controller = new AbortController()
  const aborted = []
  await assert.rejects(
    fetchOverpass('[out:json];out;', {
      urls,
      signal: controller.signal,
      fetchImpl: async (url) => {
        aborted.push(url.origin)
        controller.abort(new DOMException('Aborted', 'AbortError'))
        throw new DOMException('Aborted', 'AbortError')
      },
    }),
  )
  assert.deepEqual(aborted, ['https://a.test'])
})

test('clampPitch enforces oblique and top-down bounds while cameraBounds stays non-negative', () => {
  assert.equal(clampPitch(0.1), PITCH_MIN)
  assert.equal(clampPitch(2), PITCH_MAX)
  assert.equal(clampPitch(0.8), 0.8)
  for (const pitch of [PITCH_MIN, 0.72, PITCH_MAX]) {
    const b = cameraBounds(1280, 720, 4, pitch, Math.PI / 4)
    assert.ok(b.x >= 0 && b.z >= 0)
  }
})

test('saved searches persist, deduplicate, auto-name from OSM/URL, and support renaming', () => {
  assert.equal(
    parseLocationName(
      'https://www.google.com/maps/place/Kronos+Sathorn/@13.7246,100.5387,17z/data=!3d13.7246!4d100.5387',
    ),
    'Kronos Sathorn',
  )
  assert.equal(formatPlaceName('Cầu Lạc Quần 2', 'Vietnam'), 'Cầu Lạc Quần 2, Vietnam')
  assert.equal(formatPlaceName('Hanoi, Vietnam', 'Vietnam'), 'Hanoi, Vietnam')

  // Point-to-segment naming finds a long 2-node bridge directly under the pin.
  const pin = { lat: 20.26525, lon: 106.32027 }
  const reg = area(pin)
  const osmData = {
    nodes: { 1: [20.263, 106.318], 2: [20.2675, 106.3225] },
    ways: [[10, [1, 2], { highway: 'trunk', bridge: 'yes', name: 'Cầu Lạc Quần 2' }]],
  }
  assert.equal(placeName(osmData, reg), 'Cầu Lạc Quần 2')

  const store = new Map()
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  }
  let list = saveSearch([], { lat: 20.26525, lon: 106.32027, name: 'Vietnam' }, storage)
  assert.equal(list.length, 1)
  list = saveSearch(
    list,
    { lat: 20.26526, lon: 106.32028, name: 'Cầu Lạc Quần 2, Vietnam', forceName: true },
    storage,
  )
  assert.equal(list.length, 1)
  assert.equal(list[0].name, 'Cầu Lạc Quần 2, Vietnam')

  list = renameSearch(list, list[0].id, 'My Bridge', storage)
  assert.equal(findSearch(list, { lat: 20.26525, lon: 106.32027 })?.name, 'My Bridge')
  // Auto-naming must not overwrite a user-chosen custom name.
  list = saveSearch(list, { lat: 20.26525, lon: 106.32027, name: 'Other Name' }, storage)
  assert.equal(list[0].name, 'My Bridge')

  assert.equal(loadSearches(storage).length, 1)
  list = removeSearch(list, list[0].id, storage)
  assert.equal(list.length, 0)
  list = saveSearch(list, { lat: 13.7246, lon: 100.5387, name: 'Kronos', custom: true }, storage)
  assert.equal(clearSearches(storage).length, 0)
})
