import { dragonFallback, isSculpture, matchBridgeParts, suspensionSpan } from './bridges.js'
import { gateLayout } from './gates.js'
import { groundStyle, islandGround, waterGround } from './ground.js'
import { addedNameTag, placeCategory, placeShops } from './places.js'
import { footbridgeAccess } from './station-access.js'
import { splitArea, splitSea, waterAreas } from './water.js'

export const samples = [
  {
    id: 'hoan-kiem',
    name: 'Hoàn Kiếm Lake, Hanoi',
    lat: 21.027843412445435,
    lon: 105.85230032633304,
    left: false,
    regionCodes: ['VN', '035'],
  },
]
export const size = 250
export const chunkSize = 500
export const zoneSize = 16000
export const revision = '2026-12-24-bus'
export const generator = 40
export const boundary = 455
export const panLimit = 210
export const metres = 111320
export const levelHeight = 4.6
export const chunkMargin = 60
const schools = ['school', 'university', 'college', 'kindergarten']

export function insideRing(x, z, path) {
  let hit = false
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const a = path[i],
      b = path[j]
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) hit = !hit
  }
  return hit
}

export function parsePin(input) {
  const parts = input.trim().split(/\s*[,;]\s*|\s+/)
  if (parts.length !== 2 || !parts.every((s) => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s))) return
  const [lat, lon] = parts.map(Number)
  if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon }
}

// Anchor remote regions to fixed global zones so nearby pins reuse cached tiles.
export function globalOrigin(pin) {
  const zj = Math.floor((-pin.lat * metres) / zoneSize) || 0
  const lat = -((zj + 0.5) * zoneSize) / metres
  const dx = metres * Math.cos((lat * Math.PI) / 180)
  const zi = Math.floor((pin.lon * dx) / zoneSize) || 0
  const lon = ((zi + 0.5) * zoneSize) / dx
  return { lat, lon, zone: zi + ',' + zj }
}

export function area(pin, origin) {
  const sample = samples.find(
    (p) =>
      Math.abs(p.lat - pin.lat) * metres < 370 &&
      Math.abs(p.lon - pin.lon) * metres * Math.cos((p.lat * Math.PI) / 180) < 370,
  )
  const global = origin || sample ? null : globalOrigin(pin)
  const lat = origin?.lat ?? sample?.lat ?? global.lat
  const lon = origin?.lon ?? sample?.lon ?? global.lon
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
  return { sample, zone: global?.zone, lat, lon, dx, x, z, tiles, cx: cx * size, cz: cz * size }
}

export function remoteChunks(tiles) {
  const seen = new Map()
  for (const { i, j } of tiles) {
    const x = Math.floor((i * size) / chunkSize) || 0
    const z = Math.floor((j * size) / chunkSize) || 0
    const id = x + '_' + z
    if (!seen.has(id)) seen.set(id, { x, z, id })
  }
  return [...seen.values()].sort((a, b) => a.x - b.x || a.z - b.z)
}

// Hosted cells are 1 km, not the 500 m Overpass chunks. Cover the view
// plus the same 60 m margin that the server adds to each cell.
export function hostedChunks(tiles) {
  const hostedSize = 1000
  const seen = new Map()
  for (const { i, j } of tiles) {
    const minX = Math.floor((i * size - chunkMargin) / hostedSize)
    const maxX = Math.floor(((i + 1) * size + chunkMargin) / hostedSize)
    const minZ = Math.floor((j * size - chunkMargin) / hostedSize)
    const maxZ = Math.floor(((j + 1) * size + chunkMargin) / hostedSize)
    for (let x = minX; x <= maxX; x++)
      for (let z = minZ; z <= maxZ; z++) {
        const id = x + '_' + z
        if (!seen.has(id)) seen.set(id, { x, z, id })
      }
  }
  return [...seen.values()].sort((a, b) => a.x - b.x || a.z - b.z)
}

