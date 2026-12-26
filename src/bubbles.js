import { chatter } from './jokes.js'
import { BIKE, BUS } from './vehicles.js'

const honkTime = 0.9
const limits = { talk: 4, honk: 5 }
const honks = { bike: 'Beep beep!', car: 'Honk!', bus: 'HOOONK!' }

export function honkText({ kind, mix }) {
  const words = mix?.honks ?? honks
  return kind === BIKE ? words.bike : kind === BUS ? words.bus : words.car
}

/** Text over students and vehicles, in screen space above the canvas. */
export class Bubbles {
  constructor(root) {
    this.root = root
    this.shown = new Map()
  }

  clear() {
    this.root.replaceChildren()
    this.shown.clear()
  }

  update(view, sim, walkers) {
    const lines = []
    for (const party of walkers?.parties ?? []) {
      const line = chatter(party, sim.time)
      if (!line) continue
      // Do not start in the middle of a joke.
      if (!line.opening && !this.shown.has(party)) continue
      const at = view.project(walkers.position(line.speaker), 2.7)
      if (at.visible) lines.push({ owner: party, type: 'talk', text: line.text, at })
    }
    for (const v of sim.cars) {
      if (!(sim.time - v.honk < honkTime)) continue
      const at = view.project(sim.position(v), v.kind === BUS ? 4 : 2.8)
      if (at.visible) lines.push({ owner: v, type: 'honk', text: honkText(v), at })
    }

    // Bubbles on screen stay first, so that they do not flicker.
    lines.sort((a, b) => this.shown.has(b.owner) - this.shown.has(a.owner))
    const count = { talk: 0, honk: 0 }
    const visible = []
    for (const line of lines) {
      const { type, at } = line
      const covers = (other) =>
        Math.abs(at.x - other.at.x) < (type === 'talk' ? 200 : 80) &&
        Math.abs(at.y - other.at.y) < (type === 'talk' ? 62 : 26)
      if (count[type] >= limits[type] || visible.some(covers)) continue
      count[type]++
      visible.push(line)
    }
    const owners = new Set(visible.map(({ owner }) => owner))
    for (const [owner, el] of this.shown)
      if (!owners.has(owner)) {
        el.remove()
        this.shown.delete(owner)
      }
    for (const { owner, type, text, at } of visible) {
      let el = this.shown.get(owner)
      if (!el) {
        el = document.createElement('p')
        el.className = 'bubble ' + type
        this.root.append(el)
        this.shown.set(owner, el)
      }
      if (el.textContent !== text) el.textContent = text
      el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`
    }
  }
}
