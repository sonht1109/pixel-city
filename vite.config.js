import { existsSync, readFileSync } from 'node:fs'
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

export default defineConfig({
  define: { __PIXEL_PACKS__: JSON.stringify(packs) },
})
