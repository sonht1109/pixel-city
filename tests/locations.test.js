import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import {
  clearSearches,
  combineChunks,
  findSearch,
  formatPlaceName,
  loadLastPin,
  loadSearches,
  locate,
  packCells,
  parseLocation,
  parseLocationName,
  removeSearch,
  renameSearch,
  saveLastPin,
  saveSearch,
  supported,
} from '../src/locations.js'
import {
  area,
  chunkSize,
  hostedChunks,
  metres,
  overpassChunkQuery,
  placeName,
  remoteChunks,
  samples,
  sliceChunks,
} from '../src/map.js'
import { ChunkCache, REMOTE_TTL_MS, chunkKey, tileKey } from '../src/cache.js'
import {
  defaultMapUrl,
  endpointScope,
  fetchChunkBatches,
  fetchHostedChunk,
  fetchOverpass,
  hostedChunkUrl,
  hostedCountry,
  validateEndpoint,
} from '../src/provider.js'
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

test('return visits keep exact coordinates, respect search removal and tolerate unavailable storage', () => {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
  assert.equal(loadLastPin(storage), undefined)
  const royal = { lat: 21.0008223, lon: 105.8165263 }
  const recent = saveSearch([], { ...royal, name: 'Royal City' }, storage)
  assert.deepEqual(loadLastPin(storage), royal)
  const { lat, lon } = samples[0]
  saveLastPin(samples[0], storage)
  assert.deepEqual(loadLastPin(storage), { lat, lon })
  saveLastPin(royal, storage)
  removeSearch(recent, recent[0].id, storage)
  assert.equal(loadLastPin(storage), undefined)
  saveLastPin(royal, storage)
  clearSearches(storage)
  assert.equal(loadLastPin(storage), undefined)
  for (const raw of ['bad json', 'null', '{"lat":86,"lon":10}', '{"lat":0,"lon":"1"}']) {
    assert.equal(loadLastPin({ getItem: () => raw }), undefined)
  }
  const unavailable = () => {
    throw Error('Storage disabled')
  }
  assert.doesNotThrow(() => saveLastPin(royal, { setItem: unavailable }))
  assert.equal(loadLastPin({ getItem: unavailable }), undefined)
})

