import { test } from 'node:test'
import assert from 'node:assert/strict'
import { honkText } from '../src/bubbles.js'
import { chatter, jokes } from '../src/jokes.js'
import { mixFor } from '../src/regions.js'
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
})

test('jokes are unique and short enough for a bubble', () => {
  assert.ok(jokes.length >= 60)
  assert.equal(new Set(jokes.map(([ask]) => ask)).size, jokes.length)
  for (const lines of jokes) {
    assert.equal(lines.length, 2)
    for (const line of lines) assert.ok(line.length > 3 && line.length <= 60, line)
  }
})

test('horns sound like the vehicle and the country', () => {
  const words = (code) => [BIKE, CAR, BUS].map((kind) => honkText({ kind, mix: mixFor([code]) }))
  assert.deepEqual(words('VN'), ['Bíp bíp!', 'Tin tin!', 'Píiiip!'])
  assert.equal(new Set(words('FR')).size, 3)
})
