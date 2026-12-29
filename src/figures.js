import { cream, ink, shade, sides, skins } from './palette.js'
import { dress, worn } from './wardrobe.js'

// Clothes hang from the hip of a walker who faces +X. Any top, bottom, hair and
// hat can be combined, so each part stays inside its own band of height.
const bottoms = {
  trousers() {},
  shorts({ limb, hip, swing }, c) {
    for (const s of sides) limb(hip, s * 0.15, swing(s), 0.13, 0.3, 0.32, 0.27, c)
  },
  wide({ limb, hip, swing }, c) {
    for (const s of sides) limb(hip, s * 0.16, swing(s) * 0.8, 0.3, 0.36, 0.58, 0.3, c)
  },
  skirt({ box, hip, sway }, c) {
    box(0, hip + 0.02, 0.48, 0.16, 0.6, shade(c, 0.8))
    box(sway * 0.04, hip - 0.15, 0.66, 0.24, 0.82, c)
  },
  pencil({ box, hip }, c) {
    box(0, hip - 0.14, 0.48, 0.46, 0.6, c)
  },
  midi({ box, hip, sway }, c) {
    box(0, hip + 0.02, 0.46, 0.18, 0.56, c)
    box(sway * 0.03, hip - 0.17, 0.6, 0.22, 0.72, c)
    box(sway * 0.06, hip - 0.38, 0.74, 0.22, 0.88, c)
  },
  // Two loose panels over wide silk trousers.
  aodai({ box, limb, hip, swing, sway }, c) {
    for (const s of sides) limb(hip, s * 0.16, swing(s) * 0.7, 0.3, 0.34, 0.58, 0.29, cream)
    box(0.27, hip - 0.22, 0.07, 0.74, 0.5, c, 0, 0.12 + sway * 0.1)
    box(-0.27, hip - 0.22, 0.07, 0.74, 0.5, c, 0, -0.16 + sway * 0.1)
  },
}

const hairs = {
  fade({ box, hip }, c) {
    box(-0.27, hip + 1.02, 0.12, 0.2, 0.6, c)
    box(0.12, hip + 1.36, 0.46, 0.16, 0.58, c)
  },
  short({ box, hip }, c) {
    box(-0.25, hip + 0.98, 0.23, 0.4, 0.66, c)
  },
  bob({ box, hip }, c) {
    box(-0.2, hip + 0.9, 0.36, 0.56, 0.74, c)
  },
  long({ box, hip }, c) {
    box(-0.25, hip + 0.78, 0.25, 0.92, 0.68, c)
    for (const s of sides) box(0.1, hip + 0.82, 0.18, 0.62, 0.09, c, s * 0.33)
  },
  pony({ box, hip }, c, tie) {
    box(-0.25, hip + 1, 0.23, 0.4, 0.66, c)
    box(-0.38, hip + 1.36, 0.2, 0.2, 0.28, tie)
    box(-0.56, hip + 1.1, 0.24, 0.8, 0.3, c, 0, -0.25)
  },
  bun({ box, hip }, c) {
    box(-0.25, hip + 0.98, 0.23, 0.4, 0.66, c)
    box(-0.12, hip + 1.44, 0.36, 0.32, 0.38, c)
  },
  twin({ box, hip }, c, tie) {
    box(-0.25, hip + 0.98, 0.23, 0.4, 0.66, c)
    for (const s of sides) {
      box(-0.1, hip + 1.08, 0.16, 0.14, 0.12, tie, s * 0.38)
      box(-0.12, hip + 0.76, 0.2, 0.58, 0.17, c, s * 0.42)
    }
  },
}

