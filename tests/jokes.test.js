import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawings, honkLine, honks } from '../src/honks.js'
import { chatter, hasCompany, jokes } from '../src/jokes.js'
import { BIKE, BUS, CAR } from '../src/vehicles.js'

test('a group tells one joke at a time and visits every joke before a repeat', () => {
  const party = { members: ['An', 'Binh', 'Chi'], talk: 12.5 }
  const told = [],
    speakers = new Set()
  let last = null
  for (let time = 0; time < 17 * jokes.length; time += 0.5) {
    const line = chatter(party, time)
    if (line?.opening && !last?.opening) told.push([line.text])
    if (line && last?.opening && !line.opening) told.at(-1).push(line.text)
    if (line) speakers.add(line.speaker)
    last = line
  }
  const complete = told.filter((joke) => joke.length === 2)
  assert.ok(complete.length >= jokes.length - 1)
  const known = new Set(jokes.map((joke) => joke.join('|')))
  assert.ok(complete.every((joke) => known.has(joke.join('|'))))
  assert.ok(new Set(complete.map(([ask]) => ask)).size >= jokes.length - 1)
  assert.equal(speakers.size, 3)
  assert.equal(chatter({ members: ['An'], talk: 0 }, 1), null, 'nobody jokes alone')
  const spots = { An: { x: 0, z: 0 }, Binh: { x: 0.1, z: 0.2 }, Chi: { x: 0.8, z: 0 } }
  const company = (...members) => hasCompany('An', members, (name) => spots[name])
  assert.ok(!company('An'))
  assert.ok(!company('An', 'Binh'), 'two people at one spot look like one')
  assert.ok(company('An', 'Binh', 'Chi'))
})

test('jokes are unique and short enough for a bubble', () => {
  assert.ok(jokes.length >= 60)
  assert.equal(new Set(jokes.map(([ask]) => ask)).size, jokes.length)
  for (const lines of jokes) {
    assert.equal(lines.length, 2)
    for (const line of lines) assert.ok(line.length > 3 && line.length <= 60, line)
  }
})

test('a honk shows short English words, a drawing or both', () => {
  const lines = Object.values(honks).flat()
  for (const [text, drawing] of lines) {
    assert.match(text, /^[\x20-\x7e’]{4,40}$/)
    assert.ok(!drawing || drawings[drawing], text)
  }
  for (const rows of Object.values(drawings)) {
    assert.ok(rows.every((row) => row.length === rows[0].length))
    assert.match(rows.join(''), /^[.kwrogb]+$/)
  }
  const seen = new Set()
  for (const kind of [BIKE, CAR, BUS])
    for (let style = 0; style < 100; style++) {
      const v = { kind, style: style * 7919, honk: 12.35 }
      const line = honkLine(v)
      assert.deepEqual(honkLine(v), line)
      assert.ok(line.text || line.drawing)
      seen.add(!!line.text + '|' + !!line.drawing)
    }
  assert.equal(seen.size, 3)
})
