import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const gold = 0xffbf31

function christmas(box) {
  box(0, 1.1, 0, 0.75, 2.2, 0.75, 0x804639)
  // Stepped fir with a band of lights and alternating baubles on each tier.
  for (const [i, green] of [0x105641, 0x087653, 0x15915b, 0x41ab68].entries()) {
    const width = 5.2 - i * 1.15
    const y = 2.46 + i * 1.53
    box(0, y, 0, width, 1.54, width, green)
    if (i === 3) continue
    box(0, y - 0.4, 0, width + 0.06, 0.14, width + 0.06, gold, 0.6)
    for (const side of [-1, 1]) {
      const edge = (side * width) / 2
      const offset = side * (i % 2 ? -0.65 : 0.65)
      box(edge, y + 0.12, offset, 0.59, 0.59, 0.59, 0xff2339, 0.65)
      box(-offset, y + 0.12, edge, 0.59, 0.59, 0.59, i === 1 ? 0xff284a : 0xffef97, 0.8)
    }
  }
  box(0, 8.5, 0, 0.51, 1.97, 0.51, gold, 1)
  box(0, 8.55, 0, 1.75, 0.48, 0.48, gold, 1)
  box(0, 8.55, 0, 0.48, 0.48, 1.75, gold, 1)
  box(0, 8.55, 0, 0.92, 0.92, 0.92, 0xffeb79, 1)
}

function snowman(box) {
  const coal = 0x182338
  const red = 0xe82438
  // Stepped snowballs with inset edges, a buttoned belly and a trailing scarf.
  const ball = (y, w, h, color) => {
    box(0, y, 0, w, h * 0.76, w * 0.76, color)
    box(0, y, 0, w * 0.76, h * 0.75, w, color)
    box(0, y, 0, w * 0.8, h, w * 0.8, color)
  }
  ball(1.12, 3.15, 2.24, 0xdceeff)
  ball(3, 2.52, 1.92, 0xeffaff)
  ball(4.8, 2.28, 2.08, 0xffffff)
  for (const y of [2.63, 3.25]) box(0, y, 1.27, 0.3, 0.3, 0.16, coal)
  box(0, 3.87, 0, 2.54, 0.48, 2.54, red, 0.15)
  box(0.72, 3.21, 1.31, 0.47, 1.46, 0.21, red, 0.15)
  box(0.72, 2.74, 1.32, 0.48, 0.15, 0.22, gold)
  for (const side of [-1, 1]) {
    box(side * 0.47, 5.08, 1.14, 0.34, 0.34, 0.16, coal)
    box(side * 1.65, 3.08, 0, 1.08, 0.23, 0.23, 0x77432e)
    box(side * 2.1, 3.42, 0, 0.23, 0.91, 0.23, 0x77432e)
    box(side * 2.35, 3.55, 0, 0.47, 0.2, 0.2, 0x77432e)
  }
  box(0, 4.66, 1.42, 0.43, 0.4, 0.68, 0xff7516)
  box(0, 4.66, 1.9, 0.25, 0.23, 0.31, 0xff9b28)
  box(0, 5.83, 0, 2.65, 0.25, 2.48, coal)
  box(0, 6.52, 0, 1.82, 1.18, 1.82, 0x253452)
  box(0, 6.13, 0, 1.87, 0.32, 1.87, red, 0.15)
}

function newYear(box) {
  box(0, 1.7, 0, 0.72, 3.4, 0.72, 0x503356)
  box(0, 1.5, 0, 0.86, 0.43, 0.86, gold, 0.6)
  box(0, 3.4, 0, 4, 1.2, 4, 0x363987)
  box(0, 4.65, 0, 5.1, 1.4, 5.1, 0x5151be)
  box(0, 4.38, 0, 5.15, 0.26, 5.15, gold, 0.8)
  box(0, 5.89, 0, 3.95, 1.1, 3.95, 0x8072dd)
  box(0, 6.59, 0, 2.7, 0.36, 2.7, 0xaea2ff)
  // Firework sprays radiate from the crown, with a bright pixel at each tip.
  box(0, 7.52, 0, 0.33, 1.9, 0.33, gold, 1)
  box(0, 8.7, 0, 0.65, 0.65, 0.65, 0xffeca6, 1)
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4
    const x = Math.cos(angle),
      z = Math.sin(angle)
    const color = i % 2 ? 0x51f5ff : gold
    const distance = i % 2 ? 1.27 : 1.95
    box(x * 0.72, 7.37, z * 0.72, 0.31, 0.31, 0.31, color, 0.9)
    box(x * distance, i % 2 ? 8.13 : 7.84, z * distance, 0.52, 0.52, 0.52, color, 1)
  }
}

function tet(box) {
  // The pale crown takes its peach or apricot color from the instance.
  box(0, 2.05, 0, 0.8, 4.1, 0.8, 0x874436)
  box(0, 3.56, 0, 3.35, 0.54, 0.64, 0x89422d)
  box(0, 5.18, 0, 4.6, 2.85, 4.45, 0xffcebd)
  box(-1.7, 5.03, 0.4, 3.35, 2.44, 3.6, 0xffede1)
  box(1.85, 5.65, -0.48, 2.85, 2.43, 3.58, 0xffe0d5)
  box(0.18, 6.72, 0, 3.7, 1.85, 3.36, 0xfffaf0)
  box(-1.54, 6.4, -1.2, 2, 1.26, 2.14, 0xfff3ec)
  for (const side of [-1, 1]) {
    box(side * 1.38, 7.7, side * 0.87, 0.6, 0.38, 0.61, 0xfff8dd, 0.48)
    box(-side * 0.53, 7.7, side * 1.25, 0.48, 0.32, 0.48, 0xff675d, 0.25)
    box(side * 1.54, 5.78, side * 2.19, 1.52, 1.45, 1.21, 0xfff3e8)
    box(side * 0.4, 4.69, side * 2.25, 0.68, 0.6, 0.44, 0xfff6ea)
    // Suspended red lantern, gold caps and tassel.
    const x = side * 2.4,
      z = side * 0.8
    const y = side > 0 ? 3.16 : 2.58
    box(x, y + 0.92, z, 0.12, 0.84, 0.12, 0xb52316)
    box(x, y, z, 0.8, 1.52, 0.8, gold, 0.85)
    box(x, y, z, 1.14, 1.13, 1.14, 0xff160d, 0.78)
    box(x, y - 0.97, z, 0.23, 0.54, 0.23, 0xff3c14, 0.5)
  }
}

const designs = { christmas, snowman, 'new-year': newYear, tet }
const models = new Map()

// One shared geometry per design, drawn once per tile.
export function holidayTree(design) {
  if (!models.has(design)) {
    const parts = []
    designs[design]((x, y, z, w, h, d, hex, light = 0) => {
      const part = new T.BoxGeometry(w, h, d).translate(x, y, z)
      const color = new T.Color(hex)
      const count = part.attributes.position.count
      const rgb = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) color.toArray(rgb, i * 3)
      part.setAttribute('color', new T.BufferAttribute(rgb, 3))
      part.setAttribute('glow', new T.BufferAttribute(new Float32Array(count).fill(light), 1))
      parts.push(part)
    })
    models.set(design, mergeGeometries(parts))
  }
  return models.get(design)
}

export function treeMaterial(lighting) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glowStrength = lighting
    shader.vertexShader =
      'attribute float glow; varying float vGlow;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGlow = glow;',
      )
    shader.fragmentShader =
      'uniform float glowStrength; varying float vGlow;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += vColor.rgb * vGlow * glowStrength;',
      )
  }
  return material
}