// Each cut returns its sleeve color and thickness. A null sleeve leaves the arm
// bare, and no thickness hides it.
const cuts = {
  tee({ box, hip }, c) {
    box(0, hip + 0.29, 0.42, 0.66, 0.54, c)
    return [c, 0.18, true]
  },
  blouse({ box, hip }, c) {
    box(0, hip + 0.29, 0.42, 0.66, 0.54, c)
    box(0.22, hip + 0.5, 0.05, 0.22, 0.22, 0xf04b41)
    return [c, 0.18]
  },
  crop({ box, hip }, c) {
    box(0, hip + 0.2, 0.4, 0.5, 0.5, cream)
    box(-0.02, hip + 0.4, 0.5, 0.42, 0.64, c)
    return [c, 0.2]
  },
  tunic({ box, hip }, c) {
    box(0, hip + 0.29, 0.42, 0.66, 0.52, c)
    box(0, hip + 0.61, 0.36, 0.1, 0.4, c)
    return [c, 0.17]
  },
  classic({ box, hip }, c) {
    box(0, hip + 0.23, 0.54, 0.8, 0.68, c)
    box(0, hip - 0.1, 0.59, 0.19, 0.74, c)
    box(0.28, hip + 0.24, 0.03, 0.54, 0.05, ink)
    return [c, 0.18]
  },
  // Fat quilted rolls with darker seams between them.
  puffer({ box, hip }, c) {
    box(0, hip + 0.26, 0.56, 0.74, 0.7, shade(c, 0.6))
    for (const i of [0, 1, 2]) box(0, hip + 0.03 + i * 0.25, 0.7, 0.19, 0.84, c)
    box(0, hip + 0.68, 0.52, 0.14, 0.6, shade(c, 0.8))
    return [c, 0.25]
  },
  trench({ box, hip, sway }, c) {
    box(0, hip + 0.32, 0.52, 0.62, 0.66, c)
    box(sway * 0.03, hip - 0.18, 0.64, 0.46, 0.8, c)
    box(0, hip + 0.05, 0.58, 0.11, 0.72, shade(c, 0.5))
    for (const s of sides) box(0.27, hip + 0.48, 0.05, 0.28, 0.15, shade(c, 1.2), s * 0.13, 0.05)
    return [c, 0.2]
  },
  parka({ box, hip }, c) {
    box(0, hip + 0.2, 0.6, 0.86, 0.74, c)
    for (const s of sides) box(0.31, hip + 0.02, 0.05, 0.22, 0.24, shade(c, 0.7), s * 0.2)
    box(-0.16, hip + 0.64, 0.66, 0.2, 0.84, 0xe8d2ae)
    box(-0.36, hip + 0.52, 0.18, 0.3, 0.6, shade(c, 0.8))
    return [c, 0.22]
  },
  bomber({ box, hip }, c) {
    box(0, hip + 0.35, 0.58, 0.5, 0.74, c)
    box(0, hip + 0.06, 0.52, 0.12, 0.64, ink)
    box(0.3, hip + 0.35, 0.03, 0.48, 0.06, cream)
    box(0, hip + 0.61, 0.42, 0.1, 0.5, ink)
    return [cream, 0.21]
  },
  wool({ box, hip, sway }, c, trim) {
    box(0, hip + 0.3, 0.54, 0.66, 0.68, c)
    box(sway * 0.03, hip - 0.22, 0.6, 0.5, 0.76, c)
    box(0.29, hip + 0.1, 0.05, 1, 0.16, shade(c, 0.55))
    box(0, hip + 0.61, 0.66, 0.17, 0.74, trim)
    box(-0.32, hip + 0.32, 0.08, 0.5, 0.18, trim, 0.16)
    return [c, 0.2]
  },
  // Hooded sun jacket with a face mask, worn on hot days.
  sun({ box, hip }, c) {
    box(0, hip + 0.24, 0.54, 0.72, 0.68, c)
    box(0.28, hip + 0.24, 0.03, 0.66, 0.05, cream)
    box(-0.06, hip + 1.2, 0.72, 0.3, 0.76, c)
    box(-0.27, hip + 0.86, 0.26, 0.62, 0.74, c)
    box(0.3, hip + 0.76, 0.08, 0.26, 0.56, 0xfff8e6)
    return [c, 0.2]
  },
}