function overpassBbox({ lat, lon, dx }, minX, maxX, minZ, maxZ) {
  const bounds = [
    Math.max(-85.05, lat - maxZ / metres),
    Math.max(-180, lon + minX / dx),
    Math.min(85.05, lat - minZ / metres),
    Math.min(180, lon + maxX / dx),
  ]
  return `[out:json][timeout:25][bbox:${bounds.join(',')}];(way[highway];way[railway];way[building];way[historic=city_gate];way["building:part"];way[artwork_type~"^(sculpture|statue)$"][height];way[natural];way[landuse];way[landcover];way[area=yes][surface];way[place=square];way[leisure];way[waterway];way[amenity=parking];way[amenity~"^(school|college|university|kindergarten|hospital)$"];node[natural=tree];node[highway=bus_stop];node[public_transport=platform][bus=yes];node[railway=station];node[railway=halt];rel[type=restriction];rel[type=multipolygon][natural=water];);(._;>;);out body;`
}

export function overpassQuery(region, tiles) {
  const xs = tiles.map((t) => t.i),
    zs = tiles.map((t) => t.j)
  return overpassBbox(
    region,
    Math.min(...xs) * size - 90,
    (Math.max(...xs) + 1) * size + 90,
    Math.min(...zs) * size - 90,
    (Math.max(...zs) + 1) * size + 90,
  )
}

export function overpassChunkQuery(region, chunks) {
  const xs = chunks.map((c) => c.x),
    zs = chunks.map((c) => c.z)
  return overpassBbox(
    region,
    Math.min(...xs) * chunkSize - 90,
    (Math.max(...xs) + 1) * chunkSize + 90,
    Math.min(...zs) * chunkSize - 90,
    (Math.max(...zs) + 1) * chunkSize + 90,
  )
}

// Partition decoded OSM data into fixed global chunks with border overlap.
export function sliceChunks(data, region, chunks) {
  const coords = new Map()
  for (const [id, [lat, lon, tag]] of Object.entries(data.nodes || {})) {
    coords.set(Number(id), {
      x: (lon - region.lon) * region.dx,
      z: (region.lat - lat) * metres,
      tag,
    })
  }
  const boxes = chunks.map((c) => ({
    id: c.id,
    minX: c.x * chunkSize - chunkMargin,
    maxX: (c.x + 1) * chunkSize + chunkMargin,
    minZ: c.z * chunkSize - chunkMargin,
    maxZ: (c.z + 1) * chunkSize + chunkMargin,
    ways: [],
    standalone: [],
    turns: [],
  }))
  const byId = new Map(boxes.map((b) => [b.id, b]))
  for (const [id, p] of coords) {
    if (p.tag !== 'tree' && p.tag !== 'bus_stop') continue
    for (const box of boxes) {
      if (p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ)
        box.standalone.push(id)
    }
  }
  const wayChunks = new Map()
  for (const way of data.ways || []) {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity
    for (const ref of way[1]) {
      const p = coords.get(ref)
      if (!p) continue
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.z < minZ) minZ = p.z
      if (p.z > maxZ) maxZ = p.z
    }
    if (minX === Infinity) continue
    const hits = []
    for (const box of boxes) {
      // Even a fully offshore chunk needs the batch's coastline on a cache hit.
      if (
        way[2].natural === 'coastline' ||
        (maxX >= box.minX && minX <= box.maxX && maxZ >= box.minZ && minZ <= box.maxZ)
      ) {
        box.ways.push(way)
        hits.push(box.id)
      }
    }
    if (hits.length) wayChunks.set(way[0], hits)
  }
  for (const turn of data.turns || []) {
    if (Array.isArray(turn[1])) {
      for (const id of wayChunks.get(turn[0]) || []) byId.get(id)?.turns.push(turn)
    } else {
      const p = coords.get(turn[1])
      if (!p) continue
      for (const box of boxes) {
        if (p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ)
          box.turns.push(turn)
      }
    }
  }
  const result = new Map()
  for (const box of boxes) {
    const ids = new Set(box.standalone)
    for (const [, refs, , holes] of box.ways) {
      for (const ref of refs) ids.add(ref)
      if (holes) for (const ring of holes) for (const ref of ring) ids.add(ref)
    }
    for (const turn of box.turns) if (!Array.isArray(turn[1])) ids.add(turn[1])
    const nodes = {}
    for (const id of ids) {
      if (data.nodes[id]) nodes[id] = data.nodes[id]
    }
    result.set(box.id, { nodes, ways: box.ways, turns: box.turns })
  }
  return result
}

