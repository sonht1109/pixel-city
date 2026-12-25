import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { samples } from './src/map.js'

// Only advertise complete optional packs. The extractor writes the index last.
const packs = samples.flatMap(({ id }) => {
  const file = new URL(`./public/packs.local/${id}/index.json`, import.meta.url)
  return existsSync(file) ? [JSON.parse(readFileSync(file, 'utf8'))] : []
})

export default defineConfig({
  define: { __PIXEL_PACKS__: JSON.stringify(packs) },
})
