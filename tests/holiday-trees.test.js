import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, Matrix4 } from 'three'
import { scenery, streets } from '../src/geometry.js'
import { View } from '../src/view.js'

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
    const models = new Set()
    for (const theme of ['christmas', 'new-year', 'tet']) {
      show(theme)
      assert.equal(original.count, fixedBoxes)
      assert.equal(group.children.length, 1)
      const [trees] = group.children
      assert.equal(trees.count, count)
      models.add(trees.geometry)
      assert.ok(trees.geometry.attributes.glow.array.some((v) => v > 0))
      const matrix = new Matrix4()
      for (let i = 0; i < count; i++) {
        trees.getMatrixAt(i, matrix)
        const trunk = (fixedBoxes + i * 4) * 8
        assert.equal(matrix.elements[12], boxes[trunk])
        assert.equal(matrix.elements[14], boxes[trunk + 2])
      }
    }
    assert.equal(models.size, 3)
    show('classic')
    assert.equal(original.count, boxes.length / 8)
    assert.equal(group.children[0].visible, false)
  }
})
