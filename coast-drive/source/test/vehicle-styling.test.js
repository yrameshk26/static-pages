import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeCar } from '../src/cars.js'
import { fasciaOffset, noseProfiles } from '../src/vehicle-styling.js'

test('the four bumper profiles curve continuously without shifting wheel arches', () => {
  const base = {length: 2.25, width: 1.02, axle: 1.36}
  const ends = noseProfiles.map(profile => {
    const shape = { ...base, profile }
    for (const sign of [-1, 1]) {
      assert.equal(fasciaOffset(.95, .4, sign * (base.axle + .41), shape), 0)
      const centre = fasciaOffset(0, .44, sign * base.length, shape)
      const corner = fasciaOffset(.95, .44, sign * base.length, shape)
      assert.ok(Math.abs(corner) > Math.abs(centre) + .04)
      assert.equal(corner, fasciaOffset(-.95, .44, sign * base.length, shape))
      assert.ok(corner * sign < 0)
    }
    return fasciaOffset(.95, .44, -base.length, shape)
  })
  assert.equal(new Set(ends).size, 4)
})

test('all garage cars have finite indexed render geometry and steer at original pivots', () => {
  const doc = globalThis.document
  const context = { fillRect() {}, fillText() {}, createRadialGradient(){ return { addColorStop() {} } } }
  globalThis.document = { createElement() { return { getContext() { return context } } } }
  try {
    for (let i = 0; i < 4; i++) {
      const model = makeCar(i)
      const pivots = model.group.children.filter(node => node.isGroup)
      assert.equal(pivots.length, 4)
      const locations = pivots.map(p => p.position.clone())
      model.animate(.22, .75, true, false, { wheelTravel: [.01, -.04, .02, 0] })
      model.group.traverse(node => {
        if (!node.isMesh) return
        for (const attr of ['position','normal']) {
          assert.ok(node.geometry.getAttribute(attr).array.every(Number.isFinite))
        }
        assert.ok(node.geometry.index?.array.length)
      })
      for (const [i, pivot] of pivots.entries()) {
        assert.equal(pivot.position.x, locations[i].x)
        assert.equal(pivot.position.z, locations[i].z)
        assert.equal(pivot.rotation.y, i < 2 ? -.22 : 0)
        assert.equal(pivot.children[0].rotation.x, -.75)
        assert.ok(pivot.position.distanceTo(locations[i]) < .05)
      }
      assert.ok(new T.Box3().setFromObject(model.group).max.y < 1.60)
    }
  } finally {
    if (doc === undefined) delete globalThis.document
    else globalThis.document = doc
  }
})
