import { rng } from './map.js'
import { cream, ink } from './palette.js'
import { mixFor, weighted } from './regions.js'

const shirts = [
  0xff6048, 0x468cee, 0xffc432, 0xfff9e9, 0x1ac9a2, 0x9469ed, 0xff7993, 0x33507c, 0x667d62,
]
const light = [0xfff9e9, 0xc7dbe7, 0xffe3ec, 0xfff1c2]
const pastels = [0xffb3cb, 0xb9a5f0, 0xaadcf2, 0xc8e6b0, 0xffe3a3]
const coats = [
  0xad3d42, 0x345586, 0xc27b36, 0x667d62, 0x197679, 0x694886, 0xb54873, 0x374361, 0xd0a56c,
]
const puffers = [0xff9db8, 0xffad26, 0x4da4ff, 0xf04b41, 0x29c4ad, 0xfff1dc, 0x374361]
const slickers = [0xffcf24, 0x14caba, 0xff7043, 0x4da4ff, 0xffbf17, 0xcaea44, 0xf35179, 0x9273fc]
const canopies = [...slickers, 0x5b6274, 0x374361]
const knits = [0xf04b41, 0x197679, 0xffc432, 0x345586, 0xfff1dc, 0xb54873, 0x3d5a45, 0x9469ed]
const skirts = [0x468cee, 0xff7043, 0xfff9e9, 0x374361, 0xb54873, 0x197679, 0xffc432]
const silks = [0xf35179, 0xfff9e9, 0x9469ed, 0x4da4ff, 0xffc432, 0x1ac9a2]
const trousers = [0x2a2f42, 0x33507c, 0x4a4038, 0x374361]
const denim = [0x4a72ad, 0x345586]
const chinos = [0xc9a36b, 0x7c8798, 0x4a4038]
const suits = [0x345586, 0x374361, 0x5b6274, 0x2a2f42]
const leather = [0xad3d42, 0x4a2f25, 0x374361, 0xc9a36b]
const hairs = [0x312336, 0x282437, 0x64352b, 0xaf5d39]
const straw = [0xf04b41, 0x33507c, 0xfff8e6]
const brown = [0x8a5a3c, 0x4a2f25, 0x5b6274]
const tights = 0x2b2438

