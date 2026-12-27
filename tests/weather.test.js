import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atmosphere, blendAtmosphere, defaultLook, looks } from '../src/atmosphere.js'
import { conditions, watchWeather } from '../src/weather.js'

test('current conditions distinguish cloud, fog and precipitation intensity', () => {
  const scene = (weather_code) => atmosphere(defaultLook, conditions({ weather_code }))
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
})

test('clothing tiers follow the temperature and rain gear follows the displayed weather', () => {
  const outfit = (temperature_2m, weather = 'auto') =>
    atmosphere({ ...defaultLook, weather }, conditions({ weather_code: 0, temperature_2m }))
      .clothing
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
  const current = { ...conditions({ weather_code: 73 }), time: 'night' }
  const fixed = (time, weather) => atmosphere({ ...defaultLook, time, weather })
  assert.deepEqual(atmosphere(defaultLook), fixed('day', 'clear'))
  assert.deepEqual(atmosphere(defaultLook, current), fixed('night', 'snow'))
  assert.deepEqual(atmosphere({ ...defaultLook, time: 'dusk' }, current), fixed('dusk', 'snow'))
  assert.deepEqual(atmosphere({ ...defaultLook, weather: 'fog' }, current), fixed('night', 'fog'))
})

test('automatic light changes continuously through the old cutoffs in every weather', () => {
  for (const weather of looks.weather) {
    const scene = (sunHeight, time) => atmosphere({ ...defaultLook, weather }, { sunHeight, time })
    for (const [height, before, after] of [
      [-6, 'night', 'dusk'],
      [4, 'dusk', 'day'],
    ]) {
      const a = scene(height, before)
      const b = scene(height + 0.01, after)
      assert.ok(Math.abs(a.sun.power - b.sun.power) < 0.001)
      assert.ok(Math.abs(a.sky.power - b.sky.power) < 0.001)
      assert.ok(Math.abs(a.windows.power - b.windows.power) < 0.001)
      assert.ok(a.windows.power > b.windows.power)
    }
    assert.ok(scene(25).sun.power < scene(50).sun.power)
    assert.ok(scene(25).sky.power < scene(50).sky.power)
    assert.equal(scene(25).windows.power, 0)
  }
})

test('the light follows one arc through sunrise without passing overhead', () => {
  let previous = Infinity
  for (let sunHeight = -16; sunHeight <= 20; sunHeight++) {
    const [x, , z] = atmosphere(defaultLook, { sunHeight }).sun.offset
    const angle = Math.atan2(x, z)
    assert.ok(angle < previous)
    assert.ok(Math.hypot(x, z) > 400)
    previous = angle
  }
})

test('weather fades from the visible lighting and fixed skies ignore solar height', () => {
  const current = { sunHeight: 8, weather: 'storm' }
  const storm = atmosphere(defaultLook, current)
  const clear = atmosphere({ ...defaultLook, weather: 'clear' }, current)
  const half = blendAtmosphere(clear, storm, 0.5)
  assert.ok(clear.sun.power > half.sun.power && half.sun.power > storm.sun.power)
  assert.ok(clear.sky.power > half.sky.power && half.sky.power > storm.sky.power)
  assert.equal(half.wet, 0.5)
  assert.ok(half.fog.near > storm.fog.near && half.fog.far > storm.fog.far)
  assert.equal(half.clothing.rain, true)
  const back = blendAtmosphere(half, clear, 0.5)
  assert.equal(back.wet, 0.25)
  for (const time of ['day', 'dusk', 'night']) {
    const look = { ...defaultLook, time }
    assert.deepEqual(atmosphere(look, current), atmosphere(look, { ...current, sunHeight: -12 }))
  }
})

test('refresh retains the last report on errors and ignores a late response after cancellation', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const minute = 60_000
  const nextTick = () => new Promise((resolve) => setImmediate(resolve))
  const pending = Promise.withResolvers()
  const response = (code) =>
    Response.json({ current: { weather_code: code, temperature_2m: 17.8 } })
  const replies = [response(61), new Response(null, { status: 503 }), pending.promise]
  const fetch = t.mock.method(globalThis, 'fetch', async () => replies.shift())
  const reports = []
  const stop = watchWeather({ lat: 1, lon: -2 }, (...args) => reports.push(args))
  await nextTick()
  const url = fetch.mock.calls[0].arguments[0]
  assert.ok(url.searchParams.get('current').includes('temperature_2m'))
  assert.equal(url.searchParams.get('temperature_unit'), 'celsius')
  const rain = { weather: 'lightRain', temperature: 17.8 }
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

test('holiday ground cover preserves the selected weather and clothing', () => {
  const scene = (weather, theme = 'auto') =>
    atmosphere({ ...defaultLook, theme, weather }, { holiday: 'christmas', temperature: 31 })
  const dusting = scene('clear')
  assert.equal(dusting.theme, 'christmas')
  assert.equal(dusting.fall, null)
  assert.equal(dusting.clothing.tier, 'hot')
  assert.ok(dusting.snow > 0 && dusting.snow < scene('snow').snow)
  assert.equal(scene('snow').snow, scene('snow', 'classic').snow)
  assert.deepEqual(scene('rain').fall, scene('rain', 'classic').fall)
  assert.equal(scene('rain').snow, dusting.snow)
  const tet = scene('rain', 'tet')
  assert.ok(tet.petals && tet.wet && tet.clothing.rain)
  assert.equal(tet.snow, 0)
  assert.equal(scene('clear', 'new-year').petals, 0)
  assert.equal(scene('clear', 'classic').snow, 0)
  assert.equal(blendAtmosphere(dusting, tet, 0.5).petals, 0.5)
})

test('a sparse holiday layer can fall alongside rain without doubling real snow', () => {
  const scene = (theme, weather) => atmosphere(defaultLook, { holiday: theme, weather })
  const flakes = scene('christmas', 'clear').holidayFall
  const petals = scene('tet', 'clear').holidayFall
  const snow = scene('christmas', 'snow')
  assert.ok(petals.flutter && petals.accent && petals.color !== petals.accent)
  for (const layer of [flakes, petals]) {
    assert.ok(layer.count > 0 && layer.count < snow.fall.count / 10)
    assert.ok(layer.speed > 0 && layer.speed < snow.fall.speed)
  }
  assert.equal(snow.holidayFall, null)
  assert.equal(scene('tet', 'snow').holidayFall, petals)
  for (const theme of ['christmas', 'tet', 'classic', 'new-year']) {
    const rainy = scene(theme, 'rain')
    assert.deepEqual(rainy.fall, scene('classic', 'rain').fall)
    assert.equal(rainy.holidayFall, { christmas: flakes, tet: petals }[theme] ?? null)
  }
})
