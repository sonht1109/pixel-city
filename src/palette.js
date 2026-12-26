// Colors shared by people and vehicles.
export const ink = 0x1c2437
export const tire = 0x161924
export const silver = 0xbacedd
export const glass = 0x345275
export const cream = 0xfff8e6
export const headlight = 0xfff6c3
export const paint = [
  0xf04b41, 0xffc326, 0x409ee8, 0xfffaf0, 0xc7dbe7, 0x5952ac, 0xff7838, 0x29c4ad,
]
export const skins = [0xffd5ab, 0xe9ab7a, 0xbf7951, 0x8b523c]
export const sides = [-1, 1]

export function shade(color, k) {
  const channel = (n) => Math.min(255, Math.round(((color >> n) & 255) * k)) << n
  return channel(16) | channel(8) | channel(0)
}
