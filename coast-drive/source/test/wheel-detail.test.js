import test from 'node:test'
import assert from 'node:assert/strict'
import { tireGeometry, brakeRotorGeometry } from '../src/wheel-detail.js'

test('profiled tires keep the original rolling radius and have bounded sidewalls', () => {
  for (const [radius, half, rim] of [[.35, .145, .231], [.345, .14, .232]]) {
    const tire = tireGeometry(radius, half, rim)
    const pos = tire.getAttribute('position')
    let actualRadius = 0, actualHalf = 0
    for (let i = 0; i < pos.count; i++) {
      actualRadius = Math.max(actualRadius, Math.hypot(pos.getY(i), pos.getZ(i)))
      actualHalf = Math.max(actualHalf, Math.abs(pos.getX(i)))
    }
    assert.ok(Math.abs(actualRadius - radius) < .00001)
    assert.ok(Math.abs(actualHalf - half) < .00001)
    assert.ok(tire.getAttribute('normal').array.every(Number.isFinite))
    tire.dispose()
  }
})

test('the raised brake hat stays concentric and inside the rim', () => {
  const rotor = brakeRotorGeometry(.206, .105)
  rotor.computeBoundingBox()
  const { min, max } = rotor.boundingBox
  assert.ok(min.x > .09 && max.x < .13)
  assert.ok(Math.abs(max.y - .206) < .00001)
  assert.ok(Math.abs(min.y + .206) < .00001)
  rotor.dispose()
})
