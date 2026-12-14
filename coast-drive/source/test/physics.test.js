import assert from 'node:assert/strict';
import test from 'node:test';
import { Car, specs } from '../src/physics.js';

const dt = 1 / 120;
function drive(car, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / dt); i++) car.step(dt, input);
}
const lateralSpeed = car => car.vx * Math.cos(car.heading) + car.vz * Math.sin(car.heading);

test('steering at rest cannot rotate or move the car', () => {
  const car = new Car();
  drive(car, 2, { left: 1 });
  assert.ok(car.steer < 0);
  assert.deepEqual([car.x, car.z, car.heading, car.spin], [0, 0, 0, 0]);
  assert.equal(car.gear, 1);
  assert.equal(car.automatic, true);
});

test('throttle drives along local -Z; letting go retains momentum', () => {
  const car = new Car();
  drive(car, 1, { gas: 1 });
  assert.ok(car.z < -4 && car.speed > 9 && car.pitch > 0);
  assert.equal(car.vz, -car.speed);
  assert.equal(car.x, 0);
  assert.ok(car.spin > 2 * Math.PI);
  const launch = car.speed;
  drive(car, 1);
  assert.ok(car.speed < launch && car.speed > launch * 0.8);

  const turned = new Car();
  turned.heading = Math.PI / 2;
  drive(turned, 1, { gas: 0.5 });
  assert.ok(turned.x > 0 && Math.abs(turned.z) < 1e-8);
  assert.ok(turned.speed > 0 && turned.speed < launch);
});

test('brake stops before reverse; releasing cancels the hold and gas returns to drive', () => {
  const car = new Car();
  car.vz = -10;
  drive(car, 0.85, { brake: 1 });
  assert.ok(car.pitch < 0);
  assert.equal(car.speed, 0);
  assert.equal(car.gear, 1);
  drive(car, 0.5);
  drive(car, 0.15, { brake: 1 });
  assert.equal(car.gear, 1);
  const stoppedSpin = car.spin;
  drive(car, 1, { brake: 1 });
  assert.equal(car.gear, -1);
  assert.ok(car.speed < -3 && car.spin < stoppedSpin);
  drive(car, 0.4, { brake: 1, right: 1 });
  assert.ok(car.heading < 0);
  drive(car, 1, { gas: 1 });
  assert.equal(car.gear, 1);
  assert.ok(car.speed > 0);
});

test('steering builds progressively, turns a city corner, then centers', () => {
  const car = new Car();
  car.vz = -10;
  car.step(dt, { right: 1 });
  assert.ok(car.steer > 0 && car.steer < 0.05);
  drive(car, 1.8, { right: 1 });
  assert.ok(car.steer > 0.2 && car.roll > 0);
  assert.ok(car.x > 6 && car.x < 14 && car.z > -14 && car.z < -6);
  drive(car, 1);
  assert.ok(Math.abs(car.heading - Math.PI / 2) < 0.2);
  assert.ok(Math.abs(car.steer) < 0.001 && Math.abs(car.yawRate) < 0.01);
});

test('handbrake breaks rear traction and release restores grip', () => {
  const normal = new Car();
  const sliding = new Car();
  normal.vz = sliding.vz = -20;
  drive(normal, 0.6, { left: 1 });
  drive(sliding, 0.6, { left: 1, handbrake: 1 });
  assert.ok(sliding.heading < normal.heading && normal.heading < 0);
  assert.ok(lateralSpeed(sliding) > 3 && lateralSpeed(normal) < 1);
  assert.ok(sliding.slip > normal.slip);
  drive(sliding, 2);
  assert.ok(sliding.speed > 5 && Math.abs(lateralSpeed(sliding)) < 0.1);
  assert.ok(Math.abs(sliding.yawRate) < 0.01);
});

test('collision edits replace momentum without snapping sideways velocity to zero', () => {
  const car = new Car();
  drive(car, 1, { gas: 1 });
  car.x = 20;
  car.z = 30;
  car.vx = 5;
  car.vz = 2;
  assert.equal(car.speed, -2);
  car.step(dt);
  assert.ok(car.x > 20 && car.z > 30 && car.vx > 4 && car.vx < 5);
  drive(car, 1, { gas: 1 });
  assert.ok(car.speed > 0 && Math.abs(lateralSpeed(car)) < 0.1);
});

test('shifts select manual, respect gear limits and allow returning to automatic', () => {
  const car = new Car();
  car.shift(1);
  assert.equal(car.gear, 2);
  assert.equal(car.automatic, false);
  drive(car, 7, { gas: 1 });
  assert.equal(car.gear, 2);
  assert.ok(car.rpm > 8000 && car.rpm <= specs[0].redline);
  const speed = car.speed;
  car.shift(-1);
  car.step(dt, { gas: 1 });
  assert.equal(car.gear, 1);
  assert.ok(car.speed > speed - 0.1);
  car.automatic = true;
  drive(car, 1, { gas: 1 });
  assert.ok(car.gear > 2 && car.speed > speed);
  for (let i = 0; i < 7; i++) car.shift(1);
  assert.equal(car.gear, 6);
  for (let i = 0; i < 7; i++) car.shift(-1);
  assert.equal(car.gear, 1);
});

for (const [index, spec] of specs.entries()) {
  test(`${spec.name} reaches rated speed through all six gears`, () => {
    const car = new Car(index);
    const gears = new Set();
    for (let i = 0; i < 80 / dt; i++) {
      car.step(dt, { gas: 1 });
      gears.add(car.gear);
      assert.ok(car.speed * 3.6 <= spec.maxSpeed + 0.01);
      assert.ok(car.rpm >= 900 && car.rpm <= spec.redline);
    }
    assert.deepEqual([...gears], [1, 2, 3, 4, 5, 6]);
    assert.ok(car.speed * 3.6 > spec.maxSpeed * 0.99);
    drive(car, 10, { brake: 1, handbrake: 1 });
    assert.equal(car.gear, 1);
    assert.equal(car.speed, 0);
  });
}