Object.assign(cuts, {
  tank({ box, hip }, c) {
    box(0, hip + 0.25, 0.42, 0.58, 0.5, c)
    return [null, 0.16, true]
  },
  polo({ box, hip }, c) {
    box(0, hip + 0.29, 0.44, 0.66, 0.57, c)
    box(0.02, hip + 0.6, 0.44, 0.1, 0.46, cream)
    return [c, 0.2, true]
  },
  // Open printed shirt over a white tee.
  aloha({ box, hip }, c, trim) {
    box(0, hip + 0.26, 0.46, 0.7, 0.62, c)
    box(0.22, hip + 0.28, 0.05, 0.64, 0.18, cream)
    for (const [y, z] of [
      [0.45, 0.22],
      [0.1, -0.2],
    ])
      box(0, hip + y, 0.5, 0.15, 0.17, trim, z)
    box(0, hip + 0.26, 0.2, 0.18, 0.65, trim)
    return [c, 0.22, true]
  },
  office({ box, hip }, c, trim) {
    box(0, hip + 0.29, 0.43, 0.66, 0.57, c)
    box(0.22, hip + 0.36, 0.05, 0.42, 0.11, trim)
    box(0, hip - 0.03, 0.45, 0.08, 0.58, 0x4a2f25)
    return [c, 0.18]
  },
  // A dark waistcoat over a light shirt, with a tie.
  vest({ box, hip }, c, trim) {
    box(0, hip + 0.31, 0.42, 0.64, 0.56, c)
    box(0, hip + 0.22, 0.48, 0.6, 0.5, trim)
    box(0.23, hip + 0.42, 0.04, 0.26, 0.2, c)
    box(0.26, hip + 0.38, 0.03, 0.32, 0.08, 0xc23b3b)
    return [c, 0.18]
  },
  // School shirt with a scarf or a tie around the collar.
  uniform({ box, hip }, c, trim) {
    box(0, hip + 0.29, 0.42, 0.66, 0.54, c)
    box(0, hip + 0.58, 0.48, 0.12, 0.58, trim)
    box(0.23, hip + 0.42, 0.05, 0.28, 0.13, trim)
    return [c, 0.18, true]
  },
  suit({ box, hip }, c, trim) {
    box(0, hip + 0.25, 0.5, 0.76, 0.66, c)
    box(0.25, hip + 0.42, 0.04, 0.38, 0.24, cream)
    box(0.28, hip + 0.38, 0.03, 0.36, 0.09, trim)
    return [c, 0.2]
  },
  hoodie({ box, hip }, c) {
    box(0, hip + 0.27, 0.52, 0.7, 0.66, c)
    box(0.27, hip + 0.12, 0.05, 0.2, 0.4, shade(c, 0.75))
    box(-0.26, hip + 0.6, 0.3, 0.28, 0.6, shade(c, 0.85))
    return [c, 0.22]
  },
  denim({ box, hip }, c) {
    box(0, hip + 0.24, 0.42, 0.62, 0.52, cream)
    box(-0.03, hip + 0.34, 0.5, 0.54, 0.66, c)
    box(0.23, hip + 0.34, 0.05, 0.54, 0.16, cream)
    for (const s of sides) box(0.23, hip + 0.42, 0.05, 0.13, 0.15, shade(c, 1.35), s * 0.21)
    return [c, 0.21]
  },
  cardigan({ box, hip }, c) {
    box(0, hip + 0.3, 0.42, 0.64, 0.52, cream)
    box(-0.03, hip + 0.18, 0.5, 0.84, 0.66, c)
    box(0.24, hip + 0.22, 0.05, 0.76, 0.18, cream)
    return [c, 0.23]
  },
  slicker({ box, hip }, c) {
    box(0, hip + 0.2, 0.56, 0.84, 0.7, c)
    box(0, hip - 0.18, 0.66, 0.24, 0.82, c)
    box(0, hip + 0.02, 0.6, 0.08, 0.75, cream)
    box(-0.06, hip + 1.24, 0.74, 0.28, 0.77, c)
    box(-0.28, hip + 0.88, 0.26, 0.62, 0.74, c)
    return [c, 0.22]
  },
  // Thin one-piece cape that hides the arms and flares to the knee.
  poncho({ box, hip, sway }, c) {
    box(0, hip + 0.44, 0.6, 0.38, 0.92, c)
    box(0, hip + 0.12, 0.78, 0.32, 1.06, shade(c, 0.93))
    box(sway * 0.04, hip - 0.18, 0.92, 0.3, 1.16, c)
    box(-0.06, hip + 1.24, 0.74, 0.28, 0.77, c)
    box(-0.28, hip + 0.88, 0.26, 0.62, 0.74, c)
    return [null, 0]
  },
})

