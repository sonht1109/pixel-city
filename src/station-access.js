// A station entrance often consists of several short bridge ways, with different
// layer tags even where they meet. Trace only the branches leading to stairs.
const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z)
const halfWidth = 1.35

// Fit the full stair width on the pavement. Work on copies of footway points,
// since a street or building may share the same source node.
function pavementPoint(p, streets, inward) {
  let { x, z } = p
  for (let pass = 0; pass < 4; pass++) {
    let moved = false
    for (const { a, dx, dz, squared, radius } of streets) {
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / squared))
      const rx = x - a.x - t * dx,
        rz = z - a.z - t * dz
      const d = Math.hypot(rx, rz)
      if (d >= radius - 0.001) continue
      if (d < 0.001) {
        // At a shared road node, continue to the far curb of the crossing.
        if (!inward) continue
        const side = Math.sign(dx * (p.z - inward.z) - dz * (p.x - inward.x))
        x -= (side * dz * radius) / Math.sqrt(squared)
        z += (side * dx * radius) / Math.sqrt(squared)
        moved ||= !!side
        continue
      }
      x += rx * (radius / d - 1)
      z += rz * (radius / d - 1)
      moved = true
    }
    if (!moved) break
  }
  return { ...p, x, z }
}

// A flight can cut across a side street even if both endpoints are safe.
function clearFlight(bottom, top, streets) {
  const length = distance(bottom, top)
  if (length < 5 || length > 75) return false
  const count = Math.ceil(length)
  for (let i = 0; i <= count; i++) {
    const x = bottom.x + ((top.x - bottom.x) * i) / count
    const z = bottom.z + ((top.z - bottom.z) * i) / count
    for (const { a, dx, dz, squared, radius } of streets) {
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / squared))
      if ((x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2 < (radius - 0.3) ** 2) return false
    }
  }
  return true
}

// Don't straighten a switchback or lower a flight between two decks.
function stairFoot({ path }, head, bridges) {
  const foot = path[0] === head ? path.at(-1) : path[0]
  const run = distance(head, foot)
  if (bridges.has(foot) || run < 5) return
  if (path.some((p) => distance(head, p) + distance(p, foot) > run + 0.25)) return
  return foot
}

// Follow connected footbridges out from the wall. Trace each set of stairs
// back to the door so shared deck sections are only drawn once.
function traceEntrance(door, bridges, stairs, replaced) {
  const parent = new Map([[door, null]])
  const queue = [door]
  const flights = []
  for (const p of queue) {
    for (const way of stairs.get(p) ?? []) {
      if (replaced.has(way) || p === door) continue
      const foot = stairFoot(way, p, bridges)
      if (foot) flights.push({ way, foot, head: p })
    }
    for (const { way, to } of bridges.get(p)) {
      if (replaced.has(way) || parent.has(to) || distance(door, to) > 65) continue
      parent.set(to, { way, from: p })
      queue.push(to)
    }
  }
  if (!flights.length) return
  const deck = new Map()
  const degree = new Map()
  const count = (p) => degree.set(p, (degree.get(p) || 0) + 1)
  for (const { head } of flights) {
    let p = head
    count(p)
    while (p !== door && !deck.has(p)) {
      const edge = parent.get(p)
      deck.set(p, edge)
      count(p)
      count(edge.from)
      p = edge.from
    }
  }
  return { flights, deck, degree }
}

function addStairs(way, bottom, top, height, span) {
  // A level rest between flights also gives walkers a break in the climb.
  const length = distance(bottom, top)
  if (length < 14) {
    span(way, bottom, top, 0, height)
    return
  }
  const rest = (side) => {
    const t = 0.5 + side / length
    return {
      id: 'rest/' + way.id + '/' + side,
      x: bottom.x + (top.x - bottom.x) * t,
      z: bottom.z + (top.z - bottom.z) * t,
    }
  }
  const a = rest(-1),
    b = rest(1)
  span(way, bottom, a, 0, height / 2)
  span(way, a, b, height / 2, height / 2)
  span(way, b, top, height / 2, height)
}

// A winding staircase can be split where it starts to pass over itself.
// Follow the steps all the way down before assigning a height to any bend.
function windingFlight(head, first, stairs, bridges, ground, replaced) {
  const seen = new Set()
  const segments = []
  let way = first,
    point = head,
    length = 0
  while (way && !seen.has(way) && !replaced.has(way)) {
    seen.add(way)
    const path = way.path[0] === point ? way.path : [...way.path].reverse()
    for (const next of path.slice(1)) {
      const run = distance(point, next)
      if (run < 0.01) return
      length += run
      if (length > 75) return
      segments.push({ way, a: next, b: point, run })
      point = next
    }
    if (bridges.has(point)) return
    if (ground.has(point)) {
      if (length < 5 || distance(head, point) > length - 0.25) return
      return { segments: segments.reverse(), length }
    }
    const onward = stairs.get(point)
    if (onward?.length !== 2) return
    way = onward.find((candidate) => candidate !== way)
  }
}

