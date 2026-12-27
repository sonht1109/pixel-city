import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { area, splitMap } from '../src/map.js'
import {
  clearSearches,
  loadLastPin,
  playbackAt,
  saveLastPin,
  savePlayback,
} from '../src/locations.js'
import { checkedPreference, remember } from '../src/preferences.js'
import { addStopLayer, stopLayer } from '../src/stop-layer.js'

function memory() {
  const values = new Map()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
}

const vanCao = { lat: 21.0390429, lon: 105.8153893 }

test('the published pre-bus map format gets the real 34 Văn Cao stop at the shared pin', () => {
  const region = area(vanCao)
  const source = {
    type: 'hosted',
    country: 'vn',
    format: 'e2d32ca765f21492b54bad177c9eb6389b3dbbd23f98263860d628ff1d29fcaa',
  }
  const layer = stopLayer(region, source)
  assert.equal(layer, 'vn')
  assert.equal(stopLayer(region, { ...source, format: 'new' }), undefined)
  assert.equal(stopLayer(region, { type: 'custom' }), undefined)
  assert.equal(stopLayer({ pack: { id: 'bangkok', version: 2 } }, {}), 'th')
  assert.equal(stopLayer({ pack: { id: 'hanoi', version: 3 } }, {}), undefined)
  const stops = JSON.parse(gunzipSync(readFileSync('public/data/bus-stops-' + layer + '.json.gz')))
  const data = { nodes: {}, ways: [], turns: [] }
  addStopLayer(data, region, stops)
  assert.deepEqual(data.nodes[9325944973], [vanCao.lat, vanCao.lon, 'bus_stop', '34 Văn Cao'])
  assert.ok(Object.keys(data.nodes).length < 20)
  const parts = [...splitMap(data, region, region.tiles).values()]
  assert.equal(parts.flatMap((part) => part.busStops).filter((s) => s.id === 9325944973).length, 1)
  data.nodes[9325944973][3] = 'Newer name'
  addStopLayer(data, region, stops)
  assert.equal(data.nodes[9325944973][3], 'Newer name')
})

test('revisits keep explicit clock and playback changes only for the last successful pin', () => {
  const storage = memory()
  saveLastPin(vanCao, storage)
  savePlayback(vanCao, { hour: 0, day: 'weekend' }, storage)
  savePlayback(vanCao, { paused: false }, storage)
  saveLastPin(vanCao, storage)
  const other = { lat: 13, lon: 100 }
  assert.equal(playbackAt(other, storage), undefined)
  assert.deepEqual(playbackAt(loadLastPin(storage), storage), {
    hour: 0,
    day: 'weekend',
    paused: false,
  })
  saveLastPin(other, storage)
  assert.equal(playbackAt(vanCao, storage), undefined)
  savePlayback(other, { hour: 15 }, storage)
  clearSearches(storage)
  assert.equal(playbackAt(other, storage), undefined)
})

test('saved toggles respect country boundaries, malformed values and unavailable storage', () => {
  const storage = memory()
  remember('left-VN', true, storage)
  remember('show-pin', false, storage)
  assert.equal(checkedPreference('left-VN', false, storage), true)
  assert.equal(checkedPreference('left-US', false, storage), false)
  assert.equal(checkedPreference('show-pin', true, storage), false)
  remember('shadows', 'invalid', storage)
  assert.equal(checkedPreference('shadows', true, storage), true)
  const blocked = () => {
    throw Error('blocked')
  }
  const unavailable = { getItem: blocked, setItem: blocked }
  assert.doesNotThrow(() => remember('sounds', true, unavailable))
  assert.equal(checkedPreference('sounds', false, unavailable), false)
  assert.doesNotThrow(() => savePlayback(vanCao, { paused: true }, unavailable))
  assert.equal(playbackAt(vanCao, unavailable), undefined)
})
