import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { Car } from '../src/physics.js'
import { createTraffic, signal } from '../src/traffic.js'
import { resolveContacts, spawn } from '../src/collisions.js'

const tick = 1 / 120

test('opposing lights never permit crossing at the same time', () => {
  assert.equal(signal(0, true), 'green')
  for (let i = 0; i < 64 * 120; i++) {
    assert.ok(signal(i * tick, true) === 'red' || signal(i * tick, false) === 'red')
  }
})

test('traffic circulates inside the waterfront and leaves a stationary player alone', () => {
  const traffic = createTraffic(new Group())
  const car = new Car()
  spawn(car, traffic.cars)
  assert.equal(car.z, 46)
  const directions = traffic.cars.map(t => t.dir)
  let turned = false
  for (let i = 0; i < 70 * 120; i++) {
    traffic.step(tick, i * tick, car)
    if (i % 12 !== 0) continue
    for (const [n, t] of traffic.cars.entries()) {
      assert.ok(Math.abs(t.x) < 320 && Math.abs(t.z) < 320)
      assert.ok(Math.hypot(car.x - t.x, car.z - t.z) > 4.5)
      if (directions[n] !== t.dir) turned = true
    }
  }
  assert.ok(turned)
})

test('reset finds a clear space when the original lane position is occupied', () => {
  const car = new Car()
  spawn(car, [{ x: 2.35, z: 46 }])
  assert.equal(car.z, 52)
})

test('a glancing collision reflects the normal velocity but keeps forward momentum', () => {
  const car = new Car()
  car.vx = 16
  car.vz = -25
  const wall = { x: 3.9, z: 0, w: 3, d: 5 }
  assert.equal(resolveContacts(car, [wall], []), 16)
  assert.ok(car.x < 0 && car.vx < 0)
  assert.equal(car.vz, -25)
})

test('a full-speed impact cannot tunnel through a pole, traffic or the shoreline', () => {
  for (const [obstacles, cars] of [
    [[{ x: 0, z: -10, w: .1, d: .1 }], []],
    [[], [{ x: 0, z: -10, ns: true, vx: 0, vz: 0 }]],
    [[], []],
  ]) {
    const car = new Car()
    car.vz = -90
    car.z = obstacles.length || cars.length ? 0 : -312
    for (let i = 0; i < 20; i++) {
      car.step(tick)
      resolveContacts(car, obstacles, cars)
    }
    assert.ok(car.vz > 0)
    assert.ok(car.z > (obstacles.length || cars.length ? -10 : -322))
  }
})

test('nearby traffic switches to cheaper geometry and clears stale instances', () => {
  for (const alpine of [true, false]) {
    const scene = new Group()
    const traffic = createTraffic(scene, alpine)
    const [car] = traffic.cars
    traffic.cars.splice(1)
    function drawAt(distance) {
      traffic.draw({ x: car.x + distance, z: car.z })
      return scene.children.filter(mesh => mesh.count > 0)
    }
    const detailed = mesh => mesh.material.isMeshStandardMaterial
    const triangles = meshes => meshes.reduce((sum, { geometry }) =>
      sum + (geometry.index ?? geometry.attributes.position).count / 3, 0)
    const near = drawAt(10)
    for (const mesh of scene.children) {
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    }
    assert.ok(near.some(detailed))
    const far = drawAt(70)
    assert.ok(far.length && !far.some(detailed))
    assert.ok(triangles(near) > triangles(far))
    assert.equal(drawAt(200).length, 0)
  }
})
