import { brands } from './brands.js'

// Artistic weights for people and traffic, keyed by country-coder IDs. Look
// through local overrides and UN M49 areas from narrowest to broadest.
const skinWeights = new Map([
  ['VN', [44, 38, 14, 4]],
  ['TH', [32, 45, 18, 5]],
  ['030', [51, 35, 10, 4]], // Eastern Asia
  ['035', [32, 42, 20, 6]], // South-eastern Asia
  ['034', [12, 30, 39, 19]], // Southern Asia
  ['143', [34, 40, 20, 6]], // Central Asia
  ['145', [24, 40, 26, 10]], // Western Asia
  ['142', [38, 36, 18, 8]], // Asia
  ['015', [17, 38, 31, 14]], // Northern Africa
  ['202', [6, 12, 32, 50]], // Sub-Saharan Africa
  ['002', [10, 20, 35, 35]], // Africa
  ['150', [55, 26, 12, 7]], // Europe
  ['021', [39, 27, 19, 15]], // Northern America
  ['013', [19, 37, 32, 12]], // Central America
  ['029', [13, 21, 33, 33]], // Caribbean
  ['005', [24, 33, 29, 14]], // South America
  ['019', [28, 29, 25, 18]], // Americas
  ['053', [43, 29, 18, 10]], // Australia and New Zealand
  ['009', [12, 25, 38, 25]], // Pacific islands
])

export function skinWeightsFor(codes = []) {
  for (const code of codes) {
    if (skinWeights.has(code)) return skinWeights.get(code)
  }
  return [1, 1, 1, 1]
}

export function skinTone(weights, sample) {
  let pick = sample * weights.reduce((sum, weight) => sum + weight, 0)
  for (let i = 0; i < weights.length - 1; i++) {
    if (pick < weights[i]) return i
    pick -= weights[i]
  }
  return weights.length - 1
}

// Shares of mixed traffic, then relative weights of each body style. The wardrobe
// names a set of outfits, so clothes of one country do not appear in another.
const world = {
  wardrobe: 'world',
  brands: brands.world,
  bikes: 0.32,
  cyclos: 0,
  tuktuks: 0,
  pillions: 0.08,
  fullHelmets: 0.7,
  cars: { sedan: 30, suv: 28, hatch: 18, mpv: 8, pickup: 8, taxi: 8 },
  frames: { scooter: 35, sport: 22, retro: 15, wave: 8, cub: 8, delivery: 7, ebike: 5 },
}
const mixes = new Map([
  [
    'VN',
    {
      wardrobe: 'vietnam',
      uniform: 'scarf',
      honks: { bike: 'Bíp bíp!', car: 'Tin tin!', bus: 'Píiiip!' },
      brands: brands.VN,
      bikes: 0.75,
      cyclos: 0.03,
      tuktuks: 0,
      pillions: 0.22,
      fullHelmets: 0.08,
      cars: { sedan: 22, suv: 22, mini: 18, hatch: 14, mpv: 12, taxi: 9, pickup: 3 },
      frames: {
        wave: 30,
        scooter: 30,
        delivery: 7,
        biketaxi: 7,
        sport: 8,
        cub: 8,
        retro: 7,
        ebike: 5,
        flowers: 2,
      },
    },
  ],
  [
    'TH',
    {
      wardrobe: 'world',
      brands: brands.TH,
      bikes: 0.5,
      cyclos: 0,
      tuktuks: 0.08,
      pillions: 0.18,
      fullHelmets: 0.4,
      cars: { sedan: 26, pickup: 26, suv: 16, taxi: 14, hatch: 12, mpv: 6 },
      frames: { wave: 34, scooter: 34, delivery: 11, biketaxi: 6, sport: 8, cub: 5, retro: 3 },
    },
  ],
])

export function mixFor(codes = []) {
  for (const code of codes) if (mixes.has(code)) return mixes.get(code)
  return world
}

export function pickBrand(list, sample) {
  return list[
    skinTone(
      list.map((brand) => brand.weight),
      sample,
    )
  ]
}

export function weighted(weights, sample) {
  const names = Object.keys(weights)
  return names[skinTone(Object.values(weights), sample)]
}
