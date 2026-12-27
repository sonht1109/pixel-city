import { honkMark } from './honks.js'
import { chatter, hasCompany } from './jokes.js'
import { raceLine } from './race.js'

/** Speech, taxi payments and horn marks in screen space above the canvas. */
export class Bubbles {
  constructor(root) {
    this.root = root
    this.shown = new Map()
  }

  clear() {
    this.root.replaceChildren()
    this.shown.clear()
  }

  show(owner, className) {
    let el = this.shown.get(owner)
    if (!el) {
      el = document.createElement('span')
      el.className = className
      this.root.append(el)
      this.shown.set(owner, el)
    }
    return el
  }

  update(view, sim, walkers) {
    const lines = []
    const owners = new Set()
    const position = (w) => walkers.position(w)
    const onScreen = (w) => view.project(position(w), 1).visible
    for (const party of walkers?.parties ?? []) {
      const line = chatter(party, sim.time)
      if (!line) continue
      // Do not start in the middle of a joke.
      if (!line.opening && !this.shown.has(party)) continue
      if (!hasCompany(line.speaker, party.members.filter(onScreen), position)) continue
      const at = view.project(position(line.speaker), 2.7)
      if (at.visible) lines.push({ owner: party, text: line.text, at })
    }
    const call = sim.race && raceLine(sim.race, sim.time)
    if (call) {
      const at = view.project(sim.position(call.owner), 2.8)
      // A racer can speak and honk at the same time.
      if (at.visible) lines.push({ owner: sim.race, text: call.text, at })
    }
    for (const v of sim.cars) {
      const stop = v.stops?.[0]
      const passenger = stop?.person
      if (passenger?.text) {
        const at = view.project(passenger, 2.7)
        // Leave room for the speech tail even when looking almost straight down.
        at.y -= 14
        if (passenger.payment != null) {
          const { x, y, z, angle } = sim.position(v)
          const forward = v.half * 0.4
          const driver = view.project(
            { x: x + forward * Math.cos(angle), y, z: z + forward * Math.sin(angle) },
            2,
          )
          if (driver.visible) {
            // Keep the goodbye above the entire arc so the bubble stays still.
            at.y = Math.min(at.y, driver.y - 70)
            const t = passenger.payment
            const rise = 18 + 30 * (1 - (1 - t) ** 2)
            const scale = Math.min(1, t * 8) + 0.18 * Math.sin(Math.min(1, t * 4) * Math.PI)
            const coin = this.show(stop, 'fare')
            owners.add(stop)
            coin.style.transform = `translate(${driver.x}px, ${driver.y - rise}px) scale(${scale})`
            coin.style.opacity = Math.min(1, (1 - t) * 4)
          }
        }
        if (at.visible) lines.push({ owner: passenger, text: passenger.text, at })
      }
      // The opening race honks are only 0.45 seconds apart.
      const age = (sim.time - v.honk) / (v.racer ? 0.45 : 0.75)
      if (!(age >= 0 && age < 1)) continue
      const at = honkMark(view, sim.position(v), v.half)
      if (!at) continue
      owners.add(v)
      const mark = this.show(v, 'honk')
      const size = (0.75 + 0.25 * age) * Math.min(1, Math.max(0.7, view.scale / 10))
      mark.style.transform = `translate(${at.x}px, ${at.y}px) rotate(${at.angle}rad) translateX(${2 + 4 * age}px) scale(${size})`
      mark.style.opacity = Math.min(1, (1 - age) * 3)
    }

    // Bubbles on screen stay first, so that they do not flicker.
    lines.sort((a, b) => this.shown.has(b.owner) - this.shown.has(a.owner))
    const visible = []
    for (const { owner, text, at } of lines) {
      const covers = (other) => Math.abs(at.x - other.x) < 200 && Math.abs(at.y - other.y) < 62
      if (visible.some(covers)) continue
      visible.push(at)
      owners.add(owner)
      const el = this.show(owner, 'bubble talk')
      if (el.textContent !== text) el.textContent = text
      el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`
      if (visible.length === 4) break
    }
    for (const [owner, el] of this.shown)
      if (!owners.has(owner)) {
        el.remove()
        this.shown.delete(owner)
      }
  }
}
