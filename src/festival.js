import * as T from 'three'
import { skins } from './palette.js'
import { FestivalTrips } from './festival-trips.js'
import { maxBoxes, pedestrian, vehicle } from './models.js'

// Self-lit voxel faces keep their relief after sunset.
export function voxel(paper = false) {
  const g = new T.BoxGeometry()
  const { normal, position } = g.attributes
  const colors = []
  for (let i = 0; i < normal.count; i++) {
    const shade = normal.getY(i) > 0 ? 1 : normal.getX(i) ? 0.78 : 0.55
    const bottom = position.getY(i) < 0
    const color = paper ? (bottom ? 0xffffad : 0xff701b) : 0xffffff
    colors.push(...new T.Color(color).multiplyScalar(shade).toArray())
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g
}

export function solid(geometry, count) {
  return new T.InstancedMesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false,
      fog: false,
    }),
    count,
  )
}

export const shirts = [0xffdba2, 0xf26651, 0x65bdb2, 0xf0a12a, 0x6787bf, 0xc36491, 0xfff2d1]

// Keep a guest's models and travel record together so stepping through time
// swaps the walker for the same person at their place in the crowd.
export function audienceBuilder(boxes, random) {
  const pick = (a) => a[Math.floor(random() * a.length)]
  const guests = []
  function add(x, z, present, lift = 0) {
    const skin = pick(skins),
      shirt = pick(shirts)
    const h = 0.88 + random() * 0.25
    const raised = random() < 0.35
    if (!present) return
    const first = boxes.length
    const box = (x, y, ...rest) => boxes.push([x, y + lift, ...rest])
    box(x, 0.24, z, 1.12, 0.05, 0.89, 0x342331)
    for (const s of [-1, 1]) {
      box(x + 0.17 * s, 0.55, z, 0.25, 0.68, 0.3, 0x28253e)
      box(x + 0.42 * s, raised ? 1.66 : 1.2, z, 0.2, 0.69, 0.26, skin)
    }
    box(x, 0.83 + 0.37 * h, z, 0.7, 0.79 * h, 0.51, shirt)
    box(x, 0.83 + 1.02 * h, z, 0.63, 0.61, 0.63, skin)
    box(x, 0.83 + 1.29 * h, z, 0.7, 0.29, 0.7, 0x2d1d2a)
    guests.push({ x, z, skin: skins.indexOf(skin), first, limit: boxes.length })
  }
  return { guests, add }
}

export class FestivalScene {
  constructor(boxes, capacity) {
    this.scale = new T.Vector3()
    this.group = new T.Group()
    this.vehicles = []
    // The walking models share the audience's warm, self-lit shading.
    this.people = solid(voxel(), capacity)
    this.people.frustumCulled = false
    this.people.count = 0
    const field = (this.field = solid(voxel(), boxes.length))
    const m = (this.matrix = new T.Matrix4())
    const tint = new T.Color()
    boxes.forEach(([x, y, z, w, h, d, color, angle = 0], i) => {
      field.setMatrixAt(
        i,
        m
          .makeRotationY(-angle)
          .scale(this.scale.set(w, h, d))
          .setPosition(x, y, z),
      )
      field.setColorAt(i, tint.setHex(color))
    })
    this.group.add(field)
  }

  drawGuests(beginModel, place, parts, clothing) {
    if (!this.group.visible) return
    const { group } = this
    const rotation = group.rotation.y
    const c = Math.cos(rotation),
      s = Math.sin(rotation)
    const local = (actor, margin) =>
      beginModel(
        {
          x: group.position.x + c * actor.x + s * actor.z,
          z: group.position.z + c * actor.z - s * actor.x,
          y: actor.y,
          angle: actor.angle - rotation,
        },
        margin,
      )
    for (const v of this.vehicles) if (local(v, 12)) vehicle(parts, v, clothing)
    const guestParts = { ...parts, box: place(this.people) }
    for (const w of this.walkers)
      if (local(w, this.margin ?? 4)) pedestrian(guestParts, w, clothing, this.hold)
  }

  dispose() {
    this.group.removeFromParent()
    this.people.removeFromParent()
    for (const mesh of [...this.group.children, this.people]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose()
    }
  }
}

export class Festival extends FestivalScene {
  constructor(boxes, guests, density, traffic, circuit) {
    const trips = new FestivalTrips(guests, density, traffic, circuit)
    // The whole seated crowd can be on foot together after the finale.
    const capacity = trips.circuit.finale == null ? 320 : Math.max(320, guests.length)
    super(boxes, maxBoxes.walker * capacity)
    this.trips = trips
    this.walkers = this.trips.walkers
    this.vehicles = this.trips.vehicles
    const { field } = this
    // Only touch the boxes whose occupants just arrived or left. Walking
    // guests use the city's animated pedestrian models until they settle.
    const poses = field.instanceMatrix.array.slice()
    const hidden = new T.Matrix4().makeScale(0, 0, 0)
    this.setStanding = ({ first, limit }, visible) => {
      const buffer = field.instanceMatrix
      if (visible) buffer.array.set(poses.subarray(first * 16, limit * 16), first * 16)
      else for (let i = first; i < limit; i++) field.setMatrixAt(i, hidden)
      buffer.needsUpdate = true
    }
  }

  seek(hour) {
    this.hour = hour
    this.start = null
    this.play(hour * 3600)
  }

  updateAttendance(seconds) {
    this.trips.update(seconds, this.setStanding)
    this.guests = this.trips.present
    this.group.visible = !this.trips.finished
  }

  play(seconds) {
    this.updateAttendance(seconds)
    this.phase = this.phaseAt(seconds / 3600)
  }

  update(time) {
    if (this.trips.finished) return
    this.start ??= time
    this.play(this.hour * 3600 + (time - this.start))
  }
}