test('pack coverage includes the buffer and has a separate revisioned cache', () => {
  const pack = {
    id: 'hanoi',
    lat: 21.0409775,
    lon: 105.7901997,
    date: '2026-12-24',
    scale: 1000,
    radius: 12,
  }
  const pin = { lat: 21.036, lon: 105.8542 }
  const target = locate(pin, [pack])
  assert.equal(locate(samples[0], [pack]).sample.id, 'hoan-kiem')
  assert.equal(target.pack.id, 'hanoi')
  assert.equal(target.z, (pack.lat - pin.lat) * metres)
  assert.equal(locate({ lat: pack.lat + 11900 / metres, lon: pack.lon }, [pack]).pack, undefined)
  const cells = packCells(pack, target.tiles)
  assert.ok(cells.length >= 1 && cells.length <= 4)
  assert.deepEqual(packCells(pack, [{ i: 0, j: 1 }], 60), ['-1_0', '0_0'])
  assert.deepEqual(packCells(pack, [{ i: -48, j: 47 }], 60), ['-12_11'])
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

test('a timed-out map query retries smaller boxes without revisiting a rate-limited mirror', async () => {
  const region = area({ lat: 51.5, lon: -0.12 })
  const chunks = remoteChunks(region.tiles)
  const urls = ['https://a.test/map', 'https://b.test/map']
  const seen = []
  const results = await Array.fromAsync(
    fetchChunkBatches(region, chunks, {
      urls,
      fetchImpl: async (url) => {
        seen.push(url)
        if (seen.length === 1) return Response.json({ remark: 'Query timed out', elements: [] })
        if (seen.length === 2) return new Response(null, { status: 429 })
        return Response.json({ elements: [] })
      },
    }),
  )
  assert.deepEqual(
    seen.map((url) => url.hostname),
    ['a.test', 'b.test', 'a.test', 'a.test'],
  )
  assert.equal(results.length, 2)
  assert.deepEqual(
    results.flatMap((r) => r.chunks).sort((a, b) => a.x - b.x || a.z - b.z),
    chunks,
  )
  for (const [i, result] of results.entries()) {
    assert.ok(result.chunks.length > 0 && result.chunks.length < chunks.length)
    assert.equal(seen[2 + i].searchParams.get('data'), overpassChunkQuery(region, result.chunks))
  }
})

test('split retries respect cancellation, retry-after and the overall time budget', async () => {
  const region = area({ lat: -33.87, lon: 151.2 })
  const chunks = remoteChunks(region.tiles)
  const urls = ['https://a.test/map']
  let calls = 0
  const controller = new AbortController()
  const batches = fetchChunkBatches(region, chunks, {
    urls,
    signal: controller.signal,
    fetchImpl: async () =>
      ++calls === 1 ? new Response(null, { status: 504 }) : Response.json({ elements: [] }),
  })
  await batches.next()
  controller.abort()
  await assert.rejects(batches.next(), { name: 'AbortError' })
  assert.equal(calls, 2)
  calls = 0
  await assert.rejects(
    fetchChunkBatches(region, chunks, {
      urls,
      fetchImpl: async () => {
        calls++
        return new Response(null, { status: 504, headers: { 'Retry-After': '10' } })
      },
    }).next(),
    /busy/,
  )
  assert.equal(calls, 1)
  await assert.rejects(
    fetchChunkBatches(region, chunks, {
      urls,
      budgetMs: 1,
      fetchImpl: async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
        return Response.json({ elements: [] })
      },
    }).next(),
    { name: 'TimeoutError' },
  )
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

test('remote chunks align to a fixed global grid, preserve border features, and cache with TTL', async () => {
  const region = area({ lat: 44.045, lon: -121.314 })
  const list = remoteChunks(region.tiles)
  assert.ok(list.length >= 4 && list.length <= 9)
  assert.deepEqual(
    remoteChunks([
      { i: -1, j: 0 },
      { i: 0, j: 0 },
      { i: 1, j: 1 },
    ]).map((c) => c.id),
    ['-1_0', '0_0'],
  )
  const query = overpassChunkQuery(region, list)
  assert.match(query, /^\[out:json\]\[timeout:25\]\[bbox:/)

  // Place a road, tree, and turn restrictions across two adjacent chunks.
  const c0 = list[0],
    c1 = list[1]
  const toLatLon = (x, z) => [region.lat - z / metres, region.lon + x / region.dx]
  const p0 = toLatLon((c0.x + 0.5) * chunkSize, (c0.z + 0.5) * chunkSize)
  const p1 = toLatLon((c1.x + 0.5) * chunkSize, (c1.z + 0.5) * chunkSize)
  const data = {
    nodes: {
      1: [...p0, undefined],
      2: [...p1, undefined],
      3: [...p0, 'tree'],
    },
    ways: [[100, [1, 2], { highway: 'residential' }]],
    turns: [
      [100, 1, 101, 'no_left_turn'],
      [100, [200], 102, 'only_straight_on'],
    ],
  }
  const sliced = sliceChunks(data, region, [c0, c1])
  assert.equal(sliced.size, 2)
  assert.ok(sliced.get(c0.id).nodes[3])
  const merged = combineChunks([...sliced.values()])
  assert.equal(merged.ways.length, 1)
  assert.equal(merged.turns.length, 2)
  assert.equal(Object.keys(merged.nodes).length, 3)

  const store = new ChunkCache({ memoryLimit: 2 })
  const k0 = chunkKey(region, c0, 'osm')
  const k1 = chunkKey(region, c1, 'osm')
  assert.notEqual(k0, k1)
  const t0 = 1_700_000_000_000
  await store.write(k0, sliced.get(c0.id), t0)
  const fresh = await store.read(k0, t0 + REMOTE_TTL_MS - 10)
  assert.equal(fresh.stale, false)
  assert.equal(fresh.data.ways.length, 1)
  const stale = await store.read(k0, t0 + REMOTE_TTL_MS + 10)
  assert.equal(stale.stale, true)
  await store.clear()
  assert.equal(store.memory.size, 0)
})

test('hosted 1 km cells cover the view plus margin on the server grid', () => {
  const pin = { lat: 16.0544, lon: 108.2022 }
  const region = area(pin)
  const cells = hostedChunks(region.tiles)
  assert.ok(cells.length >= 4 && cells.length <= 9)
  const [zi, zj] = region.zone.split(',').map(Number)
  const z = -((zj + 0.5) * 16000) / metres
  const dx = metres * Math.cos((z * Math.PI) / 180)
  const lon = ((zi + 0.5) * 16000) / dx
  const xCell = Math.floor(((pin.lon - lon) * dx) / 1000)
  const zCell = Math.floor(((z - pin.lat) * metres) / 1000)
  assert.ok(cells.some((c) => c.x === xCell && c.z === zCell), 'cover the cell containing the pin')
  assert.ok(cells.every((c) => c.x <= xCell + 2 && c.x >= xCell - 2))
})

test('the default map URL points to the OpenStreetMap Overpass API', () => {
  assert.equal(defaultMapUrl, 'https://overpass-api.de/api/interpreter')
})

test('custom Overpass endpoints require HTTPS and reject credentials and fragments', () => {
  assert.match(validateEndpoint('http://map.test/interpreter').error, /HTTPS/)
  assert.match(validateEndpoint('https://u:p@map.test/interpreter').error, /username and password/)
  assert.match(validateEndpoint('https://map.test/interpreter#x').error, /fragment/)
  assert.match(validateEndpoint('not a url').error, /HTTPS URL/)
  assert.equal(validateEndpoint('https://map.test/interpreter').url, 'https://map.test/interpreter')
  const a = endpointScope('https://map.test/interpreter')
  const b = endpointScope('https://map2.test/interpreter')
  assert.match(a, /^custom-[0-9a-f]{8}$/)
  assert.notEqual(a, b)
  assert.equal(endpointScope('https://map.test/interpreter'), a)
  assert.equal(hostedCountry('VN'), 'vn')
  assert.equal(hostedCountry('TH'), 'th')
  assert.equal(hostedCountry('JP'), null)
})

test('hosted chunks decode gzip data, reject incomplete payloads and report missing cells', async () => {
  const chunk = { nodes: { 1: [21, 105] }, ways: [], trees: [1], turns: [] }
  const ok = await fetchHostedChunk('https://pixel-city-map.sonht.top/maps/v1/vn/r/1/2/3/4.json.gz', {
    fetchImpl: async () =>
      new Response(gzipSync(Buffer.from(JSON.stringify(chunk))), { status: 200 }),
  })
  assert.deepEqual(ok, chunk)
  assert.equal(
    await fetchHostedChunk('https://pixel-city-map.sonht.top/x', {
      fetchImpl: async () => new Response('', { status: 404 }),
    }),
    null,
  )
  await assert.rejects(
    fetchHostedChunk('https://pixel-city-map.sonht.top/x', {
      fetchImpl: async () =>
        new Response(gzipSync(Buffer.from('{"nodes":[]}')), { status: 200 }),
    }),
    /incomplete/,
  )
  for (const [failures, status, requests, error] of [
    [2, 503, 3],
    [2, 429, 3],
    [9, 503, 3, /busy/],
    [9, 500, 1, /unavailable/],
  ]) {
    let count = 0
    const result = fetchHostedChunk('https://pixel-city-map.sonht.top/x', {
      retryMs: 1,
      fetchImpl: async () =>
        ++count > failures
          ? new Response(gzipSync(Buffer.from(JSON.stringify(chunk))), { status: 200 })
          : new Response('', { status }),
    })
    if (error) await assert.rejects(result, error)
    else assert.deepEqual(await result, chunk)
    assert.equal(count, requests)
  }
  const controller = new AbortController()
  let count = 0
  await assert.rejects(
    fetchHostedChunk('https://pixel-city-map.sonht.top/x', {
      retryMs: 60000,
      signal: controller.signal,
      fetchImpl: async () => {
        count++
        setTimeout(() => controller.abort())
        return new Response('', { status: 503 })
      },
    }),
    { name: 'AbortError' },
  )
  assert.equal(count, 1)
  assert.equal(
    hostedChunkUrl('https://pixel-city-map.sonht.top', 'vn', '20261224-aaaaaaaaaaaa', '723,-112', {
      x: 0,
      z: -4,
    }),
    'https://pixel-city-map.sonht.top/maps/v1/vn/20261224-aaaaaaaaaaaa/723/-112/0/-4.json.gz',
  )
})