const hats = {
  cap({ box, hip }, c) {
    box(0.07, hip + 1.29, 0.91, 0.12, 0.72, c)
    box(-0.03, hip + 1.41, 0.62, 0.16, 0.65, c)
  },
  bucket({ box, hip }, c) {
    box(0, hip + 1.24, 0.92, 0.12, 0.94, shade(c, 0.85))
    box(0, hip + 1.4, 0.68, 0.24, 0.69, c)
  },
  straw({ box, hip }, c) {
    box(0, hip + 1.26, 1.08, 0.09, 1.1, 0xe6cd92)
    box(0, hip + 1.35, 0.68, 0.1, 0.69, c)
    box(0, hip + 1.46, 0.64, 0.14, 0.65, 0xf3e0ae)
  },
  fedora({ box, hip }, c) {
    box(0, hip + 1.27, 0.94, 0.08, 0.92, c)
    box(0, hip + 1.36, 0.64, 0.1, 0.65, ink)
    box(0, hip + 1.48, 0.6, 0.16, 0.61, c)
  },
  pom({ box, hip }, c, d) {
    box(0, hip + 1.23, 0.76, 0.15, 0.77, d)
    box(0, hip + 1.39, 0.66, 0.2, 0.67, c)
    box(0, hip + 1.54, 0.23, 0.16, 0.23, cream)
  },
  cuffed({ box, hip }, c) {
    box(0, hip + 1.24, 0.78, 0.24, 0.79, shade(c, 0.75))
    box(0, hip + 1.45, 0.66, 0.2, 0.67, c)
  },
  slouchy({ box, hip }, c) {
    box(0, hip + 1.23, 0.75, 0.15, 0.76, shade(c, 0.75))
    box(-0.08, hip + 1.4, 0.74, 0.22, 0.72, c)
    box(-0.34, hip + 1.42, 0.36, 0.3, 0.56, c, 0, 0.35)
  },
  striped({ box, hip }, c, d) {
    box(0, hip + 1.21, 0.76, 0.13, 0.77, d)
    box(0, hip + 1.33, 0.72, 0.12, 0.73, c)
    box(0, hip + 1.45, 0.64, 0.12, 0.65, d)
    box(0, hip + 1.56, 0.48, 0.11, 0.49, c)
  },
  flaps({ box, hip }, c, d) {
    box(0, hip + 1.32, 0.76, 0.34, 0.77, c)
    box(0.34, hip + 1.32, 0.14, 0.26, 0.66, d)
    for (const s of sides) box(-0.04, hip + 0.98, 0.34, 0.42, 0.1, d, s * 0.37)
  },
  ears({ box, hip }, c, d) {
    box(0, hip + 1.23, 0.76, 0.17, 0.77, d)
    box(0, hip + 1.4, 0.68, 0.2, 0.69, c)
    for (const s of sides) box(0, hip + 1.58, 0.18, 0.24, 0.22, c, s * 0.24)
  },
  beret({ box, hip }, c) {
    box(-0.02, hip + 1.29, 0.7, 0.1, 0.7, shade(c, 0.75))
    box(-0.06, hip + 1.4, 0.88, 0.17, 0.88, c, 0.08)
    box(-0.06, hip + 1.52, 0.1, 0.1, 0.1, ink, 0.08)
  },
  nonla({ box, hip }) {
    box(0, hip + 1.24, 1.16, 0.12, 1.16, 0xe6cd92)
    box(0, hip + 1.36, 0.84, 0.13, 0.84, 0xf3e0ae)
    box(0, hip + 1.48, 0.52, 0.13, 0.52, 0xf8eac3)
    box(0, hip + 1.6, 0.22, 0.12, 0.22, 0xe6cd92)
  },
}

