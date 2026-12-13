// Three overlapping contact circles approximate the rotating chassis. At 120 Hz
// even the fastest car travels less than a circle radius per physics tick.
export function resolveContacts(car, obstacles, traffic) {
  let impact = 0
  function push(nx, nz, depth, vx = 0, vz = 0) {
    car.x += nx * depth
    car.z += nz * depth
    const incoming = (vx - car.vx) * nx + (vz - car.vz) * nz
    if (incoming <= 0) return
    impact = Math.max(impact, incoming)
    car.vx += 1.16 * incoming * nx
    car.vz += 1.16 * incoming * nz
  }
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading)
  function contact(x, z, w, d, vx, vz) {
    if (Math.abs(car.x - x) > w + 2.5 || Math.abs(car.z - z) > d + 2.5) return
    for (const l of [1.22, -1.22, 0]) {
      const dx = car.x + sin * l - x, dz = car.z - cos * l - z
      const ox = dx - Math.max(-w, Math.min(w, dx))
      const oz = dz - Math.max(-d, Math.min(d, dz))
      const distance = Math.hypot(ox, oz)
      if (distance >= 1) continue
      if (distance > 0) push(ox / distance, oz / distance, 1 - distance, vx, vz)
      else if (w - Math.abs(dx) < d - Math.abs(dz)) push(Math.sign(dx) || 1, 0, w - Math.abs(dx) + 1, vx, vz)
      else push(0, Math.sign(dz) || 1, d - Math.abs(dz) + 1, vx, vz)
    }
  }
  for (const o of obstacles) contact(o.x, o.z, o.w, o.d)
  for (const t of traffic) {
    const length = t.model === 3 ? 2.55 : 2.17
    contact(t.x, t.z, t.ns ? 1 : length, t.ns ? length : 1, t.vx, t.vz)
  }
  for (const s of [-1, 1]) {
    contact(s * 324, 0, 2.3, 325)
    contact(0, s * 324, 325, 2.3)
  }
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
