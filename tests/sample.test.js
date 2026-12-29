import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { decodeGzip } from '../src/provider.js'
import { packSample, unpackSample } from '../src/sample.js'

test('the compact sample preserves every node, tag, way, ring and turn', async () => {
  const raw = readFileSync('public/data/hoan-kiem.json')
  const sample = JSON.parse(raw)
  const packed = JSON.stringify(packSample(sample))
  const bytes = gzipSync(packed, { level: 9 })
  assert.ok(bytes.length < gzipSync(raw).length * 0.65)
  // Some servers set Content-Encoding and the browser decompresses for us.
  for (const body of [bytes, Buffer.from(packed)]) {
    const result = unpackSample(await decodeGzip(body))
    assert.deepEqual(result, sample)
    assert.deepEqual(Object.keys(result.nodes), Object.keys(sample.nodes))
  }
})
