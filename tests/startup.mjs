import assert from 'node:assert/strict'
import { cpus, platform, arch } from 'node:os'
import { chromium } from 'playwright'
import { preview } from 'vite'

const runs = Number(process.env.RUNS ?? 3)
assert.ok(Number.isInteger(runs) && runs > 0, 'RUNS must be a positive integer')
const viewport = { width: 1180, height: 740 }
const server = await preview({ preview: { host: '127.0.0.1', port: 4183 } })
const url =
  server.resolvedUrls.local[0] + '?hour=12&day=workday&time=day&weather=clear&theme=classic'

async function measure(context, cached) {
  const page = await context.newPage()
  const maps = []
  // Context requests include the map worker. Routing would disable the HTTP cache.
  const record = (req) => {
    if (/\/(data|packs\.local|maps)\//.test(req.url())) maps.push(req.url())
  }
  context.on('request', record)
  await page.goto(url)
  await page.waitForFunction(() => window.pixelCityStats?.ready, null, { timeout: 60000 })
  const stats = await page.evaluate(() => window.pixelCityStats)
  context.off('request', record)
  await page.close()
  assert.equal(stats.source, 'sample')
  assert.equal(stats.builds, cached ? 0 : 16)
  assert.equal(maps.length, cached ? 0 : 1)
  assert.ok(stats.vehicles > 0)
  const {
    documentMs,
    pageMs,
    streetMs,
    trafficMs,
    builds,
    vehicles,
    walkers,
    buildings,
    segments,
  } = stats
  assert.ok(documentMs > 0 && pageMs >= documentMs && trafficMs >= streetMs && streetMs > 0)
  return {
    documentMs,
    pageMs,
    streetMs,
    trafficMs,
    navigationStreetMs: pageMs + streetMs,
    navigationTrafficMs: pageMs + trafficMs,
    builds,
    mapRequests: maps.length,
    vehicles,
    walkers,
    buildings,
    segments,
  }
}

function summarize(samples) {
  const result = {}
  for (const key of Object.keys(samples[0]).filter((k) => k.endsWith('Ms'))) {
    const values = samples.map((row) => row[key]).sort((a, b) => a - b)
    const mid = Math.floor(values.length / 2)
    result[key] = {
      median: values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2,
      slowest: values.at(-1),
    }
  }
  return { summary: result, samples }
}

let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'],
  })
  const cold = [],
    cached = []
  for (let i = 0; i < runs; i++) {
    const context = await browser.newContext({ viewport })
    cold.push(await measure(context, false))
    cached.push(await measure(context, true))
    await context.close()
  }
  console.log(
    JSON.stringify(
      {
        environment: {
          platform: platform(),
          arch: arch(),
          cpu: cpus()[0].model,
          chromium: browser.version(),
          viewport,
          network: 'localhost',
        },
        cold: summarize(cold),
        cached: summarize(cached),
      },
      (_, value) => (typeof value === 'number' ? Math.round(value * 10) / 10 : value),
      2,
    ),
  )
} finally {
  await browser?.close()
  server.httpServer.closeAllConnections()
  await server.close()
}
