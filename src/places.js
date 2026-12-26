// The map service adds this tag when a building takes its name from a nearby place.
export const addedNameTag = 'pixel:name'

// Height in metres used for tall façades and the local skyline.
export const tallBuildingHeight = 42

/**
 * Read the shops that the map service found in a building. Each item is
 * [name, kind, latitude, longitude, rank]. Skip items that are not valid.
 */
export function placeShops(tags) {
  const list = tags['pixel:shops']
  if (!Array.isArray(list)) return []
  return list
    .filter(
      (item) =>
        Array.isArray(item) &&
        typeof item[0] === 'string' &&
        item[0].trim() &&
        [item[2], item[3], item[4]].every(Number.isFinite),
    )
    .map(([name, kind, lat, lon, rank]) => ({ name: name.trim(), kind, lat, lon, rank }))
}

const placeKeys = [
  'amenity',
  'shop',
  'tourism',
  'office',
  'healthcare',
  'craft',
  'historic',
  'religion',
  'railway',
  'public_transport',
]

const buildingKinds = {
  station: ['train_station', 'transportation', 'station', 'halt'],
  temple: [
    'temple',
    'church',
    'chapel',
    'cathedral',
    'mosque',
    'pagoda',
    'shrine',
    'pavilion',
    'religious',
  ],
  hospital: ['hospital', 'clinic'],
  school: ['school', 'university', 'college', 'kindergarten'],
  hotel: ['hotel'],
  industrial: [
    'warehouse',
    'industrial',
    'factory',
    'manufacture',
    'garage',
    'garages',
    'hangar',
    'depot',
    'service',
    'silo',
  ],
}

// These building types often hold another use, so place tags come first.
const looseKinds = {
  shop: ['retail', 'mall', 'supermarket', 'kiosk', 'shop'],
  office: ['office', 'commercial', 'government', 'civic', 'public'],
  residential: [
    'residential',
    'apartments',
    'house',
    'detached',
    'semidetached_house',
    'terrace',
    'dormitory',
    'bungalow',
    'villa',
    'hut',
    'cabin',
    'chalet',
  ],
}

