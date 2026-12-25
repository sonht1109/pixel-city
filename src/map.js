export const samples = [
  { id: 'hanoi', name: 'Hanoi, Vietnam', lat: 21.0409775, lon: 105.7901997, left: false },
  { id: 'bangkok', name: 'Bangkok, Thailand', lat: 13.7246073, lon: 100.5386843, left: true },
]
export const size = 250
export const revision = '2026-12-24'
export const generator = 5
export const boundary = 455
export const metres = 111320

export function parsePin(input) {
  const parts = input.trim().split(/\s*[,;]\s*|\s+/)
  if (parts.length !== 2 || !parts.every((s) => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s))) return
  const [lat, lon] = parts.map(Number)
  if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon }
}

export function area(pin, origin) {
  const sample = samples.find(
    (p) =>
      Math.abs(p.lat - pin.lat) * metres < 370 &&
      Math.abs(p.lon - pin.lon) * metres * Math.cos((p.lat * Math.PI) / 180) < 370,
  )
  const lat = origin?.lat ?? sample?.lat ?? Math.round(pin.lat * 100) / 100
  const lon = origin?.lon ?? sample?.lon ?? Math.round(pin.lon * 100) / 100
  const dx = metres * Math.cos((lat * Math.PI) / 180)
  const x = (pin.lon - lon) * dx,
    z = (lat - pin.lat) * metres
  const cx = Math.round(x / size),
    cz = Math.round(z / size)
  const tiles = []
  for (let i = cx - 2; i < cx + 2; i++)
    for (let j = cz - 2; j < cz + 2; j++) {
      tiles.push({
        i,
        j,
        id: i + ',' + j,
        distance: Math.hypot((i + 0.5) * size - x, (j + 0.5) * size - z),
      })
    }
  tiles.sort((a, b) => a.distance - b.distance)
  return { sample, lat, lon, dx, x, z, tiles, cx: cx * size, cz: cz * size }
}

export function overpassQuery({ lat, lon, dx }, tiles) {
  const xs = tiles.map((t) => t.i),
    zs = tiles.map((t) => t.j)
  const bounds = [
    lat - ((Math.max(...zs) + 1) * size + 90) / metres,
    lon + (Math.min(...xs) * size - 90) / dx,
    lat - (Math.min(...zs) * size - 90) / metres,
    lon + ((Math.max(...xs) + 1) * size + 90) / dx,
  ]
  return `[out:json][timeout:25][bbox:${bounds.join(',')}];(way[highway];way[building];way[natural];way[landuse];way[leisure];way[waterway];way[amenity=parking];node[natural=tree];rel[type=restriction];);(._;>;);out body;`
}

export function decode(elements) {
  const nodes = {},
    ways = [],
    turns = []
  for (const e of elements) {
    const tags = e.tags || {}
    if (e.type === 'node') nodes[e.id] = [e.lat, e.lon, tags.highway || tags.natural]
    if (e.type === 'way' && e.tags) ways.push([e.id, e.nodes, tags])
    if (e.type === 'relation' && tags.restriction) {
      const m = Object.fromEntries(e.members.map((v) => [v.role, v]))
      const via = e.members.filter((m) => m.role === 'via' && m.type === 'way').map((m) => m.ref)
      if (m.from && m.to && m.via)
        turns.push([m.from.ref, via.length ? via : m.via.ref, m.to.ref, tags.restriction])
    }
  }
  return { nodes, ways, turns }
}

export function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}

const widths = {
  motorway: 11,
  trunk: 10,
  primary: 10,
  secondary: 9,
  tertiary: 8,
  unclassified: 6,
  residential: 6,
  living_street: 5,
  service: 4.5,
}
function speedLimit(value, base) {
  const number = parseFloat(value)
  const kmh =
    number > 0
      ? number * (/mph/i.test(value) ? 1.609344 : 1)
      : base >= 10
        ? 60
        : base >= 8
          ? 45
          : base >= 6
            ? 30
            : 15
  return kmh / 3.6
}

