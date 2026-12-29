import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'

async function bundle(plugins = []) {
  const { output } = await build({ logLevel: 'error', build: { write: false }, plugins })
  const entry = output.find((file) => file.isEntry)
  const three = output.find((file) => file.name === 'three')
  assert.ok(entry && three, 'expected separate app and Three.js chunks')
  return { output, entry, three }
}

const { output, entry, three } = await bundle()
const changed = await bundle([
  {
    name: 'app-only-change',
    transform(code, id) {
      if (id.endsWith('/src/main.js')) return code + '\nwindow.pixelCityBuildProbe = true'
    },
  },
])
assert.notEqual(changed.entry.fileName, entry.fileName)
assert.equal(changed.three.fileName, three.fileName, 'an app edit changed the Three.js URL')
assert.equal(changed.three.code, three.code)

// Count all static imports once. Dynamic imports and the worker are separate.
const initial = new Set([entry.fileName])
for (const name of initial) {
  const chunk = output.find((file) => file.fileName === name)
  for (const dependency of chunk.imports) initial.add(dependency)
  for (const id of chunk.moduleIds)
    assert.doesNotMatch(
      id,
      /\/(grandstand|lanterns|festival|festival-trips|dragon-show|water-fight)\.js$/,
    )
}
assert.ok(initial.has(three.fileName))
const files = {}
let initialJsGzip = 0
for (const { fileName, code, source } of output) {
  if (!/\.(js|css|html|gz)$/.test(fileName)) continue
  const body = code ?? source
  const bytes = Buffer.byteLength(body)
  const gzip = fileName.endsWith('.gz') ? bytes : gzipSync(body).length
  files[fileName] = { bytes, gzip }
  if (initial.has(fileName)) initialJsGzip += gzip
}
console.log(JSON.stringify({ initialJsGzip, stableThreeUrl: three.fileName, files }, null, 2))
