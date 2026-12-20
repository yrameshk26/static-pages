// Three overlapping contact circles approximate the rotating chassis. At 120 Hz
// even the fastest car travels less than a circle radius per physics tick.
export function resolveContacts(car, obstacles, traffic, cityBounds=true) {
  let impact = 0, hitX = 0, hitZ = 0
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading)
  function contact(x, z, w, d, vx = 0, vz = 0, heading=0) {
    const cs=heading ? Math.cos(heading) : 1, sn=heading ? Math.sin(heading) : 0
    const boundX = heading ? w*Math.abs(cs) + d*Math.abs(sn) : w
    const boundZ = heading ? w*Math.abs(sn) + d*Math.abs(cs) : d
    if (Math.abs(car.x - x) > boundX + 2.5 || Math.abs(car.z - z) > boundZ + 2.5) return
    // Resolve the deepest circle once. A flush side impact hits the centre
    // instead of generating a fictitious spin from whichever end runs first.
    let depth = 0, nx, nz, arm
    for (const l of [0, 1.22, -1.22]) {
      const rx = car.x + sin * l - x, rz = car.z - cos * l - z
      const dx=rx*cs+rz*sn, dz=-rx*sn+rz*cs
      const ox = dx - Math.max(-w, Math.min(w, dx))
      const oz = dz - Math.max(-d, Math.min(d, dz))
      const distance = Math.hypot(ox, oz)
      const penetration = distance ? 1 - distance : 1 + Math.min(w - Math.abs(dx), d - Math.abs(dz))
      if (penetration <= depth) continue
      depth = penetration
      arm = l
      if (distance > 0) {
        nx = ox / distance
        nz = oz / distance
      } else if (w - Math.abs(dx) < d - Math.abs(dz)) {
        nx = Math.sign(dx) || 1
        nz = 0
      } else {
        nx = 0
        nz = Math.sign(dz) || 1
      }
    }
    if (!depth) return
    const worldX=nx*cs-nz*sn
    nz=nx*sn+nz*cs
    nx=worldX
    car.x += nx * depth
    car.z += nz * depth

    // Include velocity at the point of contact. Part of the impulse goes
    // into yaw, leaving more forward momentum in a glancing blow.
    const right = nx * cos + nz * sin
    const lever = arm * right
    const incoming = (vx - car.vx) * nx + (vz - car.vz) * nz - car.yawRate * lever
    if (incoming <= 0) return
    const inertia = (car.spec.wheelbase / 2) ** 2
    const impulse = 1.16 * incoming / (1 + lever ** 2 / inertia)
    const yaw = Math.max(-4, Math.min(4, car.yawRate + impulse * lever / inertia))
    const linear = 1.16 * incoming - lever * (yaw - car.yawRate)
    car.yawRate = yaw
    car.vx += linear * nx
    car.vz += linear * nz
    if (incoming > impact) {
      impact = incoming
      hitX = -right
      hitZ = nx * sin - nz * cos - arm
    }
  }
  for (const o of obstacles) {
    if (o.y !== undefined && car.y + 1.3 < o.y) continue
    if (o.top !== undefined && car.y > o.top) continue
    contact(o.x, o.z, o.w, o.d, 0, 0, o.heading)
  }
  for (const t of traffic) {
    if (Math.abs((t.y ?? 0) - car.y) > 1.5) continue
    const length = t.model === 3 ? 2.55 : 2.17
    if(!cityBounds) contact(t.x,t.z,1,length,t.vx,t.vz,t.heading)
    else contact(t.x, t.z, t.ns ? 1 : length, t.ns ? length : 1, t.vx, t.vz)
  }
  if(cityBounds) for (const s of [-1, 1]) {
    contact(s * 324, 0, 2.3, 325)
    contact(0, s * 324, 325, 2.3)
  }
  if (impact) car.hit(hitX, hitZ, impact)
  return impact
}

export function spawn(car, traffic) {
  car.x = 2.35
  for (let z = 46; z < 89; z += 6) {
    if (!traffic.some(t => Math.abs(t.x - car.x) < 3 && Math.abs(t.z - z) < 6)) {
      car.z = z
      return
    }
  }
  car.z = 46
}
