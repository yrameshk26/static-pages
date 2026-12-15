import test from 'node:test'
import assert from 'node:assert/strict'
import { Car } from '../src/physics.js'
import { edge, radius, half } from '../src/alpine/world.js'
import { veloce } from '../src/alpine/veloce.js'

test('circuit edges retain tangential velocity and rebound at both bends', () => {
  for (const sign of [1, -1]) {
    const car = new Car()
    car.z = sign * (half + radius + sign * 7)
    car.vz = 8
    car.vx = 12
    edge(car)
    assert.equal(car.z, sign * (half + radius + sign * 6.5))
    assert.equal(car.vx, 12)
    assert.ok(car.vz < 0)
  }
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
