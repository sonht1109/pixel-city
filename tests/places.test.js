import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyBuilding, scenery, signLayout } from '../src/geometry.js'
import { metres, placeName, splitMap } from '../src/map.js'
import {
  buildingUses,
  estimateFloors,
  genericDesign,
  inheritPlace,
  placeCategory,
  placeShops,
  signPalette,
} from '../src/places.js'
import { signAtlas } from '../src/view.js'

const rect = (cx, cz, w, d) => [
  { x: cx - w / 2, z: cz - d / 2 },
  { x: cx + w / 2, z: cz - d / 2 },
  { x: cx + w / 2, z: cz + d / 2 },
  { x: cx - w / 2, z: cz + d / 2 },
]
const shape = (id, tags, x = 0, z = 0, w = 12, d = 10) => ({
  id,
  x,
  z,
  path: rect(x, z, w, d),
  tags: { height: '10', ...tags },
})
const boxesOf = (color, { boxes }) => {
  const found = []
  for (let i = 0; i < boxes.length; i += 8)
    if (boxes[i + 7] === color) found.push([...boxes.subarray(i, i + 8)])
  return found
}

test('mapped and merged tags resolve to one building category', () => {
  const cases = [
    [{ building: 'transportation' }, 'station'],
    [{ building: 'yes', amenity: 'place_of_worship' }, 'temple'],
    [{ building: 'yes', amenity: 'cafe', 'pixel:place': 'food' }, 'food'],
    [{ building: 'yes', tourism: 'guest_house' }, 'hotel'],
    [{ building: 'yes', healthcare: 'clinic' }, 'hospital'],
    [{ building: 'hospital', amenity: 'cafe' }, 'hospital'],
    [{ building: 'commercial', shop: 'books' }, 'shop'],
    [{ building: 'commercial' }, 'office'],
    [{ building: 'yes', shop: 'vacant' }, 'generic'],
    [{ building: 'warehouse' }, 'industrial'],
    [{ building: 'house' }, 'residential'],
    [{ building: 'yes', amenity: 'parking' }, 'generic'],
    [{}, 'generic'],
  ]
  for (const [tags, expected] of cases) assert.equal(placeCategory(tags), expected)
  assert.deepEqual(inheritPlace({ 'building:part': 'yes' }, { shop: 'gift', name: 'A' }), {
    shop: 'gift',
  })
  assert.deepEqual(inheritPlace({ amenity: 'bank' }, { shop: 'gift' }), {})
})

test('a building gets its uses from its tags, size, shops and school grounds', () => {
  const small = { area: 80, h: 10 }
  const uses = (tags, extra) => buildingUses({ building: 'yes', ...tags }, { ...small, ...extra })
  for (const [tags, extra, expected] of [
    [{}, {}, ['home']],
    [{}, { area: 600 }, ['work']],
    [{}, { h: 40 }, ['work']],
    [{}, { campus: true }, ['school']],
    [{ amenity: 'cafe' }, { campus: true }, ['food', 'shop']],
    [{ building: 'office' }, {}, ['work']],
    [{ amenity: 'school' }, {}, ['school']],
    [{ shop: 'clothes' }, {}, ['shop']],
    [{}, { shops: [{ kind: 'food' }] }, ['home', 'food', 'shop']],
    [{}, { shops: [{ kind: 'convenience' }] }, ['home', 'shop']],
    [{ building: 'roof' }, {}, []],
    [{ amenity: 'place_of_worship' }, {}, []],
  ])
    assert.deepEqual(uses(tags, extra).uses, expected)
  assert.ok(uses({ shop: 'mall' }).size > uses({ shop: 'clothes' }).size)

  const at = (lat, lon) => [lat, lon]
  const nodes = { 1: at(-3e-4, -3e-4), 2: at(-3e-4, 3e-4), 3: at(3e-4, 3e-4), 4: at(3e-4, -3e-4) }
  Object.assign(nodes, { 5: at(0, 0), 6: at(0, 1e-4), 7: at(1e-4, 1e-4), 8: at(1e-4, 0) })
  const data = {
    nodes,
    turns: [],
    ways: [
      [1, [1, 2, 3, 4, 1], { amenity: 'school' }],
      [2, [5, 6, 7, 8, 5], { building: 'yes' }],
    ],
  }
  const tile = { id: '0,-1', i: 0, j: -1 }
  const region = { lat: 0, lon: 0, dx: metres }
  const [building] = scenery(splitMap(data, region, [tile]).get(tile.id)).buildings
  assert.deepEqual(building.uses, ['school'])
  data.ways[0][2].amenity = 'hospital'
  const hospital = scenery(splitMap(data, region, [tile]).get(tile.id))
  assert.deepEqual(hospital.buildings[0].uses, ['work'])
  assert.equal(hospital.bins.length, 1)
})

