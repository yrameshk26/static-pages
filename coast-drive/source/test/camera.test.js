import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera } from 'three'
import { ChaseCamera } from '../src/camera.js'
import { Car } from '../src/physics.js'
import { roadHeight } from '../src/terrain.js'

function rig() {
  const car = new Car()
  car.x = 2.35
  car.z = 46
  const camera = new PerspectiveCamera(54, 16 / 9)
  const chase = new ChaseCamera()
  function frame({ blockers = [], view = 0, drag = false, hit = 0, reduced = false } = {}) {
    chase.update(camera, car, blockers, view, 1 / 60, drag, hit, 0, reduced)
    assert.ok(camera.position.toArray().every(Number.isFinite))
    assert.ok(camera.position.y > roadHeight(camera.position.x, camera.position.z))
  }
  return { car, camera, chase, frame }
}

test('orbit moves around the car while held and returns to chase after release', () => {
  const { car, camera, chase, frame } = rig()
  frame()
  const start = camera.position.clone()
  chase.drag(.25, .1)
  for (let i = 0; i < 100; i++) frame({ drag: true })
  assert.ok(camera.position.x > car.x + 5)
  assert.ok(camera.position.y > start.y)
  for (let i = 0; i < 200; i++) frame()
  assert.ok(camera.position.distanceTo(start) < .01)
})

test('chase camera lifts over obstructions then retracts smoothly back out', () => {
  const { car, camera, frame } = rig()
  frame()
  const start = camera.position.clone()
  frame({ blockers: [{ x: car.x, z: car.z + 14, w: 16, d: 10 }] })
  assert.ok(camera.position.z < car.z + 4)
  assert.ok(camera.position.y > start.y)
  frame()
  assert.ok(camera.position.z < start.z - 1)
  for (let i = 0; i < 100; i++) frame()
  assert.ok(camera.position.distanceTo(start) < .01)
})

test('drift follows velocity, reduced motion suppresses impact shake and speed zoom', () => {
  const { car, camera, chase, frame } = rig()
  frame()
  const restingFov = camera.fov
  car.vz = -60
  car.vx = 25
  for (let i = 0; i < 60; i++) frame()
  assert.ok(camera.position.x < car.x - 1)
  assert.ok(camera.fov > restingFov + 10)
  frame({ hit: 30 })
  assert.ok(chase.shake > 0)
  frame({ hit: 30, reduced: true })
  assert.equal(chase.shake, 0)
  assert.equal(camera.fov, restingFov)
})