export function decode(elements) {
  const nodes = {},
    ways = [],
    turns = []
  const wayNodes = new Map(),
    lakes = []
  for (const e of elements) {
    const tags = e.tags || {}
    if (
      e.type === 'node' &&
      (tags.highway === 'bus_stop' || (tags.public_transport === 'platform' && tags.bus === 'yes'))
    )
      nodes[e.id] = [e.lat, e.lon, 'bus_stop', tags.name ?? '']
    else if (e.type === 'node')
      nodes[e.id] = [
        e.lat,
        e.lon,
        tags.highway ||
          tags.natural ||
          (tags.railway === 'station' || tags.railway === 'halt' ? 'station' : undefined),
      ]
    if (e.type === 'way') wayNodes.set(e.id, e.nodes)
    if (e.type === 'relation' && tags.type === 'multipolygon' && tags.natural === 'water')
      lakes.push(e)
    if (e.type === 'relation' && tags.restriction) {
      const m = Object.fromEntries(e.members.map((v) => [v.role, v]))
      const via = e.members.filter((m) => m.role === 'via' && m.type === 'way').map((m) => m.ref)
      if (m.from && m.to && m.via)
        turns.push([m.from.ref, via.length ? via : m.via.ref, m.to.ref, tags.restriction])
    }
  }
  const shores = new Set()
  for (const lake of lakes) {
    const areas = waterAreas(lake, wayNodes, nodes)
    if (!areas.length) continue
    ways.push(...areas)
    for (const m of lake.members) if (m.type === 'way' && m.role !== 'inner') shores.add(m.ref)
  }
  for (const e of elements) {
    if (e.type !== 'way' || !e.tags) continue
    // A second fill from a tagged outer way would cover the islands.
    if (shores.has(e.id) && e.tags.natural === 'water') continue
    ways.push([e.id, e.nodes, e.tags])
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
const walkable = [
  'residential',
  'living_street',
  'unclassified',
  'service',
  'footway',
  'pedestrian',
  'path',
  'steps',
]
const waterwayWidths = {
  river: 28,
  canal: 11,
  stream: 4.5,
  drain: 2.5,
  ditch: 2.2,
}
export function bridgeLevel(tags) {
  if (!tags?.highway && !tags?.railway) return { bridge: false, level: 0 }
  const bridge = !!(tags.bridge && tags.bridge !== 'no')
  // A layer orders crossings. Only an explicit bridge raises a drivable road.
  if (!bridge && roadWidth(tags.highway)) return { bridge: false, level: 0 }
  const parsedLayer = Math.round(parseFloat(tags.layer) || 0)
  const level = Math.min(3, Math.max(bridge ? 1 : 0, parsedLayer))
  return { bridge, level }
}
const railTypes = new Set([
  'rail',
  'subway',
  'light_rail',
  'tram',
  'monorail',
  'narrow_gauge',
  'funicular',
])
// Trams share the street with cars, and a funicular needs its own cars.
const trainTypes = new Set(['rail', 'subway', 'light_rail', 'monorail', 'narrow_gauge'])
const oneTrack = { tracks: 1, width: 4.4 }
export function railInfo(tags) {
  const tracks = Math.min(
    2,
    Math.max(1, parseInt(tags?.tracks) || (tags?.railway === 'subway' ? 2 : 1)),
  )
  return {
    one: false,
    reverse: false,
    modes: 0,
    walk: false,
    highway: false,
    lanes: 1,
    major: false,
    base: 0,
    rail: true,
    passage: tags.tunnel === 'building_passage',
    ...(tracks > 1 ? { tracks, width: 8.2 } : oneTrack),
    trains: trainTypes.has(tags?.railway),
    service: !!tags?.service,
    line: tags?.name || '',
    limit: speedLimit(tags?.maxspeed, 10),
  }
}

// Many maps draw each track of a line as its own way, but give both ways the track
// count of the line. Such a way is one track.
function splitDoubleTracks(ways) {
  const rails = ways.filter(({ road }) => road.rail && !road.service)
  const beside = (p, other) =>
    other.path.some((b, i) => {
      if (!i) return false
      const a = other.path[i - 1]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)
      if (t < 0 || t > 1) return false
      const distance = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)
      // The next way of the same track shares a point, so it is not beside this one.
      return distance > 1 && distance < 25
    })
  for (const way of ways) {
    const { path, road } = way
    if (!road.rail || road.tracks < 2) continue
    const others = rails.filter(
      (o) => o !== way && o.road.line === road.line && o.level === way.level,
    )
    const near = path.filter((p) => others.some((o) => beside(p, o))).length
    if (near < path.length / 2) continue
    way.road = { ...road, ...oneTrack }
  }
}
export function waterwayWidth(tags) {
  const parsed = parseFloat(tags?.width)
  if (parsed > 0) return Math.min(80, Math.max(2, parsed))
  return waterwayWidths[tags?.waterway] || 5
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

const roadWidth = (type) => widths[type] || (type?.endsWith('_link') ? 5 : 0)

export function roadInfo(tags) {
  const type = tags.highway
  const base = roadWidth(type)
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
  const foot = tags.area !== 'yes' && allowed(tags.foot ?? tags.access)
  const highway = /^(motorway|trunk)/.test(type)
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
    walk: foot && walkable.includes(type),
    busSidewalk: foot && base >= 8 && !highway && tags.sidewalk !== 'no',
    highway,
    width: base ? Math.max(width, one ? 3.2 : 5.8) : width,
    lanes,
    major: base >= 8,
    base,
    forward: direction(reverse),
    backward: one ? null : direction(true),
  }
}