test('category colors yield to mapped colors, materials and roof shapes', () => {
  const at = (tags) => classifyBuilding({ building: 'yes', ...tags }, 10, 3, () => 0)
  assert.equal(at({ amenity: 'hospital' }).wall, 0xf8fbfb)
  assert.equal(at({ amenity: 'hospital', 'building:colour': '#8ec7e8' }).wall, 0x8ec7e8)
  assert.equal(at({ amenity: 'marketplace' }).style, 'industrial')
  assert.equal(at({ amenity: 'marketplace', 'building:material': 'brick' }).style, 'facade')
  assert.equal(at({ amenity: 'place_of_worship' }).roofShape, 'hipped')
  assert.equal(at({ amenity: 'place_of_worship', religion: 'muslim' }).roofShape, 'dome')
  assert.equal(at({ amenity: 'place_of_worship', 'roof:shape': 'flat' }).roofShape, 'flat')
})

test('unknown buildings vary by footprint and stay the same across rebuilds', () => {
  const tube = { area: 70, aspect: 4, frontage: 4, levels: 4 }
  const cottage = { area: 80, aspect: 1.1, frontage: 8, levels: 2 }
  const ids = Array.from({ length: 200 }, (_, i) => i + 1)
  assert.ok(new Set(ids.map((id) => genericDesign(tube, id).wall)).size > 3)
  const roofs = ids.map((id) => genericDesign(cottage, id).roofShape)
  assert.deepEqual(new Set(roofs), new Set(['hipped', 'gabled', undefined]))
  assert.deepEqual(
    roofs,
    ids.map((id) => genericDesign(cottage, id).roofShape),
  )
  // A wall variation must not change the roof color.
  const roof = (footprint) => {
    const draws = [0, 0.9]
    return classifyBuilding({ building: 'yes' }, 13, 4, () => draws.shift(), footprint).roof
  }
  assert.equal(roof({ id: 1, ...tube }), roof())
  assert.equal(
    estimateFloors('hotel', 'yes', 80, () => 0.99),
    7,
  )
  assert.equal(
    estimateFloors('hotel', 'yes', 900, () => 0.99),
    11,
  )
  assert.deepEqual(genericDesign({ area: 900, aspect: 1.2, frontage: 28, levels: 4 }, 5), {})
})

test('a shop awning and its sign hang on the wall that faces the street', () => {
  const road = (z) => ({
    a: { x: -40, z },
    b: { x: 40, z },
    base: 6,
    width: 6,
    level: 0,
    length: 80,
  })
  for (const z of [-12, 12]) {
    const nearby = [road(z)]
    const shop = scenery({
      shapes: [shape(1, { building: 'yes', shop: 'gift', name: 'Gift' })],
      trees: [],
      nearby,
    })
    const awnings = boxesOf(0x2f9d8f, shop)
    assert.equal(awnings.length, 2)
    for (const [x, , bz] of awnings) {
      assert.ok(Math.abs(x) < 0.01)
      assert.ok(bz * Math.sign(z) > 5 && bz * Math.sign(z) < 6.5)
    }
    // The name hangs on the same wall, above the awning, and faces the road.
    const [sign] = shop.signs
    assert.ok(sign.z * Math.sign(z) > 5 && sign.z * Math.sign(z) < 5.5)
    assert.ok(sign.y > 2.73)
    assert.equal(Math.sign(-Math.cos(sign.angle)), Math.sign(z))
  }
  const plain = scenery({ shapes: [shape(1, { building: 'yes' })], trees: [] })
  assert.equal(boxesOf(0x2f9d8f, plain).length, 0)
  const canopy = scenery({ shapes: [shape(1, { building: 'roof', amenity: 'fuel' })], trees: [] })
  assert.equal(boxesOf(0x2f8f57, canopy).length, 0)
})

