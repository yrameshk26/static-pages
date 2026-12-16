import test from 'node:test'
import assert from 'node:assert/strict'
import { villageTraffic, advanceVillage } from '../src/alpine/traffic.js'
import { length, route, nearest } from '../src/alpine/route.js'
import { resolveContacts } from '../src/collisions.js'
import { Car } from '../src/physics.js'

test('both lanes circulate and stay separated through bends and the start line', () => {
  const cars = villageTraffic()
  assert.equal(cars.length, 96)
  const player = new Car()
  ;[player.x, player.y, player.z] = route(0, 3.45)
  assert.equal(resolveContacts(player, [], cars, false), 0)
  const passes = new Set()
  for (let i = 0; i < 1800; i++) {
    advanceVillage(cars, 1 / 30, player)
    for (const c of cars) {
      const gap = ((cars[c.next].l - c.l) * c.dir + length) % length
      assert.ok(gap > 6)
      if (i % 60 === 0) {
        const p = nearest(c.x, c.z)
        assert.ok(Math.abs(p.w - 3.45 * c.dir) < 0.05)
        assert.ok(Math.abs(p.y - c.y) < 0.04)
      }
      if (c.dir < 0 && c.l < 1) passes.add(c)
      if (c.dir > 0) assert.ok(Math.min(c.l, length - c.l) > 6)
    }
  }
  assert.ok(passes.size >= 9)
  assert.ok(cars.some((c) => c.dir > 0 && c.speed < 0.01))
})
test('mountain traffic can collide without city boundary walls', () => {
  const c = new Car()
  ;[c.x, c.y, c.z] = route(755)
  c.heading = 0.71
  c.vx = Math.sin(c.heading) * 25
  c.vz = -Math.cos(c.heading) * 25
  const lead = {
    x: c.x + Math.sin(c.heading) * 4,
    y: c.y,
    z: c.z - Math.cos(c.heading) * 4,
    heading: c.heading,
    vx: 0,
    vz: 0,
  }
  assert.ok(resolveContacts(c, [], [lead], false) > 20)
  assert.ok(c.damage.front > 0)
  c.x = 324
  c.z = 0
  resolveContacts(c, [], [], false)
  assert.equal(c.x, 324)
})
