import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, Matrix4 } from 'three'
import { scenery, streets } from '../src/geometry.js'
import { holidayTree } from '../src/holiday-trees.js'
import { View } from '../src/view.js'

function positions(mesh) {
  const matrix = new Matrix4()
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, matrix)
    return [matrix.elements[12], matrix.elements[14]]
  })
}

test('holiday trees replace only the trees in a tile and Classic restores them', () => {
  const road = {
    way: 1,
    a: { id: 1, x: 10, z: 4 },
    b: { id: 2, x: 170, z: 4 },
    length: 160,
    major: true,
    base: 10,
    width: 10,
    lanes: 2,
  }
  const street = streets([road])
  assert.ok(street.fixedBoxes > 0)
  const park = scenery({
    shapes: [],
    trees: [{ id: 1, x: 0, z: 0 }],
    ground: [
      {
        polygon: [
          [10, 10],
          [30, 10],
          [30, 30],
          [10, 30],
        ],
        style: { trees: true, y: 0.023, color: 0xa5cd83 },
      },
    ],
  })
  assert.equal(park.treeSites.length / 3, 5)
  for (const { boxes, fixedBoxes, treeSites: sites } of [street, park]) {
    const count = sites.length / 3
    assert.ok(count > 0)
    assert.equal(boxes.length / 8, fixedBoxes + count * 4)
    const group = new Group()
    const original = new InstancedMesh(undefined, undefined, boxes.length / 8)
    group.userData.grove = { boxes: original, fixedBoxes, sites }
    const show = (theme) => View.prototype.setTrees.call({}, group, theme)
    const roots = Array.from({ length: count }, (_, i) => {
      const trunk = (fixedBoxes + i * 4) * 8
      return [boxes[trunk], boxes[trunk + 2]]
    }).sort()
    for (const theme of ['christmas', 'new-year', 'tet', 'christmas']) {
      show(theme)
      assert.equal(original.count, fixedBoxes)
      const visible = group.children.filter((mesh) => mesh.visible)
      assert.deepEqual(visible.flatMap(positions).sort(), roots)
      for (const mesh of visible) {
        const isSnowman = mesh.geometry === holidayTree('snowman')
        if (isSnowman) assert.equal(theme, 'christmas')
        else assert.equal(mesh.geometry, holidayTree(theme))
        assert.ok(mesh.geometry.attributes.glow.array.some((v) => v > 0))
      }
    }
    show('classic')
    assert.equal(original.count, boxes.length / 8)
    assert.ok(group.children.every((mesh) => !mesh.visible))
  }
})

test('Christmas snowmen are a stable minority even when tile order changes', () => {
  const trees = Array.from({ length: 100 }, (_, id) => ({ id, x: id * 10, z: 5 }))
  function snowmen(trees) {
    const { treeSites: sites, boxes, fixedBoxes } = scenery({ shapes: [], trees })
    const group = new Group()
    const original = new InstancedMesh(undefined, undefined, boxes.length / 8)
    group.userData.grove = { boxes: original, fixedBoxes, sites }
    View.prototype.setTrees.call({}, group, 'christmas')
    return positions(group.userData.grove.snowmen).sort()
  }
  const first = snowmen(trees)
  assert.ok(first.length > 0 && first.length < trees.length / 2)
  assert.deepEqual(snowmen(trees.toReversed()), first)
})
