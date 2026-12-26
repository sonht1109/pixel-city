import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isPlaceQuery, searchPlaces } from '../src/geocoding.js'

test('accept addresses across scripts and keep broken links and coordinates local', () => {
  for (const text of [
    '1 Tràng Tiền, Hà Nội',
    '12/3 ถนนพระอาทิตย์ กรุงเทพฯ',
    '天安门 北京',
    '東京都千代田区丸の内１丁目',
    'شارع المعز، القاهرة',
    'São Paulo',
    'TP.HCM',
    'Москва',
  ])
    assert.equal(isPlaceQuery(text), true, text)
  for (const text of [
    '  ',
    '90.1, -2',
    '21°02′N 105°51′E',
    'https://maps.app.goo.gl/abc',
    'maps.app.goo.gl/abc',
    'https://maps.google.com/?q=Paris',
    'javascript:alert(1)',
  ])
    assert.equal(isPlaceQuery(text), false, text)
})

test('Photon queries encode multilingual text and return supported points with useful labels', async (t) => {
  const query = 'วัดพระแก้ว & 天安门 北京'
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.searchParams.get('q'), query)
    assert.equal(url.searchParams.get('limit'), '5')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    const point = (coordinates, properties) => ({
      geometry: { type: 'Point', coordinates },
      properties,
    })
    return Response.json({
      features: [
        null,
        point([0, 88], { name: 'Too far north' }),
        point([null, 12], { name: 'Missing longitude' }),
        point([100.49, 13.75], { name: 'วัดพระแก้ว', city: 'กรุงเทพมหานคร', state: 'กรุงเทพมหานคร' }),
        point([116.39, 39.9], { name: '天安门', street: '西长安街', city: '北京市' }),
        point([105.86, 21.02], { housenumber: '1', street: 'Tràng Tiền', city: 'Hà Nội' }),
      ],
    })
  })
  assert.deepEqual(await searchPlaces(query, new AbortController().signal), [
    { lat: 13.75, lon: 100.49, name: 'วัดพระแก้ว', detail: 'กรุงเทพมหานคร' },
    { lat: 39.9, lon: 116.39, name: '天安门', detail: '西长安街, 北京市' },
    { lat: 21.02, lon: 105.86, name: '1 Tràng Tiền', detail: 'Hà Nội' },
  ])
})
