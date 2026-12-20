// Mass in kg, wheelbase in m, maxSpeed in km/h, grip and launch traction in g.
export const specs = [
  { name: 'Veloce R', type: 'Supercar', hp: 630, maxSpeed: 325, mass: 1440,
    wheelbase: 2.73, track: 1.764, frontDrive: 0.35, grip: 1.32, launch: 1.04, redline: 8400 },
  { name: 'Sora GT', type: 'Sport coupe', hp: 385, maxSpeed: 272, mass: 1400,
    wheelbase: 2.68, track: 1.634, frontDrive: 0.2, grip: 1.18, launch: 0.81, redline: 7600 },
  { name: 'Havoc V8', type: 'Muscle car', hp: 510, maxSpeed: 292, mass: 1740,
    wheelbase: 2.84, track: 1.714, frontDrive: 0.1, grip: 1.06, launch: 0.79, redline: 6800 },
  { name: 'Koda RS', type: 'Rally hatch', hp: 335, maxSpeed: 245, mass: 1250,
    wheelbase: 2.55, track: 1.584, frontDrive: 0.44, grip: 1.23, launch: 0.93, redline: 7400 },
];

const G = 9.81;
const wheelRadius = 0.35;
const wheelWattsPerHp = 745.7 * 0.86; // Drivetrain losses
const gearSpeeds = [0.23, 0.36, 0.5, 0.66, 0.83, 1]; // Fraction of top speed at redline
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const ease = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-rate * dt));
const flat = () => 0;
const spring = 115; // Spring stiffness per quarter of sprung mass, 1.7 Hz
const droop = G / spring;
const bump = 0.1;

