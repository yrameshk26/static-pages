import { MathUtils } from 'three'
import { roadHeight } from './terrain.js'

const { clamp, damp, smoothstep } = MathUtils
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

// Retract the boom immediately when a building crosses the sight line.
// On the way back out we can afford to damp it, avoiding a jolt at corners.
function clearance(car, sx, cz, blockers, distance) {
  for (const o of blockers) {
    if (o.w < 10 || Math.abs(car.x - o.x) > o.w + distance || Math.abs(car.z - o.z) > o.d + distance) continue
    for (let r = .5; r <= distance; r += .25) {
      if (Math.abs(car.x - sx * r - o.x) < o.w + .65 && Math.abs(car.z + cz * r - o.z) < o.d + .65) {
        distance = r - .5
        break
      }
    }
  }
  return distance
}

export class ChaseCamera {
  constructor() {
    this.reset()
  }

  reset() {
    this.angle = this.orbit = this.elevation = this.hold = 0
    this.motion = this.bank = this.shake = this.heave = this.pitch = this.time = 0
    this.distance = 14
  }

  drag(dx, dy) {
    this.orbit = wrap(this.orbit - dx * Math.PI * 2)
    this.elevation = clamp(this.elevation + dy * 1.6, -.16, .74)
    this.hold = .85
  }

  update(camera, car, blockers, view, dt, dragging, impact, landing, reduced, surface=roadHeight) {
    const bumper = view === 2, wide = view === 1, portrait = camera.aspect < 1
    const speed = Math.hypot(car.vx, car.vz)
    this.time += dt
    this.motion = damp(this.motion, smoothstep(speed, 4, 64), 4, dt)
    const rush = reduced ? 0 : this.motion
    // Follow some of the travel direction so the nose swings into view
    // in a slide. Near zero speed and in reverse the chassis leads instead.
    const slip = wrap(Math.atan2(car.vx, -car.vz) - car.heading)
    const target = car.heading + clamp(slip, -.95, .95) * smoothstep(car.speed, 2, 11) * .62
    this.angle += wrap(target - this.angle) * (1 - Math.exp(-dt * (reduced ? 15 : 8)))
    if (!dragging && (this.hold -= dt) <= 0) {
      this.orbit = damp(this.orbit, 0, 4.5, dt)
      this.elevation = damp(this.elevation, 0, 4.5, dt)
    }
    const yaw = (bumper ? car.heading : this.angle) + this.orbit
    const sx = Math.sin(yaw), cz = Math.cos(yaw)
    this.pitch = damp(this.pitch, clamp(car.pitch, -.3, .3), 7, dt)
    this.heave = damp(this.heave, car.y, bumper ? 20 : 10, dt)
    this.bank = damp(this.bank, reduced ? 0 : clamp(car.roll * .36 + car.yawRate * .018, -.08, .08), 8, dt)
    this.shake = reduced ? 0 : Math.max(this.shake * Math.exp(-dt * 10), Math.min(.19, impact * .008 + landing * .012))
    const vibration = this.shake * Math.cos(this.time * 67)
    let pitch, x, y, z
    if (bumper) {
      x = car.x + 1.75 * Math.sin(car.heading)
      z = car.z - 1.75 * Math.cos(car.heading)
      y = this.heave + 1.02 + car.pitch * 1.7
      pitch = this.pitch * .78 - .055 - this.elevation
    } else {
      // Keep the rear fascia about one fifth of a landscape frame. Narrow
      // touch layouts give more width to the car, above the pedal controls.
      const chase = portrait ? 9.5 : 2.15 + 9.95 / clamp(camera.aspect, 1.35, 2)
      const boom = chase + (wide ? 2.8 : 0) + rush * .5
      const desired = boom * Math.cos(this.elevation)
      const allowed = clearance(car, sx, cz, blockers, desired)
      this.distance = Math.min(allowed, damp(this.distance, desired, 5, dt))
      const r = this.distance
      x = car.x - sx * r
      z = car.z + cz * r
      // The suspension absorbs texture noise; keep the horizon steady when
      // cresting a rise and let the car move vertically within the frame.
      const lift = (desired - r) * .72 + boom * Math.sin(this.elevation)
      const base = (wide ? 4.35 : 2.08) + (portrait ? .7 : 0) - rush * .2
      y = Math.max(surface(x, z) + .75, this.heave + base + lift - this.pitch * r * .42)
      const aim = car.y + .72 + clamp(this.pitch, -.22, .22) * 1.3
      pitch = -Math.atan2(y - aim, r) + (portrait ? .025 : .137) * Math.min(1, r / 5)
    }
    camera.position.set(x, Math.max(y + vibration, surface(x, z) + .52), z)
    camera.rotation.set(pitch + vibration * .052, -yaw, -this.bank + this.shake * Math.sin(this.time * 53) * .14, 'YXZ')
    camera.fov = (portrait ? 64 : bumper ? 64 : 52) + rush * 14
    camera.updateProjectionMatrix()
  }
}