// Each entry has a weight for each outfit set in this order, then a look. Lists hold choices. "sun" marks gear that people wear only in sunshine.
const sets = ['world', 'vietnam']
const looks = {
  hot: {
    women: [
      [3, 2, { cut: 'tank', top: shirts, bottom: 'shorts', legs: denim, hat: [0, 0, 'cap'] }],
      [3, 2, { cut: 'tank', top: skirts, bottom: 'midi', legs: 'top', hat: [0, 'straw'] }],
      [3, 3, { cut: 'tee', top: light, bottom: 'skirt', legs: skirts, hat: [0, 0, 'bucket'] }],
      [2, 2, { cut: 'tee', top: shirts, bottom: 'shorts', legs: denim }],
      [0, 4, { cut: 'sun', top: pastels, bottom: 'midi', legs: pastels, shades: 0.5, sun: true }],
      [0, 1, { cut: 'tee', top: shirts, bottom: 'trousers', legs: trousers, hat: ['nonla'] }],
    ],
    men: [
      [2, 2, { cut: 'tank', top: light, bottom: 'shorts', legs: shirts }],
      [3, 2, { cut: 'aloha', top: coats, trim: shirts, bottom: 'shorts', hat: [0, 'bucket'] }],
      [3, 3, { cut: 'polo', top: shirts, bottom: 'shorts', legs: light, hat: [0, 'cap'] }],
      [3, 3, { cut: 'tee', top: shirts, bottom: 'shorts', legs: denim, hat: [0, 0, 'cap'] }],
      [0, 2, { cut: 'polo', top: coats, bottom: 'trousers', legs: trousers, hat: ['nonla'] }],
    ],
  },
  mild: {
    women: [
      [0, 3, { cut: 'tunic', top: silks, bottom: 'aodai', legs: 'top', hat: ['nonla', 0] }],
      [3, 3, { cut: 'blouse', top: light, trim: shirts, bottom: 'pencil', bag: 'tote' }],
      [3, 2, { cut: 'crop', top: shirts, bottom: 'wide', legs: chinos }],
      [3, 3, { cut: 'tee', top: shirts, bottom: 'midi', legs: skirts }],
      [3, 3, { cut: 'tee', top: light, bottom: 'skirt', legs: skirts, bag: 'backpack' }],
      [2, 2, { cut: 'tee', top: shirts, bottom: 'trousers', legs: denim }],
    ],
    men: [
      [3, 3, { cut: 'office', top: light, trim: coats, bottom: 'trousers', shoes: 0x4a2f25 }],
      [3, 3, { cut: 'tee', top: shirts, bottom: 'trousers', legs: denim, bag: 'backpack' }],
      [2, 1, { cut: 'suit', top: suits, trim: shirts, bottom: 'trousers', legs: 'top' }],
      [3, 3, { cut: 'polo', top: shirts, bottom: 'trousers', legs: chinos, hat: [0, 0, 'cap'] }],
      [0, 1, { cut: 'polo', top: coats, bottom: 'trousers', hat: ['nonla'] }],
    ],
  },
  cool: {
    women: [
      [3, 2, { cut: 'trench', top: coats, bottom: 'trousers', hat: ['beret', 0] }],
      [3, 3, { cut: 'cardigan', top: coats, bottom: 'skirt', legs: skirts, tights }],
      [3, 3, { cut: 'hoodie', top: pastels, bottom: 'skirt', legs: skirts, tights }],
      [3, 3, { cut: 'denim', top: denim, bottom: 'midi', legs: skirts }],
      [2, 2, { cut: 'crop', top: coats, bottom: 'wide', legs: chinos, hat: [0, 'cuffed'] }],
    ],
    men: [
      [3, 3, { cut: 'bomber', top: coats, bottom: 'trousers', hat: [0, 0, 'cuffed'] }],
      [3, 3, { cut: 'hoodie', top: [...suits, ...coats], bottom: 'trousers', hat: [0, 'cap'] }],
      [3, 3, { cut: 'denim', top: denim, bottom: 'trousers', legs: chinos }],
      [2, 1, { cut: 'trench', top: suits, bottom: 'trousers', hat: ['fedora', 0] }],
    ],
  },
  cold: {
    women: [
      [3, 4, { cut: 'puffer', top: puffers, bottom: 'trousers', winter: true }],
      [3, 3, { cut: 'wool', top: coats, trim: knits, bottom: 'trousers', winter: true }],
      [3, 2, { cut: 'parka', top: coats, bottom: 'skirt', legs: skirts, tights, winter: true }],
      [2, 2, { cut: 'classic', top: coats, bottom: 'skirt', legs: skirts, tights, winter: true }],
    ],
    men: [
      [3, 4, { cut: 'puffer', top: puffers, bottom: 'trousers', winter: true }],
      [3, 2, { cut: 'parka', top: coats, bottom: 'trousers', winter: true }],
      [3, 3, { cut: 'wool', top: suits, trim: knits, bottom: 'trousers', winter: true }],
      [2, 3, { cut: 'bomber', top: coats, bottom: 'trousers', winter: true }],
    ],
  },
}
// Clothes for a role have the same weight everywhere, and the bag is part of them.
const workBags = ['briefcase', 'briefcase', 'tote', 'backpack']
const vest = { cut: 'vest', top: light, trim: suits, legs: suits, bag: workBags }
const suit = { cut: 'suit', top: suits, trim: knits, legs: 'top', bag: workBags }
const overcoat = { cut: 'wool', top: suits, trim: knits, bag: workBags, winter: true }
const pencil = { bottom: 'pencil', legs: suits }
const long = { bottom: 'trousers', shoes: 0x4a2f25 }
const blouse = { cut: 'blouse', top: light, ...pencil, bag: workBags }
const shirt = { cut: 'office', top: light, trim: coats, ...long, bag: workBags }
const workwear = {
  hot: { women: [blouse, { ...vest, ...pencil }], men: [shirt, { ...vest, ...long }] },
  mild: {
    women: [blouse, { ...vest, ...pencil }, { ...suit, ...pencil, legs: 'top' }],
    men: [shirt, { ...vest, ...long }, { ...suit, ...long }],
  },
  cool: {
    women: [
      { ...suit, ...long },
      { ...suit, ...pencil, tights },
      { ...vest, ...long },
    ],
    men: [
      { ...suit, ...long },
      { ...vest, ...long },
    ],
  },
  cold: { women: [{ ...overcoat, ...long }], men: [{ ...overcoat, ...long }] },
}

