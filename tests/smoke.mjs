import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({
  build: { outDir: process.env.TEST_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 4182 },
})
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const context = await browser.newContext({ viewport: { width: 1180, height: 740 } })
  // Friday noon in Hanoi, so the light and the traffic do not depend on the real time.
  await context.clock.setFixedTime(new Date('2026-12-25T05:00:00Z'))
  const errors = [],
    downloads = []
  const renderers = new Set()
  context.on('request', (req) => {
    const renderer = req
      .url()
      .match(/assets\/(grandstand|lanterns|dragon-show|water-fight|lake-show)-/)
    if (renderer) renderers.add(renderer[1])
    if (req.url().includes('/data/')) downloads.push(req.url())
  })
  context.on('weberror', (err) => errors.push(err.error().message))
  context.on('console', (msg) => {
    if (/THREE\.WebGLProgram: Shader Error|Content Security Policy/.test(msg.text()))
      errors.push(msg.text())
  })
  const hostedRequests = []
  const emptyChunk = gzipSync(
    Buffer.from(JSON.stringify({ nodes: {}, ways: [], trees: [], turns: [] })),
  )
  const bridgeChunk = gzipSync(
    JSON.stringify({
      nodes: { 1: [16.0609809, 108.224349], 2: [16.0612092, 108.2314498] },
      ways: [
        [
          1,
          [1, 2],
          { highway: 'primary', name: 'Cầu Rồng', bridge: 'yes', oneway: 'yes', lanes: '3' },
        ],
      ],
      turns: [],
    }),
  )
  await context.route('https://pixel-city-map.sonht.top/**', (route) => {
    const path = new URL(route.request().url()).pathname
    hostedRequests.push(path)
    const headers = { 'access-control-allow-origin': '*' }
    if (path === '/maps/v1/manifest.json')
      return route.fulfill({
        json: {
          schema: 1,
          countries: {
            vn: {
              revision: '20261224-aaaaaaaaaaaa',
              date: '20261224',
              bounds: [102.14, 8.18, 109.47, 23.4],
            },
            th: {
              revision: '20261224-bbbbbbbbbbbb',
              date: '20261224',
              bounds: [97.34, 5.61, 105.65, 20.47],
            },
          },
        },
        headers,
      })
    if (
      /^\/maps\/v1\/(vn|th)\/[0-9]{8}-[0-9a-f]{12}\/-?\d+\/-?\d+\/-?\d+\/-?\d+\.json\.gz$/.test(
        path,
      )
    )
      return route.fulfill({
        status: 200,
        body: path.endsWith('/723/-112/3/-5.json.gz') ? bridgeChunk : emptyChunk,
        contentType: 'application/gzip',
        headers,
      })
    return route.fulfill({ status: 404, headers })
  })
  const weatherPins = []
  const reports = [[2, 20], [73, -2.7], [null], [95, 15.4]]
  await context.route('https://api.open-meteo.com/v1/forecast?*', (route) => {
    const query = new URL(route.request().url()).searchParams
    weatherPins.push([query.get('latitude'), query.get('longitude')])
    const headers = { 'access-control-allow-origin': '*' }
    const [weather_code, temperature_2m] = reports.shift() ?? [0, 22]
    if (weather_code === null) return route.fulfill({ status: 503, headers })
    return route.fulfill({
      json: { current: { weather_code, temperature_2m } },
      headers,
    })
  })
  let page = await context.newPage()
  const pickHour = async (hour, target = page) => {
    await target.fill('#hour', String(Math.round(hour * 60)))
    await target.locator('#activity[aria-busy]').waitFor({ state: 'detached' })
  }
  const ready = async () => {
    await page.waitForFunction(() => window.pixelCityStats?.ready)
    const stats = await page.evaluate(() => window.pixelCityStats)
    console.log(stats)
    return stats
  }
  await page.goto(url)
  const first = await ready()
  const lake = '21.027843412445435, 105.85230032633304'
  assert.equal(first.source, 'sample')
  assert.ok(first.pageMs > 0)
  assert.equal(downloads.length, 1)
  assert.match(downloads[0], /hoan-kiem\.v1\.json\.gz/)
  assert.equal(renderers.size, 0)
  assert.equal(await page.inputValue('#pin'), lake)
  assert.equal(first.builds, 16)
  assert.ok(first.vehicles > 0)
  assert.ok(first.walkers > 0)
  assert.equal(await page.inputValue('#preset'), 'balanced')
  assert.equal(await page.inputValue('#quality'), 'standard')
  assert.equal(await page.inputValue('#fps'), '60')
  assert.equal(await page.inputValue('#traffic'), 'medium')
  assert.equal(await page.inputValue('#pedestrians'), 'low')
  assert.equal(await page.isChecked('#shadows'), false)
  assert.ok(first.busStops > 0)
  assert.ok(await page.isHidden('#bus-stops'))
  assert.equal(await page.getAttribute('#stop-toggle', 'aria-pressed'), 'false')
  await page.getByRole('button', { name: 'Show bus stops' }).hover()
  assert.equal(
    await page.locator('#stop-toggle').evaluate((el) => getComputedStyle(el, '::after').visibility),
    'visible',
  )
  await page.click('#stop-toggle')
  await page.locator('#bus-stops button:visible').first().waitFor()
  assert.equal(await page.locator('#bus-stops button').count(), first.busStops)
  assert.equal(await page.getAttribute('#stop-toggle', 'aria-label'), 'Hide bus stops')
  await page.getByRole('button', { name: 'Hide tools' }).click()
  assert.ok(await page.isVisible('#city'))
  assert.ok(await page.isVisible('footer a[href*="openstreetmap"]'))
  assert.equal(await page.locator('button:visible').count(), 1)
  for (const selector of [
    '.brand',
    '#marker',
    '#bus-stops',
    '#bubbles',
    '#scale',
    '#weather-status',
  ])
    assert.ok(await page.isHidden(selector), selector)
  await page.getByRole('button', { name: 'Show tools' }).click()
  await page.locator('#bus-stops button:visible').first().waitFor()
  assert.ok(await page.isVisible('#marker'))
  assert.ok(await page.isVisible('nav'))
  assert.equal(await page.innerText('#bus'), '')
  await page.click('#bus')
  await page.locator('#bus[aria-pressed="true"]').waitFor()
  assert.match(await page.getAttribute('#bus', 'aria-label'), /Cancel wait|Riding bus/)
  assert.ok(await page.isHidden('#bus-stops'))
  await page.click('#bus')
  await page.locator('#bus[aria-pressed="false"]').waitFor()
  await page.locator('#weather-status').filter({ hasText: '20°C · Partly cloudy' }).waitFor()
  assert.deepEqual(weatherPins, [['21.028', '105.852']])
  assert.equal(await page.inputValue('#weather'), 'auto')
  assert.equal(await page.inputValue('#theme'), 'auto')
  assert.equal(await page.getAttribute('html', 'data-theme'), 'christmas')
  await page.click('#share')
  assert.match(
    await page.inputValue('#link'),
    /hour=auto&day=auto&time=auto&weather=auto&theme=auto/,
  )
  await page.click('#close')
  assert.ok(await page.isHidden('#time-controls'))
  assert.ok(await page.isVisible('#pause'))
  await page.getByRole('button', { name: 'Time controls' }).click()
  assert.equal(await page.getAttribute('#time-toggle', 'aria-expanded'), 'true')
  assert.ok(await page.isVisible('#hour'))
  await page.focus('#hour')
  await page.keyboard.press('Escape')
  assert.equal(await page.getAttribute('#time-toggle', 'aria-expanded'), 'false')
  assert.ok(await page.isHidden('#hour'))
  await page.click('#time-toggle')
  assert.equal(await page.innerText('#clock'), 'Fri 12:00')
  assert.equal(await page.innerText('#activity'), 'Lunch break')
  if (process.env.SAMPLE_SCREENSHOT) await page.screenshot({ path: process.env.SAMPLE_SCREENSHOT })
  await page.click('#pause')
  await page.click('#plus')
  await page.keyboard.press('q')
  await page.keyboard.press('r')
  await page.click('#rotate-right')
  await page.click('#orbit')
  assert.equal(await page.getAttribute('#orbit', 'aria-pressed'), 'true')
  await page.click('#orbit')
  assert.equal(await page.getAttribute('#orbit', 'aria-pressed'), 'false')
  // Mean brightness of the canvas. A screenshot also works without a readable buffer.
  const brightness = async () => {
    const png = (await page.locator('#city').screenshot()).toString('base64')
    return page.evaluate(async (data) => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + data
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 64
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0, 64, 64)
      const pixels = ctx.getImageData(0, 0, 64, 64).data
      return pixels.reduce((sum, v, i) => sum + (i % 4 < 3 ? v : 0), 0) / (64 * 64 * 3)
    }, png)
  }
  const paper = () =>
    page.evaluate(() => getComputedStyle(document.querySelector('.brand')).backgroundColor)
  const [daylight, lightPaper] = [await brightness(), await paper()]
  // The light and the traffic follow the picked hour, and "Now" returns to the clock.
  const vehicles = () => page.evaluate(() => window.pixelCityStats.vehicles)
  assert.ok(first.bins > 0)
  assert.ok(await page.isHidden('#pickup'))
  assert.ok(await page.isHidden('#race'))
  // Drag across multiple hours. The clock previews immediately and only
  // the final minute should restart traffic and persist in playback.
  await page.evaluate(() => {
    const slider = document.querySelector('#hour')
    for (const minute of [60, 120, 1439]) {
      slider.value = minute
      slider.dispatchEvent(new Event('input'))
    }
    if (
      document.querySelector('#clock').textContent !== '23:59' ||
      document.querySelector('#activity').textContent !== 'Lunch break'
    )
      throw new Error('Expected only the time preview to change while dragging')
  })
  await page.press('#hour', 'ArrowLeft')
  assert.equal(await page.innerText('#clock'), '23:58')
  await page.locator('#activity[aria-busy]').waitFor({ state: 'detached' })
  assert.equal(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('pixel-city-last-pin')).playback.hour,
    ),
    1438 / 60,
  )
  await pickHour(0)
  await page.locator('#pickup').waitFor()
  assert.equal(await page.innerText('#clock'), '00:00')
  assert.ok(await page.isHidden('#bus'))
  assert.ok((await page.locator('#bus-stops[data-closed] button').count()) > 0)
  const pickups = await page.evaluate(() => window.pixelCityStats.pickups)
  assert.ok(pickups > 0 && pickups <= 5)
  // With the angle fixed, the pin moves on screen as the camera tracks the truck.
  const marker = () => page.locator('#marker').evaluate((el) => el.style.transform)
  const beforeFollow = await marker()
  await page.getByRole('button', { name: 'Follow trash truck' }).click()
  await page.getByRole('button', { name: 'Stop following' }).waitFor()
  const parked = await marker()
  assert.notEqual(parked, beforeFollow)
  await page.click('#pause')
  await page.waitForFunction(
    (start) => document.querySelector('#marker').style.transform !== start,
    parked,
  )
  await page.click('#pause')
  await page.click('#pickup')
  assert.equal(await marker(), beforeFollow)
  await page.click('#pickup')
  await pickHour(2)
  await page.locator('#pickup').waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'View race' }).click()
  await page.getByRole('button', { name: 'Stop following' }).waitFor()
  await page.getByText('Police! Pull over!', { exact: true }).waitFor()
  const startingLine = await marker()
  if (process.env.RACE_SCREENSHOT) await page.screenshot({ path: process.env.RACE_SCREENSHOT })
  assert.notEqual(startingLine, beforeFollow)
  await page.click('#pause')
  await page.waitForFunction(
    (start) => document.querySelector('#marker').style.transform !== start,
    startingLine,
  )
  await page.locator('#bubbles .honk:not(.bubble)').first().waitFor()
  await page.click('#pause')
  await pickHour(17.25)
  await page.locator('#race').waitFor({ state: 'hidden' })
  assert.equal(await marker(), beforeFollow)
  const busy = await vehicles()
  await pickHour(23)
  assert.equal(await page.innerText('#clock'), '23:00')
  assert.ok((await vehicles()) < busy / 2)
  assert.ok((await brightness()) < daylight * 0.7)
  await pickHour(9)
  assert.equal(await page.innerText('#activity'), 'Morning commute')
  await pickHour(23)
  await page.click('[data-day="weekend"]')
  assert.equal(await page.getAttribute('[data-day="weekend"]', 'aria-pressed'), 'true')
  await page.click('#share')
  assert.match(await page.inputValue('#link'), /hour=23&day=weekend/)
  await page.click('#close')
  await page.click('#now')
  assert.equal(await page.innerText('#clock'), 'Fri 12:00')
  await page.click('#preferences')
  await page.selectOption('#time', 'night')
  await page.selectOption('#weather', 'rain')
  for (const theme of ['tet', 'classic', 'auto']) {
    await page.selectOption('#theme', theme)
    assert.equal(
      await page.getAttribute('html', 'data-theme'),
      theme === 'auto' ? 'christmas' : theme,
    )
  }
  await page.selectOption('#theme', 'new-year')
  await pickHour(8.5)
  await page.click('#preferences')
  assert.ok((await brightness()) < daylight * 0.7)
  assert.notEqual(await paper(), lightPaper)
  await page.click('#share')
  const shared = await page.inputValue('#link')
  assert.match(shared, /hour=8.5&day=auto&time=night&weather=rain&theme=new-year/)
  assert.match(shared, /zoom=1.25/)
  assert.match(shared, /pitch=0\.8/)
  assert.match(shared, /paused=1/)
  await page.close()
  downloads.length = 0
  page = await context.newPage()
  await page.goto(shared)
  const cached = await ready()
  assert.equal(await page.getAttribute('html', 'data-theme'), 'new-year')
  assert.equal(cached.builds, 0)
  assert.equal(await page.getAttribute('#stop-toggle', 'aria-pressed'), 'true')
  await page.click('#stop-toggle')
  await page.locator('#bus-stops').waitFor({ state: 'hidden' })
  assert.equal(cached.ground, first.ground)
  assert.deepEqual(downloads, [])
  assert.equal(await page.getAttribute('#pause', 'aria-label'), 'Play traffic')
  assert.ok(await page.isHidden('#hour'))
  await page.click('#time-toggle')
  assert.equal(await page.inputValue('#weather'), 'rain')
  assert.equal(await page.innerText('#clock'), '08:30')
  assert.equal(weatherPins.length, 1, 'fixed settings skip the weather service')
  // Switch presets while paused, keeping the current weather and camera.
  await page.click('#preferences')
  await page.selectOption('#preset', 'performance')
  assert.equal(await page.inputValue('#fps'), '30')
  assert.equal(await page.inputValue('#weather'), 'rain')
  assert.equal(await page.isDisabled('#pets'), true)
  for (const key of ['weather-effects', 'lighting-effects', 'detailed-vehicles', 'show-bubbles'])
    assert.equal(await page.isChecked('#' + key), false)
  assert.equal(await page.evaluate(() => window.pixelCityStats.walkers), 0)
  assert.ok((await vehicles()) < cached.vehicles)
  assert.ok(await page.locator('#city').evaluate((canvas) => canvas.width < canvas.clientWidth))
  await page.selectOption('#preset', 'quality')
  assert.equal(await page.isChecked('#shadows'), true)
  assert.ok((await page.evaluate(() => window.pixelCityStats.walkers)) > cached.walkers)
  assert.ok((await vehicles()) > cached.vehicles)
  await page.selectOption('#preset', 'balanced')
  await page.selectOption('#fps', '15')
  assert.equal(await page.inputValue('#preset'), 'custom')
  assert.equal(await page.getAttribute('#pause', 'aria-label'), 'Play traffic')
  await page.click('#preferences')
  const night = await context.newPage()
  await night.goto(`${url}?hour=2&paused=1&weather=clear&time=night`)
  await night.getByRole('button', { name: 'View race' }).waitFor()
  assert.equal(await night.inputValue('#preset'), 'custom')
  assert.equal(await night.inputValue('#fps'), '15')
  await night.click('#race')
  await night.click('#preferences')
  await night.selectOption('#weather', 'rain')
  await night.locator('#race').waitFor({ state: 'hidden' })
  await night.selectOption('#weather', 'cloudy')
  await night.getByRole('button', { name: 'View race' }).waitFor()
  await night.click('#preferences')
  await night.click('#time-toggle')
  await pickHour(9, night)
  const taxiMarker = () => night.locator('#marker').evaluate((el) => el.style.transform)
  const beforeTaxi = await taxiMarker()
  await night.getByRole('button', { name: 'Follow taxi' }).click()
  await night.locator('#taxi[aria-pressed="true"]').waitFor()
  assert.notEqual(await taxiMarker(), beforeTaxi)
  await night.getByRole('button', { name: 'Stop following' }).click()
  await night.locator('#taxi[aria-pressed="false"]').waitFor()
  assert.equal(await taxiMarker(), beforeTaxi)
  await night.close()
  // Groups of students near the school tell jokes on their way.
  const school = await context.newPage()
  const [lat, lon] = lake.split(', ')
  await school.goto(
    `${url}?lat=${lat}&lon=${lon}&hour=9&day=workday&weather=clear&time=day&paused=0&x=-210&z=-120&zoom=1.5`,
  )
  await school.locator('.bubble.talk').first().waitFor({ timeout: 90_000 })
  await school.click('#preferences')
  await school.uncheck('#show-bubbles')
  assert.ok(await school.isHidden('#bubbles'))
  assert.equal(await school.locator('#bubbles > *').count(), 0)
  await school.close()
  await page.click('#place')
  await page.fill('#pin', '90.1, -2')
  await page.press('#pin', 'Enter')
  assert.ok(await page.isVisible('#invalid'))
  assert.equal(await page.locator('[data-city]').count(), 1)
  await page.fill('#pin', '21.027843412445435, 105.8547')
  await page.press('#pin', 'Enter')
  assert.equal((await ready()).builds, 4)
  assert.equal(await page.innerText('#clock'), 'Fri 12:00', 'a new place starts at its own time')
  await page.click('#preferences')
  await page.selectOption('#weather', 'auto')
  await page.locator('#weather-status').filter({ hasText: '-2.7°C · Snow' }).waitFor()
  assert.deepEqual(weatherPins.at(-1), ['21.028', '105.855'])
  assert.equal(await page.inputValue('#time'), 'night')
  await page.click('#preferences')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.click('#place')
  await page.click('[data-city="0"]')
  const sample = await ready()
  assert.ok(sample.vehicles > 0)
  assert.equal(sample.source, 'sample')
  await page.getByText('Live data unavailable').waitFor()
  assert.doesNotMatch(await page.innerText('#weather-status'), /°C/)
  assert.deepEqual(weatherPins[2], ['21.028', '105.852'])
  assert.equal(await page.inputValue('#pin'), lake)
  assert.equal(await page.isChecked('#left'), false)
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT })
  await page.click('#preferences')
  await page.selectOption('#quality', 'standard')
  assert.equal(
    await page.evaluate(() => document.querySelector('#city').classList.contains('pixelated')),
    true,
  )
  await page.selectOption('#quality', 'high')
  assert.equal(
    await page.evaluate(() => document.querySelector('#city').classList.contains('pixelated')),
    false,
  )
  await page.click('#clear')
  await page.getByText('Saved maps cleared').waitFor()
  await page.setViewportSize({ width: 320, height: 720 })
  await page.reload()
  assert.equal((await ready()).builds, 16)
  await page.click('#preferences')
  assert.ok(
    await page.locator('#settings').evaluate((menu) => menu.scrollWidth <= menu.clientWidth),
  )
  await page.click('#preferences')
  await page.locator('#weather-status').filter({ hasText: '15.4°C · Thunderstorm' }).waitFor()
  const footer = await page.locator('footer').boundingBox()
  const traffic = await page.locator('.traffic').boundingBox()
  assert.ok(footer.x >= 0 && footer.x + footer.width <= 320)
  assert.ok(footer.y > traffic.y + traffic.height)
  await page.click('#time-toggle')
  const controls = await page.locator('#time-controls').boundingBox()
  const nav = await page.locator('nav').boundingBox()
  assert.ok(controls.x >= 0 && controls.x + controls.width <= 320)
  assert.ok(controls.y > nav.y + nav.height)
  await page.click('#time-toggle')
  assert.ok(await page.isHidden('#time-controls'))
  await page.setViewportSize({ width: 390, height: 844 })
  // The saved look returns without any look in the URL.
  assert.equal(new URL(page.url()).searchParams.has('theme'), false)
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'new-year')
  async function search(value) {
    await page.click('#place')
    await page.fill('#pin', value)
    await page.click('#search button')
  }
  const placeQueries = []
  let finishLookup
  const delayed = new Promise((resolve) => (finishLookup = resolve))
  await context.route('https://photon.komoot.io/**', (route) => {
    const request = route.request()
    const query = new URL(request.url()).searchParams.get('q')
    placeQueries.push(query)
    const headers = { 'access-control-allow-origin': '*' }
    if (query === 'Pending')
      return delayed.then(() => route.fulfill({ json: { features: [] }, headers }))
    if (query === 'Unavailable') return route.fulfill({ status: 503, headers })
    const features = [
      {
        geometry: { type: 'Point', coordinates: [105.8525357, 21.0288313] },
        properties: { name: 'Hồ Hoàn Kiếm', city: 'Hà Nội', country: 'Việt Nam' },
      },
      {
        geometry: { type: 'Point', coordinates: [105.8547, 21.02784] },
        properties: { housenumber: '12', street: 'Đinh Tiên Hoàng', city: 'Hà Nội' },
      },
    ]
    return route.fulfill({ json: { features: query === 'Hồ Hoàn Kiếm' ? features : [] }, headers })
  })
  const beforeSearch = page.url()
  await search('https://maps.app.goo.gl/example')
  assert.ok(await page.isVisible('#invalid'))
  await page.fill('#pin', 'Pending')
  const started = page.waitForRequest('https://photon.komoot.io/**')
  await page.press('#pin', 'Enter')
  const pendingRequest = await started
  const aborted = page.waitForEvent('requestfailed', (req) => req === pendingRequest)
  await page.fill('#pin', '21.0285, 105.8542')
  finishLookup()
  await aborted
  assert.ok(await page.isHidden('#matches'))
  for (const query of ['วัดพระแก้ว กรุงเทพมหานคร', '天安门 北京', 'Unavailable']) {
    await page.fill('#pin', query)
    await page.press('#pin', 'Enter')
    await page
      .locator('#hint')
      .filter({ hasText: query === 'Unavailable' ? 'unavailable' : 'No matches' })
      .waitFor()
  }
  await page.fill('#pin', 'Hồ Hoàn Kiếm'.normalize('NFD'))
  await page.press('#pin', 'Enter')
  const matches = page.locator('#matches button')
  await matches.first().waitFor()
  assert.equal(await matches.count(), 2)
  assert.match(await matches.last().innerText(), /12 Đinh Tiên Hoàng/)
  assert.equal(page.url(), beforeSearch)
  await matches.first().press('Enter')
  assert.equal((await ready()).source, 'sample')
  assert.equal(await page.innerText('#place-name'), 'Hồ Hoàn Kiếm')
  assert.equal(await page.inputValue('#pin'), '21.0288313, 105.8525357')
  assert.equal(await page.textContent('.recent-pick strong'), 'Hồ Hoàn Kiếm')
  await search('https://maps.google.com/?q=21.027843412445435%2C105.85230032633304')
  await ready()
  assert.equal(await page.inputValue('#pin'), lake)
  assert.deepEqual(placeQueries, [
    'Pending',
    'วัดพระแก้ว กรุงเทพมหานคร',
    '天安门 北京',
    'Unavailable',
    'Hồ Hoàn Kiếm',
  ])
  if (process.env.TEST_PACKS) {
    await search('21.036, 105.8542')
    const oldQuarter = await ready()
    assert.equal(oldQuarter.source, 'pack')
    assert.ok(oldQuarter.routes && oldQuarter.buildings)
    await search('https://www.openstreetmap.org/#map=17/13.7467/100.5328')
    assert.equal((await ready()).source, 'pack')
    assert.equal(await page.isChecked('#left'), true)
    assert.equal(new URL(page.url()).searchParams.get('lat'), '13.7467')
    await page.goBack()
    assert.equal((await ready()).builds, 0)
    assert.equal(await page.isChecked('#left'), false)
  }
  if (process.env.VITE_MAP_ENDPOINT === 'https://map.test/interpreter') {
    // A full-area timeout triggers two smaller queries. If the second
    // fails, retry should reuse the first half and request only the gap.
    const queries = []
    await context.route('https://map.test/interpreter?*', (route) => {
      queries.push(new URL(route.request().url()).searchParams.get('data'))
      const headers = { 'access-control-allow-origin': '*' }
      if (queries.length === 1) return route.fulfill({ status: 504, headers })
      if (queries.length === 3) return route.fulfill({ status: 503, headers })
      return route.fulfill({
        path: 'tests/fixtures/mekong.json',
        contentType: 'application/json',
        headers,
      })
    })
    await search('10.11, 105.49')
    await page.getByText(/map service is busy/).waitFor()
    await page.click('#retry')
    for (const builds of [16, 0]) {
      if (!builds) await page.reload()
      const rural = await ready()
      assert.equal(rural.source, 'remote')
      assert.equal(rural.builds, builds)
      assert.equal(rural.segments, 60) // 42 street and 18 canal segments
      assert.equal(rural.buildings, 0)
      assert.ok(rural.routes > 0 && rural.vehicles > 0)
      assert.match(await page.innerText('#notice'), /Few buildings are mapped/)
      assert.equal(queries.length, 4)
      assert.notEqual(queries[0], queries[1])
      assert.notEqual(queries[1], queries[2])
      assert.equal(queries[2], queries[3])
    }
    await context.unroute('https://map.test/interpreter?*')
  }
  if (process.env.BEND_FIXTURE) {
    const current = page.url()
    await context.route('https://map.test/interpreter?*', (route) =>
      route.fulfill({
        status: 429,
        headers: { 'access-control-allow-origin': '*' },
      }),
    )
    await search('44.045, -121.314')
    await page.getByText(/map service is busy/).waitFor()
    assert.equal(page.url(), current)
    assert.equal(await page.isEnabled('#share'), true)
    await context.unroute('https://map.test/interpreter?*')
    let release
    const held = new Promise((resolve) => {
      release = resolve
    })
    await context.route('https://map.test/interpreter?*', async (route) => {
      await held
      await route.abort()
    })
    await page.click('#retry')
    await page.click('#cancel')
    release()
    assert.equal(page.url(), current)
    assert.equal(await page.isVisible('#notice'), false)
    await context.unroute('https://map.test/interpreter?*')

    await context.route('https://map.test/interpreter?*', (route) =>
      route.fulfill({
        path: process.env.BEND_FIXTURE,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
      }),
    )
    await search('https://maps.google.com/?q=44.045%2C-121.314')
    const bend = await ready()
    assert.equal(bend.source, 'remote')
    assert.ok(bend.routes > 0 && bend.vehicles > 0 && bend.buildings > 0)
    await context.route('https://map.test/interpreter?*', (route) =>
      route.fulfill({ json: { elements: [] }, headers: { 'access-control-allow-origin': '*' } }),
    )
    await page.goto(url + '?lat=0&lon=0')
    const empty = await ready()
    assert.equal(empty.segments, 0)
    assert.equal(empty.vehicles, 0)
    assert.match(await page.innerText('#notice'), /No drivable/)
    await page.goto(url + '?lat=35.6762&lon=139.6503')
    await ready()
    assert.equal(await page.isChecked('#left'), true)
    await page.goto(url + '?lat=35.6762&lon=139.6503&left=0')
    await ready()
    assert.equal(await page.isChecked('#left'), false)
  } else if (!process.env.VITE_MAP_ENDPOINT) {
    // Vietnam and Thailand use the hosted map service by default.
    const providers = []
    const blockProvider = (url) =>
      context.route(url, (route) => {
        providers.push(new URL(route.request().url()).hostname)
        return route.fulfill({ status: 500 })
      })
    await blockProvider('https://maps.vk.com/**')
    await blockProvider('https://overpass.private.coffee/**')
    const defaultRequests = []
    await context.route('https://overpass-api.de/api/interpreter?*', (route) => {
      defaultRequests.push(route.request())
      return route.fulfill({
        path: 'tests/fixtures/mekong.json',
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
      })
    })
    const beforeHosted = hostedRequests.length
    await search('10.11, 105.49')
    const rural = await ready()
    assert.equal(rural.source, 'remote')
    assert.equal(rural.mapSource, 'hosted')
    assert.ok(
      hostedRequests
        .slice(beforeHosted)
        .some((path) =>
          /^\/maps\/v1\/vn\/20261224-aaaaaaaaaaaa\/-?\d+\/-?\d+\/-?\d+\/-?\d+\.json\.gz$/.test(
            path,
          ),
        ),
      'request the Vietnam chunk from the hosted service',
    )
    assert.deepEqual(providers, [])
    assert.equal(defaultRequests.length, 0)
    const countChunks = () => hostedRequests.filter((path) => path.endsWith('.json.gz')).length
    const warmChunks = countChunks()
    await page.goto(url)
    const warm = await ready()
    assert.equal(await page.inputValue('#pin'), '10.11, 105.49')
    assert.equal(new URL(page.url()).searchParams.get('lat'), '10.11')
    assert.equal(new URL(page.url()).searchParams.get('lon'), '105.49')
    assert.equal(warm.builds, 0)
    assert.equal(warm.mapSource, 'hosted')
    assert.equal(countChunks(), warmChunks, 'a warm view needs no chunk requests')

    // Routing follows the pin: Thailand uses its own hosted dataset.
    const beforeThailand = hostedRequests.length
    await search('18.7883, 98.9853')
    const chiangMai = await ready()
    assert.equal(chiangMai.mapSource, 'hosted')
    assert.equal(await page.isChecked('#left'), true)
    assert.ok(
      hostedRequests
        .slice(beforeThailand)
        .some((path) => /^\/maps\/v1\/th\/20261224-bbbbbbbbbbbb\//.test(path)),
      'request the Thailand hosted dataset',
    )
    assert.equal(defaultRequests.length, 0)

    // The events picker replaces the clock panel and returns keyboard focus on Escape.
    if (await page.isHidden('#time-controls')) await page.click('#time-toggle')
    assert.equal(await page.getAttribute('#date', 'min'), '2026-01-01')
    assert.equal(await page.getAttribute('#date', 'max'), '2026-12-31')
    await page.click('#events-toggle')
    assert.ok(await page.isHidden('#time-controls'))
    assert.ok(await page.isVisible('#dragon-show'))
    await page.focus('#diff')
    await page.keyboard.press('Escape')
    assert.ok(await page.isHidden('#special-events'))
    assert.ok(await page.evaluate(() => document.activeElement.id === 'events-toggle'))
    await page.click('#events-toggle')
    await page.click('#diff')
    const fireworks = await ready()
    assert.deepEqual([...renderers], ['grandstand'])
    assert.equal(fireworks.fireworksSet, 1)
    assert.ok(fireworks.festivalGuests > 700 && fireworks.festivalVehicles)
    assert.equal(fireworks.lanterns, 0)
    assert.ok(await page.isHidden('#special-events'))
    await page.click('#time-toggle')
    assert.equal(await page.innerText('#clock'), 'Sat 20:30')
    assert.equal(await page.inputValue('#date'), '2026-05-30')
    assert.equal(await page.locator('#festival-night option').count(), 6)
    await page.selectOption('#festival-night', '2026-07-11')
    assert.equal(await page.inputValue('#date'), '2026-07-11')
    await pickHour(21.25)
    assert.equal(await page.evaluate(() => pixelCityStats.fireworksSet), 2)
    await pickHour(22.25)
    const leaving = await page.evaluate(() => pixelCityStats)
    assert.ok(leaving.festivalGuests < fireworks.festivalGuests && leaving.festivalWalkers)
    assert.equal(leaving.fireworksSet, 0)
    await page.fill('#date', '2026-07-04')
    assert.equal(await page.evaluate(() => pixelCityStats.festivalStage), false)
    await page.click('#events-toggle')
    await page.click('#yi-peng')
    const festival = await ready()
    assert.deepEqual([...renderers], ['grandstand', 'lanterns'])
    assert.ok(festival.lanterns > 500)
    assert.ok(festival.festivalGuests > 700)
    assert.ok(festival.festivalWalkers && festival.festivalVehicles)
    assert.equal(await page.inputValue('#pin'), '18.766364, 99.242175')
    await page.click('#time-toggle')
    assert.equal(await page.innerText('#clock'), 'Tue 20:15')
    assert.equal(await page.locator('#festival-night option').count(), 2)
    await pickHour(20 + 50 / 60)
    const departing = await page.evaluate(() => window.pixelCityStats)
    assert.ok(departing.festivalStage && departing.festivalWalkers && departing.festivalVehicles)
    assert.ok(departing.festivalGuests < festival.festivalGuests)
    assert.equal(departing.lanterns, 0)
    await pickHour(21.25)
    assert.equal(await page.evaluate(() => window.pixelCityStats.festivalStage), false)
    await pickHour(20.25)
    await page.fill('#date', '2026-11-25')
    assert.equal(await page.innerText('#clock'), 'Wed 20:15')
    await page.click('#share')
    const preview = new URL(await page.inputValue('#link'))
    assert.equal(preview.searchParams.get('date'), '2026-11-25')
    await page.click('#close')
    await page.fill('#date', '2026-11-26')
    assert.equal(await page.evaluate(() => pixelCityStats.lanterns), 0)
    await page.goto(preview.href)
    assert.ok((await ready()).lanterns > 500)
    await page.click('#time-toggle')
    await page.click('#now')
    assert.equal(await page.inputValue('#date'), '2026-12-25')
    assert.equal(await page.evaluate(() => pixelCityStats.festivalGuests), 0)
    await page.click('#time-toggle')

    await page.click('#events-toggle')
    await page.click('#songkran')
    const waterFight = await ready()
    assert.ok(renderers.has('water-fight'))
    assert.ok(waterFight.festivalWalkers >= 300 && waterFight.waterJets > 0)
    assert.equal(await page.inputValue('#pin'), '13.7589, 100.4973')
    await page.click('#time-toggle')
    assert.equal(await page.innerText('#clock'), 'Mon 15:00')
    assert.equal(await page.innerText('#festival-label'), 'Festival day')
    assert.equal(await page.locator('#festival-night option').count(), 3)
    await page.selectOption('#festival-night', '2026-04-15')
    assert.equal(await page.inputValue('#date'), '2026-04-15')
    await page.waitForFunction(() => pixelCityStats.waterJets > 0)
    await pickHour(22)
    assert.equal(await page.evaluate(() => pixelCityStats.waterJets), 0)
    assert.ok(await page.isHidden('#night-picker'))

    await page.click('#events-toggle')
    await page.click('#dragon-show')
    await ready()
    assert.ok(renderers.has('dragon-show'))
    await page.locator('#dragon[aria-pressed="true"]').waitFor()
    await page.click('#time-toggle')
    await pickHour(21.25)
    await page.locator('#dragon').waitFor({ state: 'hidden' })
    await pickHour(21)
    // Friday in Đà Nẵng is a show night even without the weekend override.
    await page.fill('#date', '2026-07-10')
    await page.locator('#dragon').waitFor()
    await page.click('#share')
    const dragonLink = await page.inputValue('#link')
    await page.goto(dragonLink)
    assert.equal((await ready()).builds, 0)
    await page.locator('#dragon').waitFor()
    await page.click('#time-toggle')
    await page.fill('#date', '2026-07-09')
    await page.locator('#dragon').waitFor({ state: 'hidden' })
    await page.click('#time-toggle')

    // Other countries use another map URL, defaulting to the OpenStreetMap Overpass API.
    await search('35.6762, 139.6503')
    const tokyoDefault = await ready()
    assert.equal(await page.innerText('#clock'), 'Fri 14:00')
    assert.equal(tokyoDefault.source, 'remote')
    assert.equal(tokyoDefault.mapSource, 'custom')
    assert.ok(defaultRequests.length > 0)
    assert.match(defaultRequests[0].url(), /[?&]data=/)
    assert.equal(defaultRequests[0].headers().cookie, undefined)
    assert.equal(defaultRequests[0].headers().referer, undefined)
    assert.doesNotMatch(await page.url(), /overpass-api\.de/)
    await page.waitForFunction(() => !document.querySelector('#endpoint-section').hidden)
    assert.equal(await page.inputValue('#endpoint'), 'https://overpass-api.de/api/interpreter')
    await page.click('#share')
    assert.doesNotMatch(await page.inputValue('#link'), /overpass-api\.de/)
    await page.click('#close')
    assert.deepEqual(providers, [])

    // Reject insecure URLs, credentials and fragments.
    await page.click('#place')
    await page.waitForFunction(() => !document.querySelector('#endpoint-section').hidden)
    for (const [value, message] of [
      ['http://map.test/interpreter', /HTTPS/],
      ['https://user:pass@map.test/interpreter', /username and password/],
      ['https://map.test/interpreter#frag', /fragment/],
    ]) {
      await page.fill('#endpoint', value)
      await page.click('#endpoint-save')
      await page.locator('#endpoint-error').filter({ hasText: message }).waitFor()
    }

    const firstCustom = []
    await context.route('https://map.test/interpreter?*', (route) => {
      firstCustom.push(route.request())
      return route.fulfill({
        path: 'tests/fixtures/mekong.json',
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
      })
    })
    await page.fill('#endpoint', 'https://map.test/interpreter')
    await page.click('#endpoint-save')
    const custom = await ready()
    assert.equal(custom.source, 'remote')
    assert.equal(custom.mapSource, 'custom')
    assert.ok(firstCustom.length > 0)
    assert.match(firstCustom[0].url(), /[?&]data=/)
    assert.equal(firstCustom[0].headers().cookie, undefined)
    assert.equal(firstCustom[0].headers().referer, undefined)
    assert.doesNotMatch(await page.url(), /map\.test/)
    await page.click('#share')
    assert.doesNotMatch(await page.inputValue('#link'), /map\.test/)
    await page.click('#close')

    // Changing the map URL at the same pin uses a new cache scope.
    const firstCount = firstCustom.length
    const secondCustom = []
    await context.route('https://map2.test/interpreter?*', (route) => {
      secondCustom.push(route.request())
      return route.fulfill({
        json: { elements: [] },
        headers: { 'access-control-allow-origin': '*' },
      })
    })
    await page.click('#place')
    await page.waitForFunction(() => !document.querySelector('#endpoint-section').hidden)
    await page.fill('#endpoint', 'https://map2.test/interpreter')
    await page.click('#endpoint-save')
    const changed = await ready()
    assert.equal(changed.mapSource, 'custom')
    assert.ok(changed.builds > 0, 'a new endpoint has its own cache scope')
    assert.ok(secondCustom.length > 0)
    assert.equal(firstCustom.length, firstCount, 'the old server gets no new requests')

    // Reset returns to the OpenStreetMap Overpass API and keeps the current scene.
    const secondCount = secondCustom.length
    await page.click('#place')
    await page.waitForFunction(() => !document.querySelector('#endpoint-section').hidden)
    await page.click('#endpoint-clear')
    assert.equal(await page.inputValue('#endpoint'), 'https://overpass-api.de/api/interpreter')
    assert.equal((await page.evaluate(() => window.pixelCityStats)).ready, true)
    const defaultCount = defaultRequests.length
    await page.fill('#pin', '35.68, 139.65')
    await page.press('#pin', 'Enter')
    const tokyoReset = await ready()
    assert.equal(tokyoReset.mapSource, 'custom')
    assert.equal(defaultRequests.length > defaultCount, true)
    assert.equal(secondCustom.length, secondCount, 'the old custom server gets no new requests')

    // A failed country lookup uses the default map URL and keeps the current scene.
    const beforeUnknown = defaultRequests.length
    await page.click('#place')
    await page.fill('#pin', '0, 0')
    await page.press('#pin', 'Enter')
    await ready()
    assert.equal(defaultRequests.length > beforeUnknown, true)
    assert.deepEqual(providers, [])
    await context.unroute('**/api/interpreter?*')
  }
  // Visit the preview, then join the live show on the last second in Hanoi.
  await page.click('#events-toggle')
  await page.click('#hanoi')
  const countdown = await ready()
  assert.equal(countdown.source, 'sample')
  assert.ok(renderers.has('lake-show'))
  assert.equal(countdown.fireworksSet, 0)
  assert.ok(await page.isVisible('#countdown'))
  assert.equal(await page.inputValue('#date'), '2026-12-31')
  await page.click('#time-toggle')
  assert.equal(await page.innerText('#festival-label'), 'Festival time')
  await page.selectOption('#festival-night', { label: 'Arrivals · 19:00' })
  const arriving = await page.evaluate(() => pixelCityStats)
  assert.ok(arriving.festivalGuests > 0 && arriving.festivalGuests < countdown.festivalGuests)
  assert.ok(arriving.festivalWalkers && arriving.festivalVehicles)
  assert.ok(await page.isHidden('#time-controls'))
  await page.click('#time-toggle')
  await page.selectOption('#festival-night', { label: 'Crowd view · 00:03' })
  await page.waitForFunction(() => pixelCityStats.fireworksSet === 1)
  const cheering = await page.evaluate(() => pixelCityStats)
  assert.equal(await page.innerText('#clock'), 'Fri 00:03')
  assert.ok(cheering.fireworksSet && cheering.festivalWalkers)
  assert.ok(cheering.festivalGuests < countdown.festivalGuests)
  await page.click('#time-toggle')
  await page.selectOption('#festival-night', { label: 'Departures · 00:11' })
  const departing = await page.evaluate(() => pixelCityStats)
  assert.equal(await page.inputValue('#date'), '2027-01-01')
  assert.equal(await page.innerText('#clock'), 'Fri 00:11')
  assert.ok(departing.festivalGuests < countdown.festivalGuests && departing.festivalWalkers)
  assert.ok(departing.festivalVehicles && !departing.fireworksSet)
  await page.click('#time-toggle')
  await context.clock.setFixedTime(new Date('2026-12-31T16:59:59Z'))
  await page.click('#now')
  await page.waitForFunction(() => document.querySelector('#countdown strong').textContent === '1')
  await context.clock.setFixedTime(new Date('2026-12-31T17:00:00Z'))
  await page.waitForFunction(() => pixelCityStats.fireworksSet === 1)
  assert.equal(await page.innerText('#countdown span'), 'Happy New Year!')
  assert.equal(await page.innerText('#countdown strong'), '2027')
  assert.equal(await page.inputValue('#date'), '2027-01-01')
  await pickHour(12)
  assert.ok(await page.isHidden('#countdown'))
  assert.equal(await page.evaluate(() => pixelCityStats.fireworksSet), 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.httpServer.closeAllConnections()
  await server.close()
}