const bags = {
  tote({ box, hip }, c) {
    box(-0.02, hip - 0.02, 0.44, 0.42, 0.13, c, 0.5)
    box(-0.02, hip + 0.32, 0.1, 0.3, 0.05, shade(c, 0.7), 0.47)
  },
  backpack({ box, hip }, c) {
    box(-0.33, hip + 0.26, 0.24, 0.5, 0.49, c)
    box(-0.46, hip + 0.21, 0.06, 0.19, 0.33, 0xe79449)
  },
}

Object.assign(bags, {
  briefcase({ box, hip }, c) {
    box(0.04, hip - 0.3, 0.56, 0.4, 0.15, c, -0.44)
    box(0.04, hip - 0.24, 0.58, 0.06, 0.17, 0xffc432, -0.44)
    box(0.04, hip - 0.06, 0.2, 0.08, 0.07, ink, -0.44)
  },
  // Paper bags from the shops, with a white label.
  shopping({ box, hip }, c) {
    box(0.04, hip - 0.32, 0.44, 0.52, 0.22, c, -0.47)
    box(0.04, hip - 0.3, 0.2, 0.2, 0.24, cream, -0.47)
    box(0.04, hip + 0, 0.18, 0.14, 0.05, cream, -0.47)
  },
})

const hooded = ['sun', 'slicker', 'poncho']

const studentSize = 0.86

// Scale a whole figure around its feet.
function resize({ box, umbrella, shadow }, k) {
  const scale =
    (draw) =>
    (x, y, l, h, d, color, side = 0, tilt = 0) =>
      draw(x * k, y * k, l * k, h * k, d * k, color, side * k, tilt)
  return {
    box: scale(box),
    umbrella: scale(umbrella),
    shadow: (l, d) => shadow(l * k, d * k),
  }
}