const street = (z, major = false) => ({
  a: { x: -60, z },
  b: { x: 60, z },
  base: major ? 10 : 5,
  width: major ? 14 : 5,
  level: 0,
  length: 120,
  major,
})
// The direction a sign faces, as the sign of z.
const facing = (sign) => Math.sign(-Math.cos(sign.angle))

test('a sign faces the main road when a lane on the other side is closer', () => {
  const lane = street(-10)
  const signsOf = (tags, nearby) => scenery({ shapes: [shape(1, tags)], trees: [], nearby }).signs
  for (const tags of [
    { building: 'yes', shop: 'gift', name: 'Gift' },
    { building: 'apartments', name: 'Tower', height: '40' },
  ]) {
    assert.equal(facing(signsOf(tags, [lane, street(20, true)])[0]), 1)
    assert.equal(facing(signsOf(tags, [lane, street(20)])[0]), -1)
    // A far main road does not win.
    assert.equal(facing(signsOf(tags, [lane, street(58, true)])[0]), -1)
  }
})

test('only a large building repeats its name on the opposite side', () => {
  const signsOf = (tags, others = []) =>
    scenery({ shapes: [shape(1, tags), ...others], trees: [], nearby: [street(20)] }).signs
  const tower = { building: 'office', name: 'Tower', height: '40' }
  const both = signsOf(tower)
  assert.deepEqual(both.map(facing), [1, -1])
  assert.equal(signsOf({ building: 'yes', name: 'House' }).length, 1)
  assert.equal(signsOf({ ...tower, shop: 'gift' }).length, 1)
  // A neighbor that is as high covers the back wall. A low neighbor does not.
  const neighbor = (height) => shape(2, { building: 'yes', height }, 0, -10)
  assert.equal(signsOf(tower, [neighbor('40')]).length, 1)
  assert.equal(signsOf(tower, [neighbor('8')]).length, 2)
  // Second signs do not use the space of other names.
  const many = Array.from({ length: 47 }, (_, i) =>
    shape(i + 10, { building: 'yes', name: 'House ' + i }, (i + 2) * 30),
  )
  const full = signsOf(tower, many)
  assert.equal(full.length, 48)
  assert.equal(new Set(full.map((s) => s.name)).size, 48)
})

test('a covered street wall gives its sign to the next wall', () => {
  const { signs } = scenery({
    shapes: [
      shape(1, { building: 'yes', name: 'House' }),
      shape(2, { building: 'yes', height: '12' }, 0, 10),
    ],
    trees: [],
    nearby: [street(20)],
  })
  assert.notEqual(facing(signs[0]), 1)
})

const shopAt = (name, x, rank = 2, kind = 'shop', z = 4) => ({ name, kind, x, z, rank })