export function placeName(data, region) {
  if (!data?.ways?.length || !data?.nodes) return ''
  let bestName = ''
  let bestScore = Infinity
  for (const [, refs, tags] of data.ways) {
    // A small business name is a poor label for the whole neighborhood.
    if (tags?.[addedNameTag]) continue
    const raw =
      tags?.['name:en'] || tags?.name || tags?.['addr:housename:en'] || tags?.['addr:housename']
    if (!raw || typeof raw !== 'string') continue
    const name = raw.trim()
    if (!name || /^\d+$/.test(name)) continue
    let minDist = Infinity
    let prev = null
    for (const ref of refs) {
      const node = data.nodes[ref]
      if (!node) {
        prev = null
        continue
      }
      const x = (node[1] - region.lon) * region.dx
      const z = (region.lat - node[0]) * metres
      let d = Math.hypot(x - region.x, z - region.z)
      if (prev) {
        const vx = x - prev.x,
          vz = z - prev.z
        const lenSq = vx * vx + vz * vz
        if (lenSq > 1e-6) {
          const t = Math.max(
            0,
            Math.min(1, ((region.x - prev.x) * vx + (region.z - prev.z) * vz) / lenSq),
          )
          d = Math.min(d, Math.hypot(region.x - (prev.x + vx * t), region.z - (prev.z + vz * t)))
        }
      }
      if (d < minDist) minDist = d
      prev = { x, z }
    }
    if (minDist > 140) continue
    const bonus =
      (tags.bridge && tags.bridge !== 'no') || (tags.tunnel === 'yes' && widths[tags.highway])
        ? 45
        : tags.building || tags.leisure || tags.natural === 'water'
          ? 35
          : tags.highway
            ? 15
            : 0
    const score = minDist - bonus
    if (score < bestScore) {
      bestScore = score
      bestName = name
    }
  }
  return bestName.length > 48 ? bestName.slice(0, 47).trimEnd() + '…' : bestName
}

