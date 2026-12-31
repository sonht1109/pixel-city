import { existsSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { packSample } from './src/sample.js'
import { defineConfig } from 'vite'

const cities = [
  { id: 'hanoi', name: 'Hanoi, Vietnam', left: false, regionCodes: ['VN', '035'] },
  { id: 'bangkok', name: 'Bangkok, Thailand', left: true, regionCodes: ['TH', '035'] },
]

// Only advertise complete optional packs. The extractor writes the index last.
const packs = cities.flatMap((city) => {
  const file = new URL(`./public/packs.local/${city.id}/index.json`, import.meta.url)
  return existsSync(file) ? [{ ...city, ...JSON.parse(readFileSync(file, 'utf8')) }] : []
})

// Give the local preview the same security headers as the live site.
const [, siteHeaders] = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8').match(
  /^\/\*\n((?: +.+\n)+)/m,
)
const headers = Object.fromEntries(
  siteHeaders
    .trim()
    .split('\n')
    .map((line) => line.trim().split(/: (.*)/, 2)),
)

export default defineConfig({
  preview: { headers },
  plugins: [
    {
      name: 'compressed-sample',
      apply: 'build',
      generateBundle() {
        const file = new URL('./public/data/hoan-kiem.json', import.meta.url)
        const sample = packSample(JSON.parse(readFileSync(file, 'utf8')))
        this.emitFile({
          type: 'asset',
          fileName: 'data/hoan-kiem.v1.json.gz',
          source: gzipSync(JSON.stringify(sample), { level: 9 }),
        })
      },
    },
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
  define: { __PIXEL_PACKS__: JSON.stringify(packs) },
})
