// Mass in kg, wheelbase in m, maxSpeed in km/h, grip and launch traction in g.
export const specs = [
  { name: 'Veloce R', type: 'Supercar', hp: 630, maxSpeed: 325, mass: 1440,
    wheelbase: 2.73, grip: 1.32, launch: 1.04, redline: 8400 },
  { name: 'Sora GT', type: 'Sport coupe', hp: 385, maxSpeed: 272, mass: 1400,
    wheelbase: 2.68, grip: 1.18, launch: 0.81, redline: 7600 },
  { name: 'Havoc V8', type: 'Muscle car', hp: 510, maxSpeed: 292, mass: 1740,
    wheelbase: 2.84, grip: 1.06, launch: 0.79, redline: 6800 },
  { name: 'Koda RS', type: 'Rally hatch', hp: 335, maxSpeed: 245, mass: 1250,
    wheelbase: 2.55, grip: 1.23, launch: 0.93, redline: 7400 },
];

const G = 9.81;
const wheelRadius = 0.35;
const wheelWattsPerHp = 745.7 * 0.86; // Drivetrain losses
const gearSpeeds = [0.23, 0.36, 0.5, 0.66, 0.83, 1]; // Fraction of top speed at redline
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const ease = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-rate * dt));

export class Car {
  constructor(index = 0) {
    this.spec = specs[index];
    this.x = this.z = this.heading = 0;
    this.vx = this.vz = this.yawRate = 0;
    this.steer = this.spin = this.roll = this.pitch = this.slip = 0;
    this.gear = 1;
    this.rpm = 900;
    this.automatic = true;
    this.shiftTime = this.reverseHold = 0;
  }

  // Project from world velocity, including any impulse applied between steps.
  get speed() {
    return this.vx * Math.sin(this.heading) - this.vz * Math.cos(this.heading);
  }

  shift(direction) {
    this.automatic = false;
    this.changeGear(clamp(this.gear + direction, 1, 6));
  }

  changeGear(gear) {
    if (this.gear === gear) return;
    this.shiftTime = this.gear > 0 && gear > 0 ? 0.11 : 0;
    this.gear = gear;
  }

  step(dt, { gas = 0, brake = 0, left = 0, right = 0, handbrake = 0 } = {}) {
    const { wheelbase, mass, hp, grip, launch, redline, maxSpeed } = this.spec;
    const top = maxSpeed / 3.6;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    const forward = this.speed;
    const side = this.vx * cos + this.vz * sin;
    const speed = Math.abs(forward);

    // S stops first. A moment of continued pressure at rest selects reverse.
    this.reverseHold = brake && !gas && !handbrake && forward < 0.1
      ? this.reverseHold + dt : 0;
    if (this.reverseHold >= 0.22) this.changeGear(-1);
    if (gas && this.gear < 0 && forward > -0.1) this.changeGear(1);
    this.shiftTime = Math.max(0, this.shiftTime - dt);
    if (this.automatic && this.gear > 0 && !this.shiftTime) {
      if (this.gear < 6 && speed > top * gearSpeeds[this.gear - 1] * 0.96) {
        this.changeGear(this.gear + 1);
      } else if (this.gear > 1 && speed < top * gearSpeeds[this.gear - 2] * 0.75) {
        this.changeGear(this.gear - 1);
      }
    }

    const reverse = this.gear < 0;
    const pedal = reverse ? brake : gas;
    // A spin or collision can leave the car rolling against the selected gear.
    const rollingBack = reverse ? forward > 0.1 : forward < -0.1;
    const braking = rollingBack ? Math.max(gas, brake) : reverse ? gas : brake;
    const throttle = braking || this.shiftTime ? 0 : pedal;
    const limit = reverse ? 11 : top * gearSpeeds[this.gear - 1];
    const revs = speed / limit;
    this.rpm = ease(this.rpm, clamp(revs * redline, 900 + throttle * 1350, redline), 15, dt);

    // Forces per unit mass. Gearing converts wheel power to thrust; at low
    // speed the tyres, not the engine, limit the launch.
    const torque = 0.83 + 0.32 * Math.sin(Math.PI * revs * 0.82);
    const thrust = reverse ? 5.4 : Math.min(G * launch, hp * wheelWattsPerHp * torque / (mass * limit));
    const drag = 0.17 + 0.00031 * speed ** 2 + (1 - throttle) * (0.32 + 0.014 * speed);
    // Cut only engine thrust at redline, never clamp the car's momentum.
    const available = Math.max(0, drag + (limit - speed) / dt);
    const drive = (reverse ? -1 : 1) * Math.min(available, thrust * throttle * (1 - handbrake));
    const stop = G * (grip * braking + 0.55 * handbrake);
    const longitudinal = drive - Math.sign(forward) * Math.min(speed / dt, drag + stop);

    // Single-track model. The two contact patches move sideways at different
    // speeds during yaw. Project the front velocity across the steered wheel.
    const lock = 0.025 + 0.64 / (1 + (speed / 8.5) ** 2);
    this.steer = ease(this.steer, (right - left) * lock, left === right ? 12 : 7, dt);
    const sa = Math.sin(this.steer);
    const ca = Math.cos(this.steer);
    const arm = wheelbase / 2;
    const yawSpeed = arm * this.yawRate;
    const denominator = Math.max(3, speed); // Regularize slip near a standstill
    const frontSlip = (forward * sa - (side + yawSpeed) * ca) / denominator;
    const rearSlip = (yawSpeed - side) / denominator;

    // Combined grip: hard acceleration/braking leaves less for cornering.
    // Handbrake lock breaks rear traction without taking away front steering.
    const usage = Math.min(0.95, Math.abs(drive) / (G * grip) + braking);
    const capacity = G * grip * 0.5 * Math.sqrt(1 - usage ** 2);
    const front = capacity * Math.tanh(12 * frontSlip);
    const rear = capacity * Math.tanh(14 * rearSlip) * (1 - 0.85 * handbrake);
    const across = front * ca + rear;
    const along = longitudinal - front * sa;

    // Keep momentum in world space. Yaw inertia per kg ≈ arm².
    this.vx += (along * sin + across * cos) * dt;
    this.vz += (-along * cos + across * sin) * dt;
    this.yawRate += ((front * ca - rear) / arm - this.yawRate) * dt;
    this.heading += this.yawRate * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.spin += this.speed * dt / wheelRadius;
    this.pitch = ease(this.pitch, along * 0.003, 9, dt);
    this.roll = ease(this.roll, across * 0.005, 8, dt);
    const skid = (Math.max(Math.abs(frontSlip), Math.abs(rearSlip)) - 0.09) * 6;
    this.slip = clamp(Math.max(skid, handbrake * speed / 8), 0, 1);
  }
}