const navy = 0x2c4a8f
const uniforms = {
  // White shirts with the red scarf of a pupil.
  scarf: { trim: 0xe5352b, women: { bottom: 'skirt' }, men: { bottom: 'trousers' } },
  tie: { trim: navy, women: { bottom: 'skirt' }, men: { bottom: 'shorts' } },
}
function uniform({ uniform = 'tie' }, tier, sex) {
  const { trim, [sex]: part } = uniforms[uniform]
  const look = { cut: 'uniform', top: cream, trim, legs: navy, bag: 'backpack', ...part }
  if (tier === 'cool') Object.assign(look, { cut: 'bomber', top: navy })
  if (tier === 'cold') Object.assign(look, { cut: 'puffer', top: navy, winter: true })
  if (tier === 'cool' || tier === 'cold') {
    if (sex === 'women') look.tights = tights
    else look.bottom = 'trousers'
  }
  return look
}

const winterHats = {
  women: ['slouchy', 'ears', 'pom', 'cuffed', 'beret', 'striped'],
  men: ['cuffed', 'pom', 'striped', 'flaps', 'slouchy'],
}
const hatColors = { straw, fedora: brown, flaps: brown }
const hairCuts = {
  women: ['long', 'long', 'pony', 'bob', 'bun', 'twin'],
  men: ['short', 'fade'],
}
// Tall hair would stand through a hat, so it comes down under one.
const flattened = { bun: 'bob', pony: 'long' }

const mild = { tier: 'mild', rain: false, sunny: true }
const tiers = Object.keys(looks)

// Scatter the seed first. Close seeds give close first samples otherwise.
function roll(style, salt) {
  const random = rng(Math.imul(style ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b))
  random()
  return {
    random,
    chance: (p) => random() < p,
    pick: (list) => list[Math.floor(random() * list.length)],
  }
}

// One person keeps the same hair in all weather, and changes only the clothes.
function body(style = 0) {
  const { chance, pick } = roll(style, 0)
  const sex = chance(0.5) ? 'women' : 'men'
  return { sex, hair: pick(hairCuts[sex]), hairColor: pick(hairs), tie: pick(knits) }
}

function looksFor(role, mix, tier, sex) {
  if (role === 'worker') return workwear[tier][sex]
  return role === 'student' ? [uniform(mix, tier, sex)] : null
}

export function dress({ style, mix = mixFor(), role }, { tier, rain, sunny }) {
  const person = body(style)
  const { sex } = person
  const { random, chance, pick } = roll(style, 1 + tiers.indexOf(tier))
  const choose = (value, other) => {
    const list = value ?? other
    return Array.isArray(list) ? pick(list) : list
  }
  const cape = rain ? random() : 1
  const [ponchos, hoods] = mix.wardrobe === 'vietnam' ? [0.32, 0.45] : [0.08, 0.35]
  const gloves = tier === 'cold' ? ink : undefined
  const own = looksFor(role, mix, tier, sex)
  // Office workers bring an umbrella, so their clothes and bags stay visible.
  if (cape < hoods && role !== 'worker')
    return {
      ...person,
      cut: cape < ponchos ? 'poncho' : 'slicker',
      top: pick(slickers),
      trim: cream,
      bottom: 'trousers',
      legs: pick(trousers),
      shoes: pick(slickers),
      gloves,
      bag: role === 'student' && cape >= ponchos ? 'backpack' : undefined,
      bagColor: pick(puffers),
    }

  const options = looks[tier][sex].filter(([, , look]) => !look.sun || (sunny && !rain))
  const [, , casual] =
    options[
      weighted(
        options.map((option) => option[sets.indexOf(mix.wardrobe)]),
        random(),
      )
    ]
  const look = own ? pick(own) : casual
  const top = choose(look.top)
  let hat = look.winter ? pick(winterHats[sex]) : choose(look.hat, 0)
  // Wide or tall hats do not fit below an umbrella.
  if (rain && hat !== 'cuffed') hat = look.winter ? 'cuffed' : 0
  if (hat === 'straw' && !sunny) hat = 0
  return {
    ...person,
    hair: hat ? (flattened[person.hair] ?? person.hair) : person.hair,
    cut: look.cut,
    top,
    trim: choose(look.trim, cream),
    bottom: look.bottom,
    legs: look.legs === 'top' ? top : choose(look.legs, trousers),
    tights: look.tights,
    shoes: look.shoes ?? (tier === 'cold' ? pick(leather) : cream),
    gloves,
    hat,
    hatColor: choose(hatColors[hat], knits),
    hatTrim: hat === 'flaps' ? 0xe8d2ae : cream,
    shades: sunny && !rain && chance(look.shades ?? (tier === 'hot' ? 0.3 : 0)),
    bag:
      role === 'shopper' ? 'shopping' : own ? choose(look.bag) : chance(0.5) ? look.bag : undefined,
    bagColor: pick(role === 'student' || role === 'shopper' ? puffers : leather),
    umbrella: rain ? pick(canopies) : undefined,
  }
}