test('shops get street signs that do not overlap or change the building', () => {
  const plain = shape(1, { building: 'apartments', height: '30', name: 'Tower' }, 0, 0, 40, 10)
  const shops = [
    shopAt('7-Eleven', 0, 0, 'convenience'),
    shopAt('Coffee', 1),
    shopAt('Bakery', -1),
    shopAt('Pharmacy with a long name', 2),
  ]
  const build = (extra) =>
    scenery({ shapes: [{ ...plain, ...extra }], trees: [], nearby: [street(12)] })
  const before = build({})
  const after = build({ shops })
  assert.deepEqual(after.facade, before.facade)
  assert.deepEqual(after.signs.slice(0, 2), before.signs)
  const added = after.signs.slice(2)
  assert.deepEqual(
    added.map((s) => s.name),
    shops.map((s) => s.name),
  )
  assert.equal(added[0].kind, 'convenience')
  assert.ok(Math.abs(added[0].x) < 0.01)
  for (const sign of added) {
    assert.equal(facing(sign), 1)
    assert.ok(sign.y > 2 && sign.y + sign.height < 6)
    assert.ok(Math.abs(sign.x) + sign.width / 2 <= 20)
    for (const other of added)
      if (other !== sign)
        assert.ok(Math.abs(sign.x - other.x) >= (sign.width + other.width) / 2 + 0.2)
  }
  assert.equal(
    build({ shops, tags: { ...plain.tags, building: 'roof', name: '' } }).signs.length,
    0,
  )
})

test('a shop sign keeps clear of the name and the awning of a shopfront', () => {
  const tags = { building: 'yes', shop: 'gift', name: 'Gift', height: '4.4' }
  const built = (width) =>
    scenery({
      shapes: [{ ...shape(1, tags, 0, 0, width, 30), shops: [shopAt('Coffee', 0, 2, 'food', 15)] }],
      trees: [],
      nearby: [street(20)],
    }).signs
  // The name board uses the full width of a narrow front.
  assert.deepEqual(
    built(5)
      .filter((s) => facing(s) === 1)
      .map((s) => s.name),
    ['Gift'],
  )
  const [name, shop] = built(24)
  assert.ok(Math.abs(name.x - shop.x) >= (name.width + shop.width) / 2 + 0.2)
  assert.ok(shop.y >= 2.73)
})

test('a dense tile shows convenience stores first and limits shop signs', () => {
  const shapes = Array.from({ length: 70 }, (_, i) => ({
    ...shape(i + 1, { building: 'house' }, i * 20),
    shops: [i < 60 ? shopAt('Cafe ' + i, i * 20, 4, 'food') : shopAt('Mart ' + i, i * 20, 0)],
  }))
  const { signs } = scenery({ shapes, trees: [] })
  assert.equal(signs.length, 48)
  assert.ok(signs.slice(0, 10).every((s) => s.name.startsWith('Mart')))
})

test('the texture of a full tile stays within the limit of mobile GPUs', () => {
  for (const [lines, width, height] of [
    [1, 14, 0.7],
    [2, 20, 3.74],
    [2, 14, 1.19],
  ]) {
    const signs = Array.from({ length: 96 }, () => ({ lines: Array(lines), width, height }))
    const atlas = signAtlas(signs)
    assert.ok(atlas.width <= 4096 && atlas.height <= 4096)
  }
})

test('shops from the map service become points near their building', () => {
  const shop = ['7-Eleven', 'convenience', 0.0001, 0.0002, 0]
  const bad = [null, 'x', [], ['', 'shop', 0, 0, 0], ['A', 'shop', null, 0, 0], ['B', 'shop', 0, 0]]
  assert.equal(placeShops({ 'pixel:shops': [...bad, shop] }).length, 1)
  for (const value of [undefined, 'text', {}, 3])
    assert.deepEqual(placeShops({ 'pixel:shops': value }), [])
  const data = {
    nodes: { 1: [0, 0.0001], 2: [0, 0.0003], 3: [0.0002, 0.0003], 4: [0.0002, 0.0001] },
    ways: [[1, [1, 2, 3, 4, 1], { building: 'house', 'pixel:shops': [shop] }]],
    turns: [],
  }
  const region = { lat: 0, lon: 0, dx: metres }
  const tile = splitMap(data, region, [{ id: '0,-1', i: 0, j: -1 }]).get('0,-1')
  const [point] = tile.shapes[0].shops
  assert.equal(point.name, '7-Eleven')
  assert.ok(
    Math.abs(point.x - 0.0002 * metres) < 0.01 && Math.abs(point.z + 0.0001 * metres) < 0.01,
  )
})