export function footbridgeAccess(ways, stations, levelHeight, nodeLevels) {
  const bridges = new Map()
  const stairs = new Map()
  const ground = new Set()
  const add = (map, p, entry) => {
    if (!map.has(p)) map.set(p, [])
    map.get(p).push(entry)
  }
  for (const way of ways) {
    const { path, road, level, steps } = way
    if (!road.walk || road.base) continue
    if (steps) {
      add(stairs, path[0], way)
      add(stairs, path.at(-1), way)
    } else if (level > 0) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i]
        add(bridges, a, { way, to: b })
        add(bridges, b, { way, to: a })
      }
    } else for (const p of path) ground.add(p)
  }
  if (!bridges.size) return ways
  const streets = []
  for (const { path, road, level } of ways) {
    if (!road.base || level) continue
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      const dx = b.x - a.x,
        dz = b.z - a.z
      if (dx || dz)
        streets.push({
          a,
          dx,
          dz,
          squared: dx * dx + dz * dz,
          radius: road.width / 2 + halfWidth + 0.35,
        })
    }
  }
  const moved = new Map()
  const replaced = new Set()
  const spans = []
  const spanAt =
    (level, stationAccess, winding = false) =>
    (way, a, b, yA, yB) => {
      replaced.add(way)
      spans.push({
        ...way,
        path: [a, b],
        bridge: true,
        level,
        yA,
        yB,
        road: {
          ...way.road,
          footbridge: true,
          stationAccess,
          steps: way.steps,
          ...(winding ? { winding: true } : { width: halfWidth * 2 }),
        },
      })
    }
  for (const station of stations)
    for (const door of station.path) {
      if (!bridges.has(door)) continue
      const route = traceEntrance(door, bridges, stairs, replaced)
      if (!route) continue
      const { flights, deck, degree } = route
      // A short stub past a stair junction often leads to a lift. Don't remove
      // a longer continuation of a public footbridge to build a station entrance.
      const branches = new Set([...deck.values()].map(({ way }) => way))
      if (
        [...branches].some(({ path }) =>
          path.some(
            (p, i) =>
              i && (!degree.has(p) || !degree.has(path[i - 1])) && distance(p, path[i - 1]) > 4,
          ),
        )
      )
        continue
      const level = Math.max(...[...branches].map((way) => way.level))
      const height = Math.max(level * levelHeight, parseFloat(station.tags.min_height) || 0)
      if (height > 3 * levelHeight) continue
      const upper = new Map()
      for (const [p, n] of degree) {
        const point = p !== door && (stairs.has(p) || n > 2) ? pavementPoint(p, streets) : p
        upper.set(p, { ...point, door: p === door, junction: n > 2 })
      }
      for (const flight of flights) {
        flight.bottom = pavementPoint(flight.foot, streets)
        flight.top = upper.get(flight.head)
      }
      if (flights.some(({ bottom, top }) => !clearFlight(bottom, top, streets))) continue
      station.elevatedEntrance = true
      const span = spanAt(level, station.id)
      for (const [p, { way, from }] of deck)
        span(way, upper.get(from), upper.get(p), height, height)
      for (const { way, foot, bottom, top } of flights) {
        moved.set(foot, bottom)
        addStairs(way, bottom, top, height, span)
      }
    }

  // Ordinary overpasses also descend on their stairs. A ground-level steps
  // tag at the shared node must not pull the deck down into the street.
  const upper = new Map()
  const landings = new Set()
  for (const [head, edges] of bridges) {
    const flights = stairs.get(head)
    const ramp = edges.length === 1 && nodeLevels.get(head.id) === 0
    if (!flights && !ramp) continue
    const deck = edges.filter(({ way }) => !replaced.has(way))
    if (!deck.length) continue
    const point = pavementPoint(head, streets, deck[0].to)
    const level = Math.max(...deck.map(({ way }) => way.level))
    const top = { ...point, stairLevel: level, junction: true }
    for (const way of flights ?? []) {
      if (replaced.has(way)) continue
      const flight = windingFlight(head, way, stairs, bridges, ground, replaced)
      if (flight) {
        const height = level * levelHeight
        const span = spanAt(level, undefined, true)
        let climbed = 0
        for (const { way: section, a, b, run } of flight.segments) {
          const yA = (height * climbed) / flight.length
          climbed += run
          span(
            section,
            a,
            b === head ? top : b,
            yA,
            b === head ? height : (height * climbed) / flight.length,
          )
        }
        upper.set(head, top)
        for (const edge of deck) landings.add(edge.way)
        continue
      }
      const foot = stairFoot(way, head, bridges)
      if (!foot) continue
      const bottom = moved.get(foot) ?? pavementPoint(foot, streets, deck[0].to)
      if (!clearFlight(bottom, top, streets)) continue
      upper.set(head, top)
      moved.set(foot, bottom)
      addStairs(way, bottom, top, level * levelHeight, spanAt(level))
    }
    // Direct ramps share a ground node with a path or a street. Only move
    // the pedestrian copies, keeping the traffic network in place.
    if (ramp && !upper.has(head) && distance(head, point) > 0.001) moved.set(head, point)
  }
  if (!spans.length && !moved.size) return ways
  const kept = ways.filter((way) => !replaced.has(way))
  for (const way of kept) {
    if (!way.road.walk || way.road.base) continue
    if (landings.has(way)) {
      way.road = { ...way.road, footbridge: true, winding: true }
      // The last landing segment can meet a longer sidewalk mid-span.
      // Mark that junction on the landing copy only.
      way.path = way.path.map((p) =>
        bridges.get(p)?.some((edge) => edge.way !== way) ? { ...p, junction: true } : p,
      )
    } else if (way.level && way.path.some((p) => upper.has(p)))
      way.road = { ...way.road, footbridge: true, width: halfWidth * 2 }
    way.path = way.path.map((p) => (way.level && upper.get(p)) || moved.get(p) || p)
  }
  return kept.concat(spans)
}