export function splitMap(data, region, missing) {
  // The approach and the portal can belong to different tiles. Share their
  // clearance zones during mesh generation, including on single-tile rebuilds.
  const approaches = []
  const stopClearances = []
  const buckets = new Map(
    missing.map(({ id, i, j }) => [
      id,
      {
        bounds: [i * size, j * size, (i + 1) * size, (j + 1) * size],
        roads: [],
        shapes: [],
        trees: [],
        turns: [],
        water: [],
        shores: [],
        ground: [],
        approaches,
        nearby: [],
        rails: [],
        stations: [],
        busStops: [],
        stopClearances,
      },
    ]),
  )
  const areaTiles = Array.from(buckets.values(), (tile) => ({ bounds: tile.bounds, tile }))
  // A trunk can straddle a tile edge. Keep the original banks within a metre
  // of each tile, including banks just outside a single-tile rebuild.
  function addShore(path, closed) {
    for (let i = closed ? 0 : 1; i < path.length; i++) {
      const a = path.at(i - 1)
      const b = path[i]
      const bank = { a, b, width: 0 }
      for (const {
        bounds: [west, north, east, south],
        tile,
      } of areaTiles) {
        if (Math.max(a.x, b.x) < west - 1 || Math.min(a.x, b.x) > east + 1) continue
        if (Math.max(a.z, b.z) < north - 1 || Math.min(a.z, b.z) > south + 1) continue
        tile.shores.push(bank)
      }
    }
  }
  const bucket = (x, z) => buckets.get(Math.floor(x / size) + ',' + Math.floor(z / size))
  const points = new Map()
  for (const [id, [lat, lon, tag, name]] of Object.entries(data.nodes)) {
    const x = (lon - region.lon) * region.dx,
      z = (region.lat - lat) * metres
    const p = { id: Number(id), x, z, tag }
    points.set(p.id, p)
    if (tag === 'tree') bucket(x, z)?.trees.push(p)
    else if (tag === 'bus_stop') {
      stopClearances.push(p)
      bucket(x, z)?.busStops.push({ ...p, name })
    } else if (tag === 'station') bucket(x, z)?.stations.push(p)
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
  const linearWays = []
  const coasts = []
  const drivableNodeLevel = new Map()
  const allNodeLevel = new Map()
  const tunnelDepth = new Map()
  // An open approach can share the tunnel's negative layer. Find the ends
  // first so the approach survives even when it precedes the tunnel in a tile.
  const tunnelEnds = new Set()
  const bridgeEnds = new Map()
  const passages = new Map()
  for (const [id, refs, tags] of data.ways) {
    if (
      refs.length === 2 &&
      ['yes', 'building_passage'].includes(tags.tunnel) &&
      ['pedestrian', 'footway', 'path'].includes(tags.highway) &&
      tags.area !== 'yes' &&
      tags.location !== 'underground' &&
      !Number(tags.layer)
    ) {
      const a = points.get(refs[0]),
        b = points.get(refs[1])
      if (a && b) passages.set(a.id, { id, a, b, tags })
    }
    if (tags.bridge && tags.bridge !== 'no' && roadWidth(tags.highway) && tags.area !== 'yes') {
      const { level } = bridgeLevel(tags)
      for (const end of [refs[0], refs.at(-1)]) {
        const previous = bridgeEnds.get(end)
        bridgeEnds.set(end, previous == null || previous === level ? level : 0)
      }
    }
    if (tags.tunnel !== 'yes' || !roadWidth(tags.highway) || tags.area === 'yes' || refs.length < 2)
      continue
    tunnelEnds.add(refs[0]).add(refs.at(-1))
  }
  const buildingOutlines = []
  const buildingParts = []
  const sculptures = []
  const stations = []
  const campuses = []
  const recordLevel = (map, ref, lvl) => {
    const prev = map.get(ref)
    if (prev === undefined || lvl < prev) map.set(ref, lvl)
  }
  for (const [id, refs, tags, innerRings] of data.ways) {
    if (refs.length < 2) continue
    // A building's layer orders overlaps and can be negative even for a tower.
    const isPart = !!(tags['building:part'] && tags['building:part'] !== 'no')
    const isBuilding =
      !!(tags.building && tags.building !== 'no') ||
      (tags.historic === 'city_gate' && refs[0] === refs.at(-1))
    const sculpture = isSculpture(tags)
    const building = isBuilding || isPart || sculpture
    const railWay = railTypes.has(tags.railway) && !tags.highway
    const tunnel = tags.tunnel === 'yes'
    // Trains go out of sight where a track continues below the ground.
    if (railWay && !building && (tunnel || +tags.layer < 0))
      for (const ref of refs) if (points.has(ref)) points.get(ref).portal = true
    if (tunnel && (!tags.highway || tags.area === 'yes' || building)) continue
    if (building && tags.location === 'underground') continue
    if (!building && !tunnel && +tags.layer < 0) {
      if (!roadWidth(tags.highway) || tags.area === 'yes' || tags.location === 'underground')
        continue
      if (!tunnelEnds.has(refs[0]) && !tunnelEnds.has(refs.at(-1))) continue
    }
    const path = refs.map((n) => points.get(n))
    if (path.some((p) => !p)) continue
    // Preserve OSM direction and closure before any road or area edits.
    if (tags.natural === 'coastline') {
      coasts.push(path.map(({ x, z }) => [x, z]))
      addShore(path, false)
    }
    const closed = refs[0] === refs.at(-1)
    if (closed && (!tags.highway || tags.area === 'yes' || building)) {
      path.pop()
      if (path.length < 3) continue
      if (!building) {
        if (schools.includes(tags.amenity) || tags.amenity === 'hospital')
          campuses.push({ path, use: tags.amenity === 'hospital' ? 'hospital' : 'school' })
        const ground = groundStyle(tags)
        if (!ground) continue
        const holes = (innerRings || []).map((ring) =>
          ring.slice(0, -1).map((ref) => points.get(ref)),
        )
        if (holes.some((ring) => ring.some((p) => !p))) continue
        if (ground === waterGround) {
          addShore(path, true)
          for (const ring of holes) addShore(ring, true)
        }
        splitArea(path, holes, areaTiles, (tile, polygon) => {
          if (ground === waterGround) tile.water.push(polygon)
          else tile.ground.push({ polygon, style: ground })
        })
        // Give untagged islands an open-land base below any explicit surfaces.
        if (tags.natural === 'water' && tags.amenity !== 'fountain') {
          for (const ring of holes)
            splitArea(ring, [], areaTiles, (tile, polygon) => {
              tile.ground.push({ polygon, style: islandGround })
            })
        }
        continue
      }
      const x = path.reduce((s, p) => s + p.x, 0) / path.length
      const z = path.reduce((s, p) => s + p.z, 0) / path.length
      const shape = { id, path, tags, x, z }
      if (sculpture) {
        sculptures.push(shape)
        bucket(x, z)?.shapes.push(shape)
        continue
      }
      if (placeCategory(tags) === 'station') stations.push(shape)
      const shops = placeShops(tags)
      if (shops.length)
        shape.shops = shops.map(({ lat, lon, ...shop }) => ({
          ...shop,
          x: (lon - region.lon) * region.dx,
          z: (region.lat - lat) * metres,
        }))
      if (isPart) {
        buildingParts.push(shape)
      } else {
        bucket(x, z)?.shapes.push(shape)
        if (isBuilding) {
          let minX = Infinity,
            maxX = -Infinity,
            minZ = Infinity,
            maxZ = -Infinity
          for (const p of path) {
            if (p.x < minX) minX = p.x
            if (p.x > maxX) maxX = p.x
            if (p.z < minZ) minZ = p.z
            if (p.z > maxZ) maxZ = p.z
          }
          buildingOutlines.push({ shape, x, z, path, minX, maxX, minZ, maxZ })
        }
      }
      continue
    }
    if (!tags.highway && !tags.waterway && !railWay) continue
    if (['proposed', 'construction', 'elevator', 'platform'].includes(tags.highway)) continue
    const water = !!tags.waterway && !tags.highway
    const road = water
      ? {
          one: false,
          reverse: false,
          modes: 0,
          width: waterwayWidth(tags),
          lanes: 1,
          major: false,
          base: 0,
        }
      : railWay
        ? railInfo(tags)
        : roadInfo(tags)
    if (tunnel && !road.base) continue
    if (road.base && tags.bridge === 'movable') road.movable = true
    if (road.base && tags['bridge:structure'] === 'suspension') road.suspended = true
    if (road.base && tags.tunnel === 'building_passage') road.passage = true
    if (dragonFallback(tags, road, data.nodes[refs[0]])) road.dragonBridge = true
    // A passage connecting two spans continues their deck. A layer alone
    // still cannot lift a street off the ground.
    const span = road.passage && road.base && bridgeEnds.get(refs[0])
    const { bridge, level } =
      span &&
      span === bridgeEnds.get(refs.at(-1)) &&
      (tags.layer == null || +tags.layer === span) &&
      tags.bridge !== 'no'
        ? { bridge: true, level: span }
        : tunnel
          ? {
              bridge: false,
              level: Math.max(-3, Math.min(-1, Math.round(parseFloat(tags.layer) || -1))),
            }
          : bridgeLevel(tags)
    if (road.reverse) path.reverse()
    if (tunnel) {
      for (const p of path) recordLevel(tunnelDepth, p.id, -level)
    } else if (!water) {
      for (const p of path) {
        recordLevel(allNodeLevel, p.id, level)
        if (road.base) recordLevel(drivableNodeLevel, p.id, level)
      }
    }
    linearWays.push({ id, path, road, water, bridge, level, steps: tags.highway === 'steps' })
  }
  if (coasts.length) splitSea(coasts, areaTiles)
  // Mark the buildings on school and hospital grounds. Often only the grounds have a use on the map.
  for (const { shapes } of buckets.values())
    for (const shape of shapes)
      shape.campus = campuses.find(({ path }) => insideRing(shape.x, shape.z, path))?.use
  matchBridgeParts(linearWays, buildingParts, insideRing, sculptures)
  for (const part of buildingParts) {
    if (part.deck) continue
    let targetX = part.x,
      targetZ = part.z
    // Keep building parts in the same tile as their parent outline.
    for (const o of buildingOutlines) {
      if (
        part.x >= o.minX &&
        part.x <= o.maxX &&
        part.z >= o.minZ &&
        part.z <= o.maxZ &&
        insideRing(part.x, part.z, o.path)
      ) {
        o.hasParts = true
        targetX = o.x
        targetZ = o.z
        break
      }
    }
    bucket(targetX, targetZ)?.shapes.push(part)
  }
  // Match across tile boundaries, even when only the walkway tile is rebuilt.
  for (const { shape, hasParts } of buildingOutlines) {
    if (hasParts) continue
    const gate = gateLayout(shape, passages, insideRing)
    if (!gate) continue
    const { paths, ...layout } = gate
    shape.gate = layout
    for (const { id, a, b, tags } of paths) {
      // building_passage already runs at grade. Restore only skipped foot tunnels.
      if (tags.tunnel !== 'yes') continue
      recordLevel(allNodeLevel, a.id, 0)
      recordLevel(allNodeLevel, b.id, 0)
      linearWays.push({
        id,
        path: [a, b],
        road: roadInfo(tags),
        level: 0,
        bridge: false,
        water: false,
      })
    }
  }
  splitDoubleTracks(linearWays)
  const ways = footbridgeAccess(linearWays, stations, levelHeight, allNodeLevel)
  for (const { id, path, road, water, bridge, level, yA, yB } of ways) {
    const cum = [0]
    for (let i = 1; i < path.length; i++)
      cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z))
    const totalLen = cum.at(-1)
    if (totalLen < 0.01) continue
    if (road.suspended && road.deckWidth) {
      const shapes = buildingParts.concat(buildingOutlines.map((o) => o.shape))
      road.suspension = suspensionSpan(path, totalLen, road.width, shapes)
    }
    const nodeLevels = road.base ? drivableNodeLevel : allNodeLevel
    // Compute ramp distances as positive magnitudes for both bridges and tunnels.
    // Only a shared surface road node opens a portal. Adjacent tunnel ways stay buried.
    const tunnel = level < 0
    const endpointHeight = (p) => {
      if (water) return 0
      if (road.enclosedWalk) return road.enclosedWalk
      if (tunnel) return nodeLevels.has(p.id) ? 0 : tunnelDepth.get(p.id) * levelHeight
      return (p.stairLevel ?? nodeLevels.get(p.id) ?? level) * levelHeight
    }
    const startY = endpointHeight(path[0])
    const endY = endpointHeight(path.at(-1))
    if (tunnel) {
      for (const [p, q, y] of [
        [path[0], path[1], startY],
        [path.at(-1), path.at(-2), endY],
      ]) {
        if (y !== 0) continue
        const dx = p.x - q.x,
          dz = p.z - q.z
        const scale = 16 / (Math.hypot(dx, dz) || 1)
        approaches.push({
          a: p,
          b: { x: p.x + dx * scale, z: p.z + dz * scale },
          width: road.width,
        })
      }
    }
    const targetY = road.enclosedWalk ?? Math.abs(level) * levelHeight
    let peakY = targetY
    let rampStart = 0
    let rampEnd = 0
    if (yA === undefined && (targetY > startY || targetY > endY)) {
      if (!tunnel && startY < targetY && endY < targetY)
        peakY = Math.min(targetY, Math.max(startY, endY) + Math.max(0.75, totalLen * 0.5 * 0.28))
      const both = startY < peakY && endY < peakY
      if (startY < peakY)
        rampStart = Math.min(
          (24 * (peakY - startY)) / levelHeight,
          both ? totalLen * 0.45 : totalLen,
        )
      if (endY < peakY)
        rampEnd = Math.min((24 * (peakY - endY)) / levelHeight, both ? totalLen * 0.45 : totalLen)
    }
    const elevAt = (dist) => {
      if (yA !== undefined) return yA + (yB - yA) * (dist / totalLen)
      let y = peakY
      if (rampStart > 0 && dist < rampStart) y = startY + ((peakY - startY) * dist) / rampStart
      if (rampEnd > 0 && dist > totalLen - rampEnd)
        y = endY + ((peakY - endY) * (totalLen - dist)) / rampEnd
      return tunnel && y ? -y : y
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      const d0 = cum[i - 1],
        d1 = cum[i]
      const distance = d1 - d0
      if (distance < 0.01) continue
      const cuts = [d0]
      if (rampStart > d0 + 0.5 && rampStart < d1 - 0.5) cuts.push(rampStart)
      const rampEndAt = totalLen - rampEnd
      if (
        rampEnd > 0 &&
        rampEndAt > d0 + 0.5 &&
        rampEndAt < d1 - 0.5 &&
        Math.abs(rampEndAt - rampStart) > 0.5
      )
        cuts.push(rampEndAt)
      cuts.push(d1)
      cuts.sort((u, v) => u - v)
      // Subdivide each span into <= 75m pieces so tiles keep tight bounds.
      const stops = [d0]
      for (let c = 1; c < cuts.length; c++) {
        const s0 = cuts[c - 1],
          s1 = cuts[c]
        const count = Math.ceil((s1 - s0) / 75)
        for (let n = 1; n <= count; n++) stops.push(s0 + ((s1 - s0) * n) / count)
      }
      let prev = a
      let prevD = d0
      for (let n = 1; n < stops.length; n++) {
        const curD = stops[n]
        const t = (curD - d0) / distance
        const next =
          n === stops.length - 1
            ? b
            : {
                id: id + '-' + i + '-' + n,
                x: a.x + (b.x - a.x) * t,
                z: a.z + (b.z - a.z) * t,
              }
        const owner = bucket((prev.x + next.x) / 2, (prev.z + next.z) / 2)
        const segment = {
          ...road,
          way: id,
          a: prev,
          b: next,
          length: curD - prevD,
          water,
          bridge,
          level,
          yA: elevAt(prevD),
          yB: elevAt(curD),
        }
        if (road.dragonBridge && next.x > prev.x)
          segment.dragonStart = prev.x - (108.2252 - region.lon) * region.dx
        if (road.suspension) segment.chainStart = prevD
        owner?.roads.push(segment)
        // A long station building can reach far out of its tile.
        if (road.rail && !tunnel)
          for (const tile of buckets.values()) {
            const [west, north, east, south] = tile.bounds
            if (
              Math.max(prev.x, next.x) > west - size &&
              Math.min(prev.x, next.x) < east + size &&
              Math.max(prev.z, next.z) > north - size &&
              Math.min(prev.z, next.z) < south + size
            )
              tile.rails.push(segment)
          }
        // Include neighboring roads and waterways for junctions and tree
        // placement even when the segment's owner is already cached.
        if ((road.base || water || road.rail || road.footbridge) && !tunnel) {
          // A 75 m segment can extend 37.5 m beyond its midpoint's tile.
          const pad = chunkMargin
          const minI = Math.floor((Math.min(prev.x, next.x) - pad) / size)
          const maxI = Math.floor((Math.max(prev.x, next.x) + pad) / size)
          const minJ = Math.floor((Math.min(prev.z, next.z) - pad) / size)
          const maxJ = Math.floor((Math.max(prev.z, next.z) + pad) / size)
          for (let ix = minI; ix <= maxI; ix++)
            for (let iz = minJ; iz <= maxJ; iz++) buckets.get(ix + ',' + iz)?.nearby.push(segment)
        }
        prev = next
        prevD = curD
      }
    }
  }
  return buckets
}
