import test from 'node:test'
import assert from 'node:assert/strict'
import { Car } from '../src/physics.js'
import { edge, length, route, nearest, Laps } from '../src/alpine/route.js'
import { veloce } from '../src/alpine/veloce.js'

test('rail response and rendered height match both shoulders throughout the route', () => {
  for (let l = 0; l < length; l += 0.75)
    for (const side of [-1, 1]) {
      const [x, y, z] = route(l, side * 7)
      const p = nearest(x, z)
      assert.ok(Math.abs(y - p.y) < 0.04)
      const car = { x, z, vx: side * 8 * p.nx, vz: side * 8 * p.nz, yawRate: 0 }
      edge(car)
      assert.ok(Math.abs(nearest(car.x, car.z).w) < 6.48)
      assert.ok((car.vx * p.nx + car.vz * p.nz) * side < 0)
    }
})
test('reverse crossing and oscillating around the line do not award laps', () => {
  const laps = new Laps()
  for (const l of [length - 2, 2, length - 1, 0, 1]) laps.tick(l, 1)
  assert.equal(laps.count, 0)
})
test('wheel hubs match the physics contact patch and steer on front axle', () => {
  const car = new Car(),
    model = veloce()
  car.steer = 0.28
  car.wheelTravel = [0.01, 0.02, -0.03, 0]
  model.update(car, false)
  const hubs = model.root.children.filter((o) => o.isGroup)
  assert.equal(hubs.length, 4)
  hubs.forEach((o, i) => {
    assert.equal(o.position.y, 0.35 + car.wheelTravel[i])
    assert.equal(Math.abs(o.position.x), car.spec.track / 2)
    assert.equal(Math.abs(o.position.z), car.spec.wheelbase / 2)
    assert.equal(o.rotation.y, i < 2 ? -0.28 : 0)
  })
})