test('a dense tile keeps stations and mapped names within the sign limit', () => {
  const shapes = Array.from({ length: 80 }, (_, i) =>
    shape(i + 1, { building: 'yes', shop: 'gift', name: 'Shop ' + i, 'pixel:name': 'osm' }, i * 20),
  )
  shapes.push(shape(900, { building: 'yes', name: 'Mapped' }, 1700))
  shapes.push(shape(901, { building: 'train_station', name: 'Ga' }, 1800))
  const { signs, buildings } = scenery({ shapes, trees: [] })
  assert.equal(buildings.length, 82)
  assert.equal(signs.length, 48)
  assert.deepEqual(
    signs.slice(0, 3).map((s) => [s.name, s.kind]),
    [
      ['Ga', 'station'],
      ['Mapped', 'building'],
      ['Shop 0', 'shop'],
    ],
  )
  assert.notEqual(signPalette('shop').background, signPalette('building').background)
})

test('a long name uses two lines on a narrow wall', () => {
  const name = 'Bánh xèo - Nem cuốn'
  const narrow = signLayout(name, 1.5, 4, 10)
  assert.deepEqual(narrow.lines, ['Bánh xèo', 'Nem cuốn'])
  assert.ok(narrow.width <= 4 && narrow.height > 1.5)
  assert.deepEqual(signLayout(name, 1.5, 14, 10).lines, [name])
  assert.deepEqual(signLayout(name, 1.5, 4, 2).lines, [name])
  assert.deepEqual(signLayout('Supercalifragilistic', 1.5, 4, 10).lines, ['Supercalifragilistic'])
})

test('an added business name does not name the neighborhood', () => {
  const region = { lat: 0, lon: 0, dx: 111320, x: 0, z: 0 }
  const nodes = { 1: [0, 0], 2: [0, 0.0001], 3: [0.0001, 0] }
  const cafe = { building: 'yes', name: 'Cafe', 'pixel:name': 'osm' }
  const ways = [
    [1, [1, 2, 3, 1], cafe],
    [2, [1, 2], { highway: 'residential', name: 'Main Street' }],
  ]
  assert.equal(placeName({ nodes, ways }, region), 'Main Street')
  delete cafe['pixel:name']
  assert.equal(placeName({ nodes, ways }, region), 'Cafe')
})

test('one bin per tall outline, school and hospital, with no bins for ordinary houses', () => {
  const shapes = [
    shape(1, { building: 'house', height: '22' }, -80, 12),
    shape(2, { building: 'detached' }, -60, 12),
    shape(3, { building: 'office', height: '19' }, -40, 12),
    shape(4, { building: 'apartments', height: '20' }, -20, 12),
    shape(5, { building: 'school' }, 0, 12),
    shape(6, { amenity: 'hospital' }, 20, 12),
    shape(7, { building: 'yes' }, 40, 12),
    shape(8, { 'building:part': 'yes', height: '30' }, 40, 12, 8, 8),
    shape(9, { building: 'roof', height: '45' }, 60, 12),
  ]
  const street = {
    way: 10,
    base: 6,
    modes: 1,
    width: 6,
    a: { x: -100, z: 0 },
    b: { x: 100, z: 0 },
    length: 200,
  }
  const scene = scenery({ shapes, trees: [], roads: [street] })
  assert.deepEqual(
    scene.bins.map((b) => Math.round(b.x / 20)),
    [-1, 0, 1, 2],
  )
  assert.ok(scene.bins.every((b) => b.way === 10 && b.z > 3 && b.z < 7))
  const yard = scenery({ shapes: [shapes[4]], trees: [] })
  assert.equal(yard.bins.length, 1)
  assert.equal(yard.bins[0].way, undefined)
})
