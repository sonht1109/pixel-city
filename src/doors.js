// Doors connect buildings to the pavement, and find the way from one door to another.
import { insideRing } from './map.js'

const reach = 22
const cell = 24
const inset = 0.8

const key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell)

// The way from the wall to the pavement must not cross a building or a vehicle lane.
function clear(ground, wall, foot, length) {
  for (let d = 0.2; d < length; d += 0.4) {
    const t = d / length
    const state = ground.at(wall.x + (foot.x - wall.x) * t, wall.z + (foot.z - wall.z) * t)
    // The grid can round the wall itself into the first cells.
    if (state && (state === 1 || d > 0.7)) return false
  }
  return true
}

/**
 * Give each building with a use one door, in the middle of the wall that is closest
 * to the pavement. Buildings that people cannot reach get none.
 */
export function attachDoors(nodes, buildings, ground) {
  const bins = new Map()
  const known = new Set(nodes)
  const seen = new Set()
  for (const a of nodes) {
    seen.add(a)
    for (const { to: b, length, shared } of a.near) {
      if (shared || seen.has(b) || !known.has(b)) continue
      const line = { a, b, length, stops: [] }
      const [x0, x1] = [a.x, b.x].sort((p, q) => p - q)
      const [z0, z1] = [a.z, b.z].sort((p, q) => p - q)
      for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++)
        for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
          const id = i * 4096 + j
          if (!bins.has(id)) bins.set(id, [])
          bins.get(id).push(line)
        }
    }
  }

  const doors = []
  for (const { path, uses, size, h } of buildings) {
    if (!uses?.length) continue
    const spots = []
    path.forEach((p, i) => {
      const q = path[(i + 1) % path.length]
      const width = Math.hypot(q.x - p.x, q.z - p.z)
      if (width < 1.6) return
      const wall = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }
      // Step straight through the wall, even when the pavement approaches
      // at a shallow angle. Test both windings against this building.
      const nx = (q.z - p.z) / width,
        nz = (p.x - q.x) / width
      const inside = [inset, -inset]
        .map((d) => ({ x: wall.x + nx * d, z: wall.z + nz * d }))
        .find((point) => insideRing(point.x, point.z, path))
      if (!inside) return
      const lines = new Set()
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const line of bins.get(key(wall.x + i * cell, wall.z + j * cell)) ?? [])
            lines.add(line)
      for (const line of lines) {
        const { a, b } = line
        const dx = b.x - a.x,
          dz = b.z - a.z
        const along = ((wall.x - a.x) * dx + (wall.z - a.z) * dz) / (dx * dx + dz * dz || 1)
        const t = Math.max(0, Math.min(1, along))
        const foot = { x: a.x + dx * t, z: a.z + dz * t }
        if ((foot.x - wall.x) * (inside.x - wall.x) + (foot.z - wall.z) * (inside.z - wall.z) >= 0)
          continue
        const length = Math.hypot(foot.x - wall.x, foot.z - wall.z)
        if (length > 0.3 && length < reach) spots.push({ line, t, wall, inside, foot, length })
      }
    })
    spots.sort((a, b) => a.length - b.length)
    const spot = spots.slice(0, 12).find((s) => clear(ground, s.wall, s.foot, s.length))
    if (!spot) continue
    const { line, t, wall, foot, inside } = spot
    const door = { uses, size, h, inside, wall, footprint: path }
    line.stops.push({ t, foot, door })
    doors.push(door)
  }

  for (const line of new Set([...bins.values()].flat())) split(nodes, line)
  for (const door of doors) {
    const { node, inside, wall } = door
    const outside = Math.hypot(node.x - wall.x, node.z - wall.z)
    const length = inset + outside
    const at = (p, d) => ({ x: p.x, z: p.z, d })
    door.exit = { to: node, length, points: [at(inside, 0), at(wall, inset), at(node, length)] }
    door.entry = {
      from: node,
      length,
      points: [at(node, 0), at(wall, outside), at(inside, length)],
    }
  }
  return doors
}

// Cut a piece of pavement where doors meet it. Doors less than a metre apart share a node.
function split(nodes, { a, b, length, stops }) {
  if (!stops.length) return
  stops.sort((p, q) => p.t - q.t)
  a.near = a.near.filter((e) => e.to !== b || e.shared)
  b.near = b.near.filter((e) => e.to !== a || e.shared)
  let last = a,
    from = 0
  const join = (node, at) => {
    const step = Math.max(0.05, at - from)
    last.near.push({ to: node, length: step, shared: 0 })
    node.near.push({ to: last, length: step, shared: 0 })
    last = node
    from = at
  }
  for (const { t, foot, door } of stops) {
    const at = t * length
    if (at - from >= 1 && length - at >= 1) {
      const node = { ...foot, shared: false, near: [], links: [] }
      nodes.push(node)
      join(node, at)
    }
    door.node = length - at < 1 ? b : last
  }
  join(b, length)
}

/** Cost of the best way from every node to one node. */
export function wayTo(goal, count) {
  const cost = new Float32Array(count).fill(Infinity)
  const waiting = new Set([goal])
  cost[goal.id] = 0
  for (const node of waiting) {
    // A set keeps its order, and a node that gets cheaper goes to the end again.
    waiting.delete(node)
    for (const link of node.into) {
      const total = Math.fround(cost[node.id] + link.cost)
      if (total >= cost[link.from.id]) continue
      cost[link.from.id] = total
      waiting.add(link.from)
    }
  }
  return cost
}