export function roadInfo(tags) {
  const type = tags.highway
  const base = widths[type] || (type?.endsWith('_link') ? 5 : 0)
  const reverse = tags.oneway === '-1'
  const one =
    reverse ||
    ['1', 'true', 'yes'].includes(tags.oneway) ||
    (tags.oneway == null && (tags.junction === 'roundabout' || type === 'motorway'))
  const allowed = (v) => !v || ['yes', 'permissive', 'designated', 'official'].includes(v)
  const access = tags.motor_vehicle ?? tags.vehicle ?? tags.access
  const modes =
    base && tags.area !== 'yes'
      ? Number(allowed(tags.motorcar ?? access)) + 2 * Number(allowed(tags.motorcycle ?? access))
      : 0
  const lanes = Math.min(6, Math.max(1, parseInt(tags.lanes) || (one || base < 5 ? 1 : 2)))
  const width = base
    ? Math.min(24, parseFloat(tags.width) || (tags.lanes ? Math.max(4, lanes * 3.6) : base))
    : 1.8
  function direction(back) {
    const suffix = back ? 'backward' : 'forward'
    const arrows = tags['turn:lanes:' + suffix] ?? (one ? tags['turn:lanes'] : undefined)
    const own = parseInt(tags['lanes:' + suffix])
    const opposite = parseInt(tags[back ? 'lanes:forward' : 'lanes:backward'])
    const count = one ? lanes : own || (opposite ? lanes - opposite : Math.floor(lanes / 2))
    return {
      count: Math.max(1, Math.min(count, lanes)),
      limit: speedLimit(tags['maxspeed:' + suffix] ?? tags.maxspeed, base),
      arrows: arrows?.split('|'),
    }
  }
  return {
    one,
    reverse,
    modes,
    width: base ? Math.max(width, one ? 3.2 : 5.8) : width,
    lanes,
    major: base >= 8,
    base,
    forward: direction(reverse),
    backward: one ? null : direction(true),
  }
}

export function splitMap(data, region, missing) {
  const buckets = new Map(
    missing.map((t) => [t.id, { roads: [], shapes: [], trees: [], turns: [] }]),
  )
  const bucket = (x, z) => buckets.get(Math.floor(x / size) + ',' + Math.floor(z / size))
  const points = new Map()
  for (const [id, [lat, lon, tag]] of Object.entries(data.nodes)) {
    const x = (lon - region.lon) * region.dx,
      z = (region.lat - lat) * metres
    const p = { id: Number(id), x, z, tag }
    points.set(p.id, p)
    if (tag === 'tree') bucket(x, z)?.trees.push(p)
  }
  for (const turn of data.turns) {
    const via = points.get(turn[1])
    if (Array.isArray(turn[1])) {
      // The restriction follows the incoming way across tile boundaries.
      const way = data.ways.find(([id]) => id === turn[0])
      const p = way && points.get(way[1].at(-1))
      if (p) bucket(p.x, p.z)?.turns.push(turn)
    } else if (via) bucket(via.x, via.z)?.turns.push(turn)
  }
  for (const [id, refs, tags] of data.ways) {
    if (refs.length < 2 || tags.tunnel === 'yes') continue
    // A building's layer orders overlaps and can be negative even for a tower.
    const building = tags.building && tags.building !== 'no'
    if (building ? tags.location === 'underground' : +tags.layer < 0) continue
    const path = refs.map((n) => points.get(n))
    if (path.some((p) => !p)) continue
    const closed = refs[0] === refs.at(-1)
    if (closed && (!tags.highway || tags.area === 'yes' || tags.building)) {
      path.pop()
      if (path.length < 3) continue
      const x = path.reduce((s, p) => s + p.x, 0) / path.length
      const z = path.reduce((s, p) => s + p.z, 0) / path.length
      bucket(x, z)?.shapes.push({ id, path, tags, x, z })
      continue
    }
    if (!tags.highway && !tags.waterway) continue
    if (['proposed', 'construction', 'elevator', 'platform'].includes(tags.highway)) continue
    const road = roadInfo(tags)
    if (road.reverse) path.reverse()
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      const distance = Math.hypot(a.x - b.x, a.z - b.z)
      if (distance < 0.01) continue
      const count = Math.ceil(distance / 75)
      let prev = a
      for (let n = 1; n <= count; n++) {
        const next =
          n === count
            ? b
            : {
                id: id + '-' + i + '-' + n,
                x: a.x + ((b.x - a.x) * n) / count,
                z: a.z + ((b.z - a.z) * n) / count,
              }
        bucket((prev.x + next.x) / 2, (prev.z + next.z) / 2)?.roads.push({
          ...road,
          way: id,
          a: prev,
          b: next,
          length: distance / count,
          water: !!tags.waterway,
          level: tags.bridge === 'yes' ? 1 : 0,
        })
        prev = next
      }
    }
  }
  return buckets
}
