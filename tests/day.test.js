import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  activity,
  clockText,
  daylight,
  liveDay,
  localTime,
  pickDay,
  resolveDay,
  solarZone,
  sunHeight,
  timeZone,
} from '../src/day.js'

const hanoi = { lat: 21.028, lon: 105.852 }
const noon = Date.UTC(2026, 11, 25, 5)

test('a picked local date controls the weekday, holiday and seasonal light within this year', () => {
  const context = { zone: 'Asia/Ho_Chi_Minh', pin: hanoi, codes: ['VN'] }
  const at = (date, now = noon) => resolveDay({ ...liveDay, date }, context, now)
  const selected = at('2026-06-21')
  assert.equal(selected.clock, 'Sun 12:00')
  assert.equal(selected.weekend, true)
  assert.equal(selected.holiday, 'classic')
  assert.equal(selected.sunHeight, sunHeight(hanoi, Date.UTC(2026, 5, 21, 5)))
  assert.equal(at('2026-02-17').holiday, 'tet')
  for (const bad of ['2025-11-24', '2027-01-01', '2026-02-29', '2026-13-01', 'junk']) {
    assert.deepEqual(at(bad), at(undefined))
  }
  assert.ok(at('2024-02-29', Date.UTC(2023, 11, 31, 17)).picked)
  assert.equal(at('2026-06-21', Date.UTC(2026, 11, 31, 17)).date, '2027-01-01')
  const ny = { zone: 'America/New_York', pin: { lat: 40.71, lon: -74 } }
  const day = resolveDay({ ...liveDay, date: '2026-07-02', hour: 12 }, ny, noon)
  assert.equal(day.sunHeight, sunHeight(ny.pin, Date.UTC(2026, 6, 2, 16)))
})

test('the clock follows the time zone and the weekend of the pin', async () => {
  for (const [lat, lon, codes, zone] of [
    [21.028, 105.852, ['VN', '035'], 'Asia/Ho_Chi_Minh'],
    [16.71, 98.57, ['TH'], 'Asia/Bangkok'], // Next to the border with Myanmar
    [35.68, 139.65, ['JP'], 'Asia/Tokyo'],
    [40.76, -73.98, ['US'], 'America/New_York'],
  ])
    assert.equal(await timeZone({ lat, lon }, codes), zone)
  assert.deepEqual([-74, 0, 106].map(solarZone), ['Etc/GMT+5', 'Etc/GMT', 'Etc/GMT-7'])

  const friday = localTime('Asia/Ho_Chi_Minh', noon + 15 * 60_000)
  assert.deepEqual(friday, { weekday: 'Fri', hour: 12.25, weekend: false, holiday: 'christmas' })
  assert.equal(localTime('Asia/Ho_Chi_Minh', noon + 864e5).weekend, true)
  assert.equal(localTime('America/New_York', noon).hour, 0)
  assert.deepEqual([0, 8.25, 23.75].map(clockText), ['00:00', '08:15', '23:45'])
})

test('light follows the height of the sun at the picked hour', () => {
  assert.ok(Math.abs(sunHeight(hanoi, noon) - 45.5) < 1)
  assert.ok(Math.abs(sunHeight({ lat: 0, lon: 0 }, Date.UTC(2026, 2, 20, 12)) - 88) < 1)
  const context = { zone: 'Asia/Ho_Chi_Minh', pin: hanoi, codes: ['VN'] }
  const at = (hour) => resolveDay({ hour, type: 'auto' }, context, noon)
  assert.deepEqual(
    [2, 6.5, 8, 17.25, 20].map((hour) => at(hour).light),
    ['night', 'dusk', 'day', 'dusk', 'night'],
  )
  assert.equal(at(6.5).sunHeight, sunHeight(hanoi, noon - 5.5 * 3_600_000))
  assert.ok(at(8).sunHeight < at('auto').sunHeight)
  assert.ok(at(17.25).sunHeight > at(17.5).sunHeight)
  // The sun stays up all night in the far north in June.
  assert.equal(daylight({ lat: 78, lon: 15 }, Date.UTC(2026, 5, 21, 23)), 'day')
})

test('traffic and crowds peak at the commute, rest at night and shift at the weekend', () => {
  const levelsAt = (hour, weekend = false) => activity(hour, weekend)
  for (const peak of [8, 9, 10, 16, 17, 18])
    for (const quiet of [0, 3, 5, 14, 23]) {
      assert.ok(levelsAt(peak).traffic > levelsAt(quiet).traffic)
      assert.ok(levelsAt(peak).crowd > levelsAt(quiet).crowd)
    }
  assert.ok(levelsAt(9, true).traffic < levelsAt(9).traffic)
  for (const weekend of [false, true])
    for (let hour = 0; hour < 24; hour += 0.25) {
      const { traffic, crowd, name } = levelsAt(hour, weekend)
      assert.ok(traffic > 0 && traffic <= 100 && crowd > 0 && crowd <= 1 && name)
    }
})

test('a picked day overrides the clock and bad links fall back to it', () => {
  const read = (params) => pickDay((key) => params[key] ?? null)
  assert.deepEqual(read({}), liveDay)
  assert.deepEqual(read({ hour: '24', day: 'someday' }), liveDay)
  assert.deepEqual(read({ hour: '-1' }), liveDay)
  assert.deepEqual(read({ hour: '0', day: 'weekend' }), { hour: 0, type: 'weekend' })

  const context = { zone: 'Asia/Ho_Chi_Minh', pin: hanoi, codes: ['VN'] }
  const live = resolveDay(liveDay, context, noon)
  assert.equal(live.clock, 'Fri 12:00')
  assert.equal(live.name, 'Lunch break')
  const picked = resolveDay({ hour: 17, type: 'weekend' }, context, noon)
  assert.equal(picked.clock, '17:00')
  assert.equal(picked.name, 'Weekend')
})

test('automatic holidays follow midnight at the pin even with a fixed hour and weekday', () => {
  const at = (iso, zone = 'Asia/Ho_Chi_Minh') =>
    resolveDay({ hour: 10, type: 'weekend' }, { zone, pin: hanoi, codes: ['VN'] }, Date.parse(iso))
      .holiday
  assert.equal(at('2026-12-14T16:59Z'), 'classic')
  assert.equal(at('2026-12-14T17:00Z'), 'christmas')
  assert.equal(at('2026-12-26T17:00Z'), 'new-year')
  assert.equal(at('2026-12-26T17:00Z', 'America/New_York'), 'christmas')
  assert.equal(at('2027-01-03T16:59Z'), 'new-year')
  assert.equal(at('2027-01-03T17:00Z'), 'classic')

  // 2030 has a different lunar new year under UTC+8. Vietnam's Tết is February 2.
  for (const first of ['2025-01-29', '2026-02-17', '2027-02-06', '2030-02-02', '2034-02-19']) {
    const start = Date.parse(first) - 7 * 3600000
    const offset = (days) => at(new Date(start + days * 864e5).toISOString())
    assert.equal(offset(-2), 'classic')
    assert.equal(offset(-1), 'tet')
    assert.equal(offset(0), 'tet')
    assert.equal(offset(6), 'tet')
    assert.equal(offset(7), 'classic')
  }
})
