import assert from 'node:assert/strict'
import test from 'node:test'
import { LakeShow } from '../src/lake-show.js'
import { LanternFestival } from '../src/lanterns.js'
import { leaveSeatAt } from '../src/festival-trips.js'
import { maxBoxes } from '../src/models.js'

for (const [name, create] of [
  ['Hanoi', (traffic) => new LakeShow({ x: 0, z: 0, year: 2027, hour: 24 }, 1, traffic)],
  ['Yi Peng', (traffic) => new LanternFestival({ x: 0, z: 0, hour: 20.75 }, 1, null, traffic)],
]) {
  test(`${name} shuttles share 20 seats across stops and walkers bypass the queue`, () => {
    for (const traffic of [0.5, 0.75, 1]) {
      const show = create(traffic)
      const { guests, calls, circuit } = show.trips
      const riders = [...guests, ...calls.flatMap((call) => call.market)]
      const boardings = new Map()
      for (const rider of riders) {
        if (rider.busIndex == null) continue
        const bus = calls[rider.busIndex]
        assert.ok(bus.bus)
        boardings.set(bus, (boardings.get(bus) ?? 0) + 1)
      }
      assert.equal(Math.max(...boardings.values()), 20)
      for (const bus of calls.filter((call) => call.bus)) {
        assert.ok(bus.seats.every((free) => free >= 0 && free <= 20))
        assert.equal(20 - bus.seats.at(-1), boardings.get(bus) ?? 0)
      }

      const onFoot = guests.filter((guest) => guest.home)
      assert.ok(onFoot.length && onFoot.length < guests.length)
      assert.ok(onFoot.every((g) => g.busIndex == null && leaveSeatAt(g) >= circuit.finale))
      show.play(circuit.finale + circuit.walkWindow, false)
      assert.ok(show.walkers.length > guests.length / 3)
      assert.ok(show.people.instanceMatrix.count >= show.walkers.length * maxBoxes.walker)
      for (const side of [-1, 1]) {
        const guest = onFoot.find((g) => Math.sign(g.seat.x) === side)
        show.play(guest.end - 1, false)
        assert.ok(show.walkers.includes(guest) && !guest.wait)
        const { x, z } = guest
        show.play(guest.end - 0.001, false)
        assert.ok(Math.hypot(guest.x - x, guest.z - z) > 1.9)
        assert.ok(Math.abs(guest.x) > Math.abs(guest.route.segments[0].x))
        show.play(guest.end, false)
        assert.ok(!show.walkers.includes(guest))
        show.play(guest.end - 1, false)
        assert.deepEqual([guest.x, guest.z], [x, z])
      }
      show.dispose()
    }
  })
}
