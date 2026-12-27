// Project both ends of the heading so the waves follow camera rotation and tilt.
export function honkMark(view, position, half) {
  const { x, y, z, angle, slope = 0 } = position
  if (y < -1) return
  const center = view.project(position, 0.9)
  const front = view.project(
    {
      x: x + half * Math.cos(angle),
      y: y + half * slope,
      z: z + half * Math.sin(angle),
    },
    0.9,
  )
  if (!front.visible) return
  return { x: front.x, y: front.y, angle: Math.atan2(front.y - center.y, front.x - center.x) }
}