const amenities = {
  station: ['bus_station', 'ferry_terminal'],
  temple: ['place_of_worship', 'monastery'],
  hospital: ['hospital', 'clinic', 'doctors'],
  school: ['school', 'university', 'college', 'kindergarten'],
  market: ['marketplace'],
  fuel: ['fuel'],
  bank: ['bank'],
  food: ['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'ice_cream', 'food_court', 'biergarten'],
  shop: ['pharmacy'],
}

function invert(groups) {
  const map = new Map()
  for (const [category, values] of Object.entries(groups))
    for (const value of values) map.set(value, category)
  return map
}

const byKind = invert(buildingKinds)
const byLooseKind = invert(looseKinds)
const byAmenity = invert(amenities)
const used = (value) => !!value && value !== 'no' && value !== 'vacant'

export function buildingKind(t) {
  return t['building:part'] && t['building:part'] !== 'yes' ? t['building:part'] : t.building
}

/** Resolve the common design of a building from mapped and merged tags. */
export function placeCategory(t) {
  const kind = buildingKind(t)
  if (byKind.has(kind)) return byKind.get(kind)
  if (t.railway === 'station' || t.public_transport === 'station') return 'station'
  if (byAmenity.has(t.amenity)) return byAmenity.get(t.amenity)
  if (['hospital', 'clinic', 'doctor'].includes(t.healthcare)) return 'hospital'
  if (['hotel', 'hostel', 'guest_house', 'motel', 'apartment'].includes(t.tourism)) return 'hotel'
  if (['museum', 'attraction', 'gallery'].includes(t.tourism)) return 'landmark'
  if (used(t.shop) || used(t.craft)) return 'shop'
  if (used(t.office)) return 'office'
  if (used(t.historic)) return 'landmark'
  return byLooseKind.get(kind) || 'generic'
}

const placeUses = {
  office: ['work'],
  bank: ['work'],
  hospital: ['work'],
  industrial: ['work'],
  school: ['school'],
  food: ['food', 'shop'],
  shop: ['shop'],
  market: ['food', 'shop'],
  residential: ['home'],
  // Guests and passengers start and end their day here.
  hotel: ['home'],
  station: ['home'],
}
const malls = ['mall', 'department_store', 'supermarket']

/**
 * Why people walk to a building, and how many it attracts. A building without a
 * known use counts as an office when it is large, and as a home when it is small.
 */
export function buildingUses(t, { area, h, shops = [], campus = false }) {
  const kind = buildingKind(t)
  if (['roof', 'carport', 'construction', 'ruins'].includes(kind)) return { uses: [], size: 0 }
  let category = placeCategory(t)
  if (campus && category === 'generic') category = campus === 'hospital' ? 'hospital' : 'school'
  const own =
    category === 'generic' ? [area >= 450 || h >= 24 ? 'work' : 'home'] : placeUses[category]
  const uses = new Set(own)
  for (const shop of shops) for (const use of placeUses[shop.kind] ?? ['shop']) uses.add(use)
  const popular = malls.includes(t.shop) || malls.includes(kind)
  // Ordinary houses stay off the collection route even with a tall estimated roof.
  const house =
    looseKinds.residential.includes(kind) &&
    !['apartments', 'residential', 'dormitory'].includes(kind)
  const needsBin = category === 'school' || category === 'hospital' || (h >= 20 && !house)
  return { uses: [...uses], size: Math.round(Math.sqrt(area * h)) * (popular ? 4 : 1), needsBin }
}

/** A building part without its own use follows the building that contains it. */
export function inheritPlace(tags, parent) {
  if (!parent || placeKeys.some((key) => tags[key])) return {}
  return Object.fromEntries(placeKeys.filter((key) => parent[key]).map((key) => [key, parent[key]]))
}

/**
 * Common designs. Colors apply only when the map has none. `front` adds details
 * on the street side: an awning, a sign band, an entrance canopy or a cross.
 */
export const placeDesigns = {
  hotel: {
    walls: [0xfbeed8, 0xf6e2c4, 0xf4ead9, 0xefe0d2],
    roofs: [0xc98f5a, 0xb9855d, 0xd7a56a],
    front: 'entrance',
    accent: 0xc98a2e,
    sign: '#8a4b16',
  },
  food: {
    walls: [0xffe2bd, 0xffd3a8, 0xffedcf, 0xfbd9c0],
    front: 'awning',
    accent: 0xe2553a,
    sign: '#b5341f',
  },
  shop: {
    walls: [0xfff1c9, 0xd9f0ee, 0xfbdde0, 0xe3ecfb, 0xf6f3ea],
    front: 'awning',
    accent: 0x2f9d8f,
    sign: '#17695f',
  },
  hospital: {
    walls: [0xf8fbfb, 0xf1f6f7, 0xfafaf5],
    roofs: [0xb9cfd6, 0xc9d9dd],
    front: 'cross',
    accent: 0xd93a3a,
    sign: '#b3262b',
  },
  school: {
    walls: [0xffe08f, 0xffd98a, 0xfbe3a6],
    roofs: [0xc9653f, 0xd2744a],
    front: 'entrance',
    accent: 0xb4552f,
    sign: '#8b3f1f',
  },
  market: {
    walls: [0xf7dfb8, 0xf3d2a2, 0xefdcc0],
    roofs: [0xc7703f, 0xb86542, 0x5f9a86],
    front: 'awning',
    accent: 0xdc8b32,
    sign: '#94530f',
  },
  bank: {
    walls: [0xeaf0f5, 0xe1e9f0, 0xf1f3f3],
    roofs: [0x8fa9c0, 0x9db4c6],
    front: 'band',
    accent: 0x2b5fa5,
    sign: '#1c4684',
  },
  office: { front: 'none' },
  fuel: {
    walls: [0xf4f6f4, 0xe9efee],
    roofs: [0xe4e9ea, 0xd6dee1],
    front: 'band',
    accent: 0x2f8f57,
    sign: '#1f6b3f',
  },
  landmark: {
    walls: [0xf3e6c8, 0xeddcb8, 0xf5ecd8],
    roofs: [0xb5623f, 0x8f7a5c],
    front: 'none',
    sign: '#6a4a1d',
  },
}

const signColors = { station: '#155e6b', convenience: '#0b6b3a' }

export function signPalette(kind) {
  const background = signColors[kind] || placeDesigns[kind]?.sign || '#1e3f7a'
  return { background, text: '#fff8e7', trim: 0xf4ead2 }
}

export const signKind = (category) =>
  category === 'station' || placeDesigns[category]?.sign ? category : 'building'

/** Estimate floors for a building without a mapped height. */
export function estimateFloors(category, kind, area, random) {
  if (category === 'market' || category === 'fuel') return 1 + Math.floor(random() * 2)
  if (category === 'school') return 3 + Math.floor(random() * 2)
  if (category === 'hospital') return (area > 450 ? 4 : 3) + Math.floor(random() * 3)
  // Hotels on narrow plots stay close to the height of the houses around them.
  if (category === 'hotel' && area < 250) return 4 + Math.floor(random() * 4)
  const tower =
    category === 'hotel' || ['apartments', 'office', 'commercial', 'hotel'].includes(kind)
  return (tower ? 6 : area > 450 ? 4 : 2) + Math.floor(random() * (tower ? 6 : 3))
}

const tubeWalls = [0xffe29a, 0xf9d7a0, 0xcfe6dc, 0xf5c9ab, 0xe6ddf0, 0xfff0d0]

/**
 * Vary buildings without a known use. Narrow, deep houses get bright fronts, and
 * some small, low houses get a pitched roof.
 */
export function genericDesign({ area, aspect, frontage, levels }, seed) {
  // Mix the ID so that neighbors with consecutive IDs differ.
  const hash = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) >>> 0
  const roll = (hash >>> 8) % 100
  if (aspect >= 2.2 && area < 180 && frontage < 8)
    return { wall: tubeWalls[hash % tubeWalls.length] }
  if (area < 160 && aspect < 1.7 && levels <= 3 && roll < 35)
    return { roofShape: roll < 18 ? 'hipped' : 'gabled' }
  return {}
}
