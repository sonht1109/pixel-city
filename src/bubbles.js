import { drawingSvg, honkLine } from './honks.js'
import { chatter, hasCompany } from './jokes.js'
import { raceLine } from './race.js'
import { BUS } from './vehicles.js'

const honkTime = 3
const limits = { talk: 4, honk: 2 }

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
    const position = (w) => walkers.position(w)
    const onScreen = (w) => view.project(position(w), 1).visible
    for (const party of walkers?.parties ?? []) {
      const line = chatter(party, sim.time)
      if (!line) continue
      // Do not start in the middle of a joke.
      if (!line.opening && !this.shown.has(party)) continue
      if (!hasCompany(line.speaker, party.members.filter(onScreen), position)) continue
      const at = view.project(position(line.speaker), 2.7)
      if (at.visible) lines.push({ owner: party, type: 'talk', text: line.text, at })
    }
    const call = sim.race && raceLine(sim.race, sim.time)
    if (call) {
      const at = view.project(sim.position(call.owner), 2.8)
      if (at.visible) lines.push({ ...call, at })
    }
    for (const v of sim.cars) {
      if (v.inRace) continue
      const passenger = v.stops?.[0]?.person
      if (passenger?.text) {
        const at = view.project(passenger, 2.7)
        if (at.visible) lines.push({ owner: passenger, type: 'talk', text: passenger.text, at })
      }
      if (!(sim.time - v.honk < honkTime)) continue
      const at = view.project(sim.position(v), v.kind === BUS ? 4 : 2.8)
      if (at.visible) lines.push({ owner: v, type: 'honk', ...honkLine(v), at })
    }

    // Bubbles on screen stay first, so that they do not flicker.
    lines.sort((a, b) => this.shown.has(b.owner) - this.shown.has(a.owner))
    const count = { talk: 0, honk: 0 }
    const visible = []
    for (const line of lines) {
      const { type, at } = line
      const covers = (other) =>
        Math.abs(at.x - other.at.x) < 200 && Math.abs(at.y - other.at.y) < 62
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
    for (const { owner, type, text = '', drawing = '', at } of visible) {
      let el = this.shown.get(owner)
      if (!el) {
        el = document.createElement('p')
        el.className = 'bubble ' + type
        this.root.append(el)
        this.shown.set(owner, el)
      }
      const content = text + '|' + drawing
      if (el.dataset.content !== content) {
        el.dataset.content = content
        el.textContent = text
        if (drawing) el.insertAdjacentHTML('afterbegin', drawingSvg(drawing))
      }
      el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`
    }
  }
}
