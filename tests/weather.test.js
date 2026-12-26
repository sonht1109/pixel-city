import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atmosphere, defaultLook } from '../src/atmosphere.js'
import { conditions, watchWeather } from '../src/weather.js'

test('current conditions distinguish cloud, fog and precipitation intensity', () => {
  const scene = (weather_code) => atmosphere(defaultLook, conditions({ weather_code, is_day: 1 }))
  assert.ok(scene(0).sun.power > scene(2).sun.power)
  assert.ok(scene(2).sun.shadow > scene(3).sun.shadow)
  assert.equal(scene(3).fall, null)
  assert.ok(scene(48).fog && !scene(45).fall)
  assert.ok(scene(51).fall.count < scene(63).fall.count)
  assert.ok(scene(61).wet < scene(81).wet)
  assert.ok(scene(82).fall.speed > scene(63).fall.speed)
  assert.ok(scene(95).sun.power < scene(65).sun.power)
  assert.ok(scene(97).wet && scene(99).fall)
  for (const code of [71, 73, 75, 77, 85, 86]) assert.ok(scene(code).snow && scene(code).fall)
  for (const code of [null, '0', 999]) assert.throws(() => scene(code))
  assert.throws(() => conditions({ weather_code: 0 }))
})

test('clothing tiers follow the temperature and rain gear follows the displayed weather', () => {
  const outfit = (temperature_2m, weather = 'auto') =>
    atmosphere(
      { ...defaultLook, weather },
      conditions({ weather_code: 0, is_day: 1, temperature_2m }),
    ).clothing
  for (const degrees of [null, undefined, '7', 22, 29.9])
    assert.deepEqual(outfit(degrees), { tier: 'mild', rain: false, sunny: true })
  for (const [degrees, tier] of [
    [-3, 'cold'],
    [14.9, 'cold'],
    [15, 'cool'],
    [21.9, 'cool'],
    [30, 'hot'],
  ])
    assert.equal(outfit(degrees).tier, tier)
  assert.equal(outfit(31, 'snow').tier, 'cold')
  assert.equal(outfit(31, 'cloudy').sunny, false)
  assert.equal(outfit(10, 'fog').rain, false)
  for (const weather of ['lightRain', 'rain', 'heavyRain', 'storm']) {
    assert.deepEqual(outfit(23, weather), { tier: 'mild', rain: true, sunny: false })
    assert.deepEqual(outfit(13, weather), { tier: 'cold', rain: true, sunny: false })
  }
})

test('live settings resolve independently and fall back to clear daylight', () => {
  const current = conditions({ weather_code: 73, is_day: 0 })
  const fixed = (time, weather) => atmosphere({ ...defaultLook, time, weather })
  assert.deepEqual(atmosphere(defaultLook), fixed('day', 'clear'))
  assert.deepEqual(atmosphere(defaultLook, current), fixed('night', 'snow'))
  assert.deepEqual(atmosphere({ ...defaultLook, time: 'dusk' }, current), fixed('dusk', 'snow'))
  assert.deepEqual(atmosphere({ ...defaultLook, weather: 'fog' }, current), fixed('night', 'fog'))
})

test('refresh retains the last report on errors and ignores a late response after cancellation', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const minute = 60_000
  const nextTick = () => new Promise((resolve) => setImmediate(resolve))
  const pending = Promise.withResolvers()
  const response = (code) =>
    Response.json({ current: { weather_code: code, is_day: 1, temperature_2m: 17.8 } })
  const replies = [response(61), new Response(null, { status: 503 }), pending.promise]
  const fetch = t.mock.method(globalThis, 'fetch', async () => replies.shift())
  const reports = []
  const stop = watchWeather({ lat: 1, lon: -2 }, (...args) => reports.push(args))
  await nextTick()
  const url = fetch.mock.calls[0].arguments[0]
  assert.ok(url.searchParams.get('current').includes('temperature_2m'))
  assert.equal(url.searchParams.get('temperature_unit'), 'celsius')
  const rain = { time: 'day', weather: 'lightRain', temperature: 17.8 }
  assert.deepEqual(reports, [[rain, false]])
  t.mock.timers.tick(15 * minute)
  await nextTick()
  assert.deepEqual(reports[1], [rain, true])
  t.mock.timers.tick(5 * minute)
  assert.equal(fetch.mock.callCount(), 3)
  stop()
  assert.ok(fetch.mock.calls[2].arguments[1].signal.aborted)
  pending.resolve(response(73))
  await nextTick()
  t.mock.timers.tick(16 * minute)
  assert.equal(reports.length, 2)
  assert.equal(fetch.mock.callCount(), 3)
})
