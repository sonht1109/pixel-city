import { BIKE, BUS } from './vehicles.js'

// Two tones in hertz, the length of one beep in seconds, and the number of beeps.
const horns = {
  bike: { tones: [830, 1040], length: 0.09, beeps: 2 },
  car: { tones: [415, 523], length: 0.28, beeps: 1 },
  bus: { tones: [208, 262], length: 0.55, beeps: 1 },
}
const loudest = 0.05

/** Horn sounds without audio files. Browsers allow sound only after a click. */
export class Horns {
  constructor() {
    this.on = false
    this.heard = 0
    this.free = 0
  }

  set(on) {
    this.on = on
    if (on) this.context ??= new AudioContext()
    this.context?.[on ? 'resume' : 'suspend']()
  }

  update(view, sim) {
    const from = this.heard
    this.heard = sim.time
    if (!this.on) return
    for (const v of sim.cars) {
      if (!(v.honk > from) || this.context.currentTime < this.free) continue
      if (view.project(sim.position(v), 0).visible) this.play(v, view.cam.zoom)
    }
  }

  play({ kind, style }, zoom) {
    const { context } = this
    const { tones, length, beeps } =
      kind === BIKE ? horns.bike : kind === BUS ? horns.bus : horns.car
    const pitch = 0.94 + (style % 13) / 100
    const start = context.currentTime
    this.free = start + 0.12
    const volume = context.createGain()
    volume.gain.value = 0
    volume.connect(context.destination)
    const end = start + beeps * length * 1.6
    for (let i = 0; i < beeps; i++) {
      const at = start + i * length * 1.6
      volume.gain.setTargetAtTime(loudest * Math.min(1, zoom / 2), at, 0.008)
      volume.gain.setTargetAtTime(0, at + length, 0.02)
    }
    for (const tone of tones) {
      const oscillator = context.createOscillator()
      oscillator.type = 'square'
      oscillator.frequency.value = tone * pitch
      oscillator.connect(volume)
      oscillator.start(start)
      oscillator.stop(end + 0.2)
      oscillator.onended = () => volume.disconnect()
    }
  }
}