export function pedestrian(parts, w, clothing, hold) {
  const { box, shadow, umbrella } = w.role === 'student' ? resize(parts, studentSize) : parts
  const o = w.outfit ?? worn(w, clothing, dress)
  const phase = w.walked * 4.4 + w.speed * 40
  // Aiming walkers can sidestep or walk backwards while tracking a target.
  const turn = w.walkAngle == null ? 0 : w.walkAngle - w.angle
  const backwards = Math.cos(turn) < 0
  const feet = backwards ? turn + Math.PI : turn
  if (feet) parts.turn?.(feet)
  const stride = w.wait ? 0 : Math.sin(phase) * (backwards ? -1 : 1)
  const lift = w.wait ? 0 : Math.cos(phase)
  const hip = 0.72 - 0.035 * stride ** 2
  const limb = (pivot, side, angle, down, l, h, d, color) =>
    box(Math.sin(angle) * down, pivot - Math.cos(angle) * down, l, h, d, color, side, angle)
  // Swing from the joints, with opposite arm and leg travelling together.
  const swing = (s) => s * stride * 0.43
  const at = { box, limb, hip, swing, sway: stride }
  const skin = skins[w.skin]
  const bare = ['skirt', 'pencil', 'midi', 'shorts'].includes(o.bottom) && !o.tights
  const loose = o.bottom === 'wide' || o.bottom === 'aodai'
  shadow(0.93, 0.78)
  for (const s of sides) {
    const step = Math.max(0, s * lift) * 0.11
    const angle = swing(s)
    if (!loose) {
      const color = bare ? skin : o.bottom === 'trousers' ? o.legs : (o.tights ?? ink)
      const thick = bare ? 0.2 : 0.25
      limb(hip, s * 0.15, angle, 0.28 - step, thick, 0.63, thick - 0.01, color)
    }
    box(
      Math.sin(angle) * 0.63 + 0.04,
      hip - Math.cos(angle) * 0.63 + step,
      0.34,
      0.17,
      0.25,
      o.shoes,
      s * 0.15,
    )
  }
  bottoms[o.bottom](at, o.legs)
  if (feet) parts.turn?.(-feet)
  const [sleeve, thick, short] = cuts[o.cut](at, o.top, o.trim)
  const hand = o.gloves ?? skin
  for (const s of sides) {
    if (hold) {
      hold(at, w, s, skin, sleeve)
      continue
    }
    if (w.wave && s === -1) {
      // Raise the free arm, keeping the other hand on any umbrella or tote.
      const angle = 2.62 + 0.44 * Math.sin(w.wave * 8)
      limb(hip + 0.5, -0.42, angle, 0.22, 0.23, 0.54, 0.21, sleeve ?? skin)
      limb(hip + 0.5, -0.42, angle, 0.57, 0.2, 0.24, 0.18, hand)
      continue
    }
    if (!thick) continue
    const arm = sleeve ?? skin
    const angle = w.dog && s === -1 ? -0.2 : -swing(s)
    if (o.umbrella && s === 1) {
      // Keep the grip steady relative to the torso while the free arm swings.
      box(0.05, hip + 0.39, 0.24, 0.43, 0.21, arm, 0.39, 0.32)
      box(0.25, hip + 0.3, 0.43, 0.2, 0.2, arm, 0.36, 0.42)
      box(0.43, hip + 0.4, 0.19, 0.21, 0.2, hand, 0.31)
    } else if (sleeve == null) limb(hip + 0.5, s * 0.33, angle, 0.3, 0.17, 0.6, 0.15, skin)
    else {
      const [down, length] = short ? [0.13, 0.36] : [0.22, 0.58]
      limb(hip + 0.5, s * 0.36, angle, down, thick + 0.05, length, thick, sleeve)
      const [reach, bareLength] = short ? [0.42, 0.32] : [0.52, 0.18]
      limb(hip + 0.5, s * 0.36, angle, reach, 0.18, bareLength, 0.16, hand)
    }
  }
  box(0, hip + 0.91, 0.59, 0.59, 0.62, skin)
  if (o.shades) box(0.31, hip + 0.92, 0.05, 0.15, 0.56, ink)
  else for (const s of sides) box(0.3, hip + 0.89, 0.04, 0.12, 0.08, ink, s * 0.15)
  if (!hooded.includes(o.cut)) {
    box(-0.02, hip + 1.19, 0.68, 0.24, 0.69, o.hairColor)
    hairs[o.hair](at, o.hairColor, o.tie)
  }
  if (o.hat) hats[o.hat](at, o.hatColor, o.hatTrim)
  if (o.bag) bags[o.bag](at, o.bagColor)
  if (o.umbrella) {
    box(0.38, hip + 1.15, 0.05, 1.78, 0.05, ink, 0.31, 0.07)
    umbrella(0.32, hip + 1.81, 1.89, 0.44, 1.89, o.umbrella, 0.31)
  }
}

const coats = [0xd89041, 0xf4dfae, 0x664135, 0x555363]

// Diagonal paws move together in a trot. At the curb all four paws rest.
export function dog({ box, shadow }, pet) {
  const fur = coats[pet.style % coats.length]
  const ears = shade(fur, 0.64)
  const phase = pet.walked * 8
  const stride = pet.wait ? 0 : Math.sin(phase)
  const bob = 0.035 * Math.abs(stride)
  shadow(1.12, 0.55)
  box(-0.05, 0.4 + bob, 0.78, 0.37, 0.4, fur)
  box(0.24, 0.51 + bob, 0.15, 0.29, 0.43, 0xfa413f)
  box(0.36, 0.68 + bob, 0.39, 0.38, 0.43, fur)
  box(0.58, 0.61 + bob, 0.22, 0.18, 0.29, cream)
  box(0.69, 0.66 + bob, 0.08, 0.09, 0.15, ink)
  for (const s of sides) {
    box(0.27, 0.74 + bob, 0.19, 0.31, 0.1, ears, s * 0.22, -0.2)
    box(0.56, 0.75 + bob, 0.04, 0.07, 0.07, ink, s * 0.13)
    for (const end of sides) {
      const step = s * end * stride
      box(end * 0.25 - 0.05 + step * 0.08, 0.16 + bob, 0.15, 0.32, 0.14, fur, s * 0.12, step * 0.48)
    }
  }
  box(-0.53, 0.58 + bob, 0.36, 0.13, 0.13, ears, stride * 0.07, -0.85)
}