// Clothes for the rider and for one passenger. Everyone on two wheels wears a
// raincoat in rain. Bike taxis lend the passenger a helmet, and a coat in rain.
export function ride(
  { style, mix = mixFor(), model, brand, racer, emergency },
  { tier, rain, sunny },
) {
  const vietnamese = mix.wardrobe === 'vietnam'
  const seat = (offset) => {
    const { sex, hair, hairColor } = body(style + offset)
    const { chance, pick } = roll(style + offset, 1 + tiers.indexOf(tier))
    const woman = sex === 'women'
    const cold = tier === 'cold'
    const full = chance(model === 'sport' ? 0.8 : mix.fullHelmets)
    const o = {
      hairColor,
      longHair: woman && hair !== 'bob' && hair !== 'bun',
      helmet: full ? 'full' : 'half',
      hatColor: pick([cream, cream, ...knits]),
      legs: pick([...trousers, ...denim]),
      top: pick(tier === 'cold' || tier === 'cool' ? coats : shirts),
      bulky: cold || rain,
      gloves: cold ? ink : undefined,
    }
    const covered = chance(woman ? 0.55 : 0.3)
    if (vietnamese && covered && !full) o.mask = pick([cream, 0xaadcf2, 0x374361])
    if (rain) {
      o.top = pick(slickers)
      o.raincoat = chance(vietnamese ? 0.8 : 0.4) ? 'cape' : 'jacket'
    } else if (cold) o.scarf = pick(knits)
    else if (woman && vietnamese && tier === 'hot' && sunny && covered) {
      // The hooded sun jacket comes with a wrap skirt over the knees.
      o.top = pick(pastels)
      o.skirt = pick(denim)
      o.hood = !full
      o.longHair = false
    } else if (woman && chance(0.4)) {
      o.skirt = pick(skirts)
      if (tier === 'cool') o.tights = tights
    }
    return o
  }
  const [rider, passenger] = [seat(0), seat(0x51ed27)]
  if (brand) {
    const uniform = { top: brand.color, hatColor: brand.color }
    Object.assign(rider, uniform, { skirt: undefined, hood: false })
    Object.assign(passenger, rain ? uniform : { hatColor: brand.color })
  }
  if (racer)
    Object.assign(rider, {
      helmet: 'bare',
      hatColor: rider.hairColor,
      hood: false,
      mask: undefined,
    })
  if (emergency)
    Object.assign(rider, {
      helmet: 'full',
      hatColor: cream,
      top: 0x184184,
      legs: ink,
      skirt: undefined,
    })
  return [rider, passenger]
}

// Weather changes the clothing object. Until then an actor keeps the same clothes.
export function worn(actor, clothing = mild, make) {
  if (actor.wornFor !== clothing) {
    actor.worn = make(actor, clothing)
    actor.wornFor = clothing
  }
  return actor.worn
}
