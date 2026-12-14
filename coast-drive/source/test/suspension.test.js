import assert from 'node:assert/strict';
import test from 'node:test';
import { Car } from '../src/physics.js';
import { resolveContacts } from '../src/collisions.js';

const dt = 1 / 120;

test('individual springs follow their corners and damp out body motion', () => {
  // Facing east, local left is north. Only the front left tyre is on the kerb.
  const car = new Car();
  car.heading = Math.PI / 2;
  const kerb = (x, z) => x > 0 && z < 0 ? 0.06 : 0;
  car.step(dt, {}, kerb);
  assert.deepEqual(car.wheelTravel, [0.06, 0, 0, 0]);
  assert.ok(car.vy > 0);
  for (let i = 0; i < 240; i++) car.step(dt, {}, kerb);
  assert.ok(car.pitch > 0 && car.roll < 0);
  assert.ok(Math.abs(car.y - 0.015) < 0.001 && Math.abs(car.vy) < 0.001);
  const [fl, fr, rl, rr] = car.wheelTravel;
  assert.ok(fl > 0 && fr < 0 && rl < 0 && rr > 0);

  for (let i = 0; i < 240; i++) car.step(dt);
  assert.ok(car.grounded && Math.abs(car.y) < 0.001);
  assert.ok(car.wheelTravel.every(offset => Math.abs(offset) < 0.001));
});

test('a curved approach launches the car and produces one landing pulse', () => {
  const car = new Car();
  car.vz = -30;
  // Rise from flat over 30 m, ending in an 18 percent grade and a 2.7 m drop.
  const ramp = (x, z) => z < -35 ? 0 : 0.003 * Math.max(0, -z - 5) ** 2;
  let airborne = 0, landings = 0, apex = 0;
  for (let i = 0; i < 480; i++) {
    const { grounded, vy } = car;
    car.step(dt, {}, ramp);
    apex = Math.max(apex, car.y);
    if (!car.grounded) {
      airborne++;
      if (grounded) {
        assert.ok(car.z < -35 && car.y > 2.7);
        assert.ok(car.vy > 3 && car.pitch > 0.1);
      } else {
        assert.ok(Math.abs(car.vy - vy + 9.81 * dt) < 1e-8);
      }
      assert.ok(car.wheelTravel.every(offset => offset < -0.07));
    }
    if (car.landing) {
      landings++;
      assert.ok(!grounded && car.grounded);
      assert.ok(car.landing > 7 && car.landing === -vy);
    }
  }
  assert.ok(airborne > 120 && apex > 3.5);
  assert.equal(landings, 1);
  assert.ok(car.grounded && Math.abs(car.y) < 0.001 && Math.abs(car.vy) < 0.001);
});

test('steering, drive and braking cannot change the flight path', () => {
  const coast = new Car(), driven = new Car();
  coast.y = driven.y = 4;
  coast.vz = driven.vz = -16;
  for (let i = 0; i < 72; i++) {
    coast.step(dt);
    driven.step(dt, i < 36 ? { gas: 1, right: 1 } : { brake: 1, handbrake: 1, left: 1 });
    assert.ok(!driven.grounded && !driven.slip);
    assert.equal(driven.z, coast.z);
    assert.equal(driven.x, 0);
    assert.equal(driven.yawRate, 0);
  }
});

test('lateral grip builds, peaks, then falls progressively into a slide', () => {
  function grip(side) {
    const car = new Car();
    car.vz = -20;
    car.vx = side;
    car.step(dt);
    return (side - car.vx) / dt;
  }
  const peak = grip(3.5);
  assert.ok(grip(0.5) < grip(1.5) && grip(1.5) < peak);
  assert.ok(grip(14) < peak && grip(14) > 0.75 * peak);
});

test('corner hits impart opposite yaw at opposite axles and report local coordinates', () => {
  for (const direction of [1, -1]) {
    const car = new Car();
    car.heading = Math.PI / 2;
    car.vx = 14 * direction;
    const pole = { x: 1.93 * direction, z: 0.8, w: 0.1, d: 0.1 };
    const impact = resolveContacts(car, [pole], []);
    assert.ok(impact > 0 && impact < 14 && car.yawRate * direction < 0);
    assert.equal(car.lastHit.strength, impact);
    assert.ok(car.lastHit.x > 0.5 && car.lastHit.z * direction < -1);
    assert.ok(car.damage.right > 0 && !car.damage.left);
    assert.ok(direction > 0 ? car.damage.front > 0 : car.damage.rear > 0);
  }
});

test('damage scales with impact and impairs handling until repaired', () => {
  function hit(speed) {
    const car = new Car();
    car.vz = -speed;
    const wall = { x: 0, z: -3, w: 5, d: 1 };
    assert.equal(resolveContacts(car, [wall], []), speed);
    assert.equal(car.yawRate, 0);
    car.vz = 0;
    return car;
  }
  const light = hit(6), heavy = hit(24), fixed = hit(24);
  const damage = { ...heavy.damage };
  assert.ok(damage.front > light.damage.front && damage.total > light.damage.total);
  assert.equal(damage.rear + damage.left + damage.right, 0);
  fixed.repair();
  assert.deepEqual(fixed.damage, new Car().damage);
  assert.equal(fixed.lastHit, null);
  for (let i = 0; i < 120; i++) {
    for (const car of [heavy, light, fixed]) car.step(dt, { gas: 1 });
  }
  assert.deepEqual(heavy.damage, damage);
  assert.ok(heavy.speed < light.speed && light.speed < fixed.speed);
  heavy.vz = fixed.vz = -10;
  heavy.step(dt, { right: 1 });
  fixed.step(dt, { right: 1 });
  assert.ok(heavy.steer < fixed.steer);
});

test('side damage pulls the steering toward the struck wheel', () => {
  for (const side of [-1, 1]) {
    const car = new Car();
    car.vx = 20 * side;
    car.vz = -18;
    resolveContacts(car, [{ x: 2.9 * side, z: 0, w: 2, d: 3 }], []);
    assert.equal(car.damage.front + car.damage.rear, 0);
    car.vx = 0; // Isolate the alignment change from the rebound.
    for (let i = 0; i < 120; i++) car.step(dt);
    assert.ok(car.heading * side > 0.02 && car.steer * side > 0);
    car.repair();
    for (let i = 0; i < 120; i++) car.step(dt);
    assert.ok(Math.abs(car.steer) < 0.001);
  }
});

test('traffic only collides at matching elevations, including elevated roads', () => {
  const car = new Car();
  car.y = 3;
  car.vz = -15;
  const traffic = [{ x: 0, y: 0, z: -4, ns: true, vx: 0, vz: -5 }];
  assert.equal(resolveContacts(car, [], traffic), 0);
  assert.equal(car.damage.total, 0);
  traffic[0].y = 3;
  assert.equal(resolveContacts(car, [], traffic), 10);
  assert.ok(car.damage.front > 0);
});
