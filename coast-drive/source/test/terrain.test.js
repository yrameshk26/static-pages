import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { Car, specs } from '../src/physics.js'
import { createTraffic } from '../src/traffic.js'
import { resolveContacts, spawn } from '../src/collisions.js'
import { rises, roadHeight } from '../src/terrain.js'

test('all road crests taper to the pavement before intersections and sidewalks', () => {
  for (const { x, z, height, east } of rises) {
    const sample = (u, v) => roadHeight(x + (east ? v : u), z + (east ? u : v))
    assert.equal(sample(0, 0), height)
    for (const side of [-1, 1]) {
      assert.equal(sample(9.5 * side, 0), 0)
      assert.equal(sample(0, 32 * side), 0)
      for (let v = 0; v < 32; v++) {
        const drop = sample(2.35, v * side) - sample(2.35, (v + 1) * side)
        assert.ok(drop > 0 && drop < .2)
      }
    }
  }
})

test('all four cars can clear the first rise in the starting lane and land before traffic', () => {
  const dt = 1 / 120
  for (const i of specs.keys()) {
    const car = new Car(i)
    const traffic = createTraffic(new Group())
    spawn(car, traffic.cars)
    assert.equal(roadHeight(car.x, car.z), 0)
    let flight = 0, peak = 0
    for (let j = 0; j < 10 / dt; j++) {
      traffic.step(dt, j * dt, car)
      car.step(dt, { gas: 1 }, roadHeight)
      assert.equal(resolveContacts(car, [], traffic.cars), 0)
      if (!car.grounded) flight += dt
      peak = Math.max(peak, car.y)
      if (car.landing > 0) break
    }
    assert.ok(flight > 1 && car.landing > 6 && car.grounded, car.spec.name)
    assert.ok(peak > 3.5 && car.z < -84, car.spec.name)
  }
})
