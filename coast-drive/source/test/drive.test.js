import test from 'node:test'
import assert from 'node:assert/strict'
import { Car } from '../src/physics.js'
import {
  length,
  route,
  nearest,
  roadHeight,
  edge,
  Laps,
} from '../src/alpine/route.js'
test('Veloce R completes the entire route under its own power', () => {
  const car = new Car(),
    laps = new Laps()
  const [x, y, z] = route(0)
  Object.assign(car, { x, y, z })
  car.heading = Math.atan2(nearest(x, z).nz, nearest(x, z).nx)
  let off = 0,
    air = 0,
    max = 0
  for (let i = 0; i < 120 * 215 && !laps.count; i++) {
    const p = nearest(car.x, car.z)
    const [tx, , tz] = route(p.l + 10)
    const err = Math.atan2(tx - car.x, car.z - tz) - car.heading
    const steering = Math.max(-1, Math.min(1, Math.sin(err) * 4))
    car.step(
      1 / 120,
      {
        gas: car.speed < 14 ? 0.48 : 0,
        brake: car.speed > 16 ? 0.2 : 0,
        left: Math.max(0, -steering),
        right: Math.max(0, steering),
      },
      roadHeight,
    )
    const a = edge(car)
    laps.tick(a.l, 1 / 120)
    off = Math.max(off, Math.abs(a.w))
    max = Math.max(max, car.y)
    if (!car.grounded) air++
  }
  console.log({ off, air, max, best: laps.best })
  assert.equal(laps.count, 1)
  assert.ok(off < 4)
  assert.ok(max > 35)
  assert.equal(air, 0)
})
