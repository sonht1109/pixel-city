import { mix } from './atmosphere.js'

// Heights separate overlapping fills. Broad land use sits below mapped cover,
// specific surfaces and finally water (0.06 m) and street geometry.
export const islandGround = { color: 0xb9cf96, y: 0.004 }
export const loadingGround = 0xc7c7b5
const residential = { color: 0xd0cabe, y: 0.008 }
const commercial = { color: 0xc5c2ba, y: 0.011 }
const industrial = { color: 0xb8bab8, y: 0.014 }
const farm = { color: 0xc6c688, y: 0.017 }
const earth = { color: 0xd2b693, y: 0.02 }
const park = { color: 0xa5cd83, y: 0.023, trees: true }
const woods = { color: 0x82b575, y: 0.026, trees: true }
const lawn = { color: 0xacd389, y: 0.029 }
const pitch = { color: 0x80c694, y: 0.032 }
const sand = { color: 0xead4a4, y: 0.035 }
const gravel = { color: 0xc5b9a5, y: 0.038 }
const paving = { color: 0xd8ceba, y: 0.041 }
const concrete = { color: 0xc7c8c4, y: 0.044 }
const asphalt = { color: 0x9b9fa4, y: 0.047 }
export const waterGround = { color: 0x60c8e8, y: 0.06 }

const materials = new Map([
  ['grass', lawn],
  ['grassland', lawn],
  ['artificial_turf', pitch],
  ['trees', woods],
  ['wood', woods],
  ['forest', woods],
  ['sand', sand],
  ['earth', earth],
  ['dirt', earth],
  ['ground', earth],
  ['gravel', gravel],
  ['fine_gravel', gravel],
  ['compacted', gravel],
  ['paving_stones', paving],
  ['sett', paving],
  ['cobblestone', paving],
  ['paved', concrete],
  ['concrete', concrete],
  ['concrete:plates', concrete],
  ['asphalt', asphalt],
])

export function groundStyle(t) {
  if (t.natural === 'water' || t.leisure === 'swimming_pool' || t.waterway) return waterGround
  const material = materials.get(t.surface) ?? materials.get(t.landcover)
  if (material) return material
  if (t.natural === 'beach' || t.natural === 'sand') return sand
  if (t.natural === 'bare_rock' || t.natural === 'scree') return gravel
  if (t.natural === 'wood' || t.landuse === 'forest') return woods
  if (t.natural === 'grassland' || ['grass', 'meadow', 'flowerbed'].includes(t.landuse)) return lawn
  if (t.leisure === 'pitch') return pitch
  if (
    ['park', 'garden'].includes(t.leisure) ||
    t.natural === 'scrub' ||
    t.landuse === 'recreation_ground'
  )
    return park
  if (t.amenity === 'parking') return asphalt
  if (t.highway || t.place === 'square' || t.leisure === 'playground') return paving
  if (['farmland', 'orchard', 'vineyard'].includes(t.landuse)) return farm
  if (['construction', 'brownfield', 'quarry'].includes(t.landuse)) return earth
  if (['industrial', 'railway', 'garages'].includes(t.landuse)) return industrial
  if (['commercial', 'retail'].includes(t.landuse)) return commercial
  if (['residential', 'education', 'religious'].includes(t.landuse)) return residential
}

// Estimate only the exposed base plane. Aggregate over the complete neighborhood
// so a tile boundary never produces a visible change of color.
export function baseGround(tiles, tileSize) {
  if (!tiles.length) return loadingGround
  let developed = 0
  for (const { detail, roads } of tiles) {
    developed += detail.footprint
    for (const r of roads) if (r.base && !r.level && !r.bridge) developed += r.width * r.length
  }
  const fraction = developed / (tiles.length * tileSize ** 2)
  // Interpolate between open country and dense city blocks at 2–20% coverage.
  return mix(islandGround.color, 0xcac7bf, Math.max(0, Math.min(1, (fraction - 0.02) / 0.18)))
}