// Grip peaks around 10 degrees of slip, then tails off into a slide.
function cornering(slip, stiffness) {
  return Math.sin(1.45 * Math.atan(stiffness * slip));
}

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
    this.y = this.vy = this.pitchRate = this.rollRate = 0;
    this.grounded = true;
    this.landing = 0;
    this.wheelTravel = [0, 0, 0, 0]; // FL, FR, RL, RR, positive into the arch
    this.heights = null;
    this.frontLoad = this.rearLoad = 0.5;
    this.repair();
  }

  repair() {
    this.damage = { front: 0, rear: 0, left: 0, right: 0, total: 0 };
    this.lastHit = null;
    // Three contact bins per side preserve separate front/middle/rear scrapes.
    this.damageMarks = { front: [], rear: [], left: [], right: [] };
    this.damageRevision = 0;
  }

  hit(x, z, strength) {
    this.lastHit = { x, z, strength };
    const severity = clamp((strength - 1.5) / 30, 0, 1);
    const damage = this.damage;
    const end = z < 0 ? 'front' : 'rear';
    const side = x < 0 ? 'left' : 'right';
    const accumulate = (zone, location, share, extent) => {
      const amount = (1 - damage[zone]) * severity * share;
      damage[zone] += amount;
      if (amount <= 0) return;
      const at = clamp(location, -extent, extent);
      const bin = Math.round(at / extent) + 1;
      const marks = this.damageMarks[zone];
      const mark = marks[bin] ??= { at, amount: 0 };
      mark.at += (at - mark.at) * amount / (mark.amount + amount);
      mark.amount += amount;
      this.damageRevision++;
    };
    accumulate(end, x, Math.min(1, Math.abs(z) / 1.8), .88);
    accumulate(side, z, Math.min(1, Math.abs(x)), 1.82);
    damage.total += (1 - damage.total) * severity;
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

  suspension(dt, roadHeight, along, across) {
    const { wheelbase, track } = this.spec;
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    const heights = this.heights ??= [0, 0, 0, 0];
    this.y += this.vy * dt;
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -0.48, 0.48);
    this.roll = clamp(this.roll + this.rollRate * dt, -0.4, 0.4);
    let front = 0, rear = 0, rollMoment = 0, bottomed = 0;
    let supported = false;
    for (let i = 0; i < 4; i++) {
      const f = (i < 2 ? 0.5 : -0.5) * wheelbase;
      const r = (i % 2 ? 0.5 : -0.5) * track;
      const h = roadHeight(this.x + sin * f + cos * r, this.z - cos * f + sin * r);
      const roadSpeed = dt ? clamp((h - heights[i]) / dt, -12, 12) : 0;
      heights[i] = h;

      // Small-angle chassis plane. The dampers work against relative travel,
      // not world velocity, so a steady incline does not preload the springs.
      const compression = h - this.y - f * this.pitch - r * this.roll;
      const closing = roadSpeed - this.vy - f * this.pitchRate - r * this.rollRate;
      this.wheelTravel[i] = compression;
      bottomed = Math.max(bottomed, compression - bump);
      if (compression <= -droop) continue;
      supported = true;
      // A wheel cannot pull down on the road. Forces here are per kg of car.
      const force = clamp(G + spring * Math.min(compression, bump) + 14 * closing, 0, 10 * G) / 4;
      if (i < 2) front += force;
      else rear += force;
      rollMoment += r * force;
    }

    this.landing = !this.grounded && supported ? Math.max(0, -this.vy) : 0;
    this.grounded = supported;
    this.frontLoad = Math.min(0.85, front / G);
    this.rearLoad = Math.min(0.85, rear / G);
    // Hard stops keep the body out of the road on a heavy landing.
    if (bottomed > 0) {
      this.y += bottomed;
      this.vy = Math.max(0, this.vy);
    }
    for (let i = 0; i < 4; i++) {
      this.wheelTravel[i] = Math.max(-droop, this.wheelTravel[i] - bottomed);
    }
    this.vy += (front + rear - G) * dt;
    const pitchMoment = (front - rear) * wheelbase / 2 + along * 0.44;
    this.pitchRate += (pitchMoment / (wheelbase / 2) ** 2 - this.pitchRate) * dt;
    this.rollRate += ((rollMoment + across * 0.44) / (track / 2) ** 2 - this.rollRate) * dt;
  }

  step(dt, { gas = 0, brake = 0, left = 0, right = 0, handbrake = 0 } = {}, roadHeight = flat) {
    if (!this.heights) this.suspension(0, roadHeight, 0, 0);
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
    const { damage, frontLoad, rearLoad } = this;
    const contact = Math.min(1, frontLoad + rearLoad);
    const drag = 0.00031 * speed ** 2 + contact * (0.17 + 0.8 * damage.total +
      (1 - throttle) * (0.32 + 0.014 * speed));
    // Cut only engine thrust at redline, never clamp the car's momentum.
    const available = Math.max(0, drag + (limit - speed) / dt);
    const power = 1 - 0.38 * damage.front - 0.21 * damage.rear;
    const demand = Math.min(available, thrust * power * throttle * (1 - handbrake));
    const frontGrip = G * grip * frontLoad * (1 - 0.37 * damage.front);
    const rearGrip = G * grip * rearLoad * (1 - 0.38 * damage.rear);
    const frontDrive = Math.min(frontGrip, demand * this.spec.frontDrive);
    const rearDrive = Math.min(rearGrip, demand * (1 - this.spec.frontDrive));
    const drive = (reverse ? -1 : 1) * (frontDrive + rearDrive);
    const stop = frontGrip * braking + rearGrip * Math.max(braking, handbrake);
    // Resolve gravity along the grade only while both axles follow the road.
    // A gap beneath one axle is not a downhill slope.
    const [fl, fr, rl, rr] = this.heights;
    const grade = frontLoad && rearLoad ? (fl + fr - rl - rr) / (2 * wheelbase) : 0;
    const gravity = -G * contact * clamp(grade, -0.45, 0.45);
    const rolling = forward + gravity * dt;
    const longitudinal = drive - Math.sign(rolling) * Math.min(Math.abs(rolling) / dt, drag + stop);

    // Single-track model. The two contact patches move sideways at different
    // speeds during yaw. Project the front velocity across the steered wheel.
    const lock = 0.025 + 0.64 / (1 + (speed / 8.5) ** 2);
    const pull = 0.018 * (damage.right - damage.left) * Math.min(1, speed / 12);
    const target = (right - left) * lock * (1 - 0.32 * damage.front) + pull;
    this.steer = ease(this.steer, target, left === right ? 12 : 7, dt);
    const sa = Math.sin(this.steer);
    const ca = Math.cos(this.steer);
    const arm = wheelbase / 2;
    const yawSpeed = arm * this.yawRate;
    const denominator = Math.max(3, speed); // Regularize slip near a standstill
    const frontSlip = Math.atan2(forward * sa - (side + yawSpeed) * ca, denominator);
    const rearSlip = Math.atan2(yawSpeed - side, denominator);

    // Combined grip: hard acceleration/braking leaves less for cornering.
    // Handbrake lock breaks rear traction without taking away front steering.
    const frontUse = Math.min(0.96, frontDrive / (frontGrip || 1) + braking);
    const rearUse = Math.min(0.96, rearDrive / (rearGrip || 1) + braking);
    const front = frontGrip * Math.sqrt(1 - frontUse ** 2) * cornering(frontSlip, 9);
    const rear = rearGrip * Math.sqrt(1 - rearUse ** 2) * cornering(rearSlip, 10) * (1 - 0.76 * handbrake);
    const across = front * ca + rear;
    const along = longitudinal - front * sa;

    // Keep momentum in world space. Yaw inertia per kg ≈ arm².
    this.vx += ((along + gravity) * sin + across * cos) * dt;
    this.vz += (-(along + gravity) * cos + across * sin) * dt;
    // As unlocked rear tyres bite after a slide, progressively arrest excess yaw.
    const recovery = clamp((Math.abs(rearSlip) - 0.12) * 6, 0, 1) * (1 - handbrake);
    this.yawRate += ((front * ca - rear) / arm - contact * (1 + 2.8 * recovery) * this.yawRate) * dt;
    this.heading += this.yawRate * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.spin += this.speed * dt / wheelRadius;
    this.suspension(dt, roadHeight, along * contact, across);
    const skid = (Math.max(Math.abs(frontSlip), Math.abs(rearSlip)) - 0.09) * 6;
    this.slip = this.grounded ? clamp(Math.max(skid, handbrake * speed / 8), 0, 1) : 0;
  }
}
