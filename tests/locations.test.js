import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseLocation, locate, packCells, combineChunks, supported } from '../src/locations.js'
import { samples, metres } from '../src/map.js'
import { tileKey } from '../src/cache.js'
import { fetchOverpass } from '../src/provider.js'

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
