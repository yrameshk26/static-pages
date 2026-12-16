import { length, nearest, route } from './route.js'

const wrap = (l) => (l + length) % length

function place(c) {
  const [x, y, z] = route(c.l, c.dir * 3.45)
  const [ahead, , north] = route(c.l + c.dir * 1.5, c.dir * 3.45)
  c.x = x
  c.y = y
  c.z = z
  c.heading = Math.atan2(ahead - x, z - north)
  c.vx = c.speed * Math.sin(c.heading)
  c.vz = -c.speed * Math.cos(c.heading)
}

export function villageTraffic() {
  const cars = []
  const count = 48
  for (const dir of [1, -1]) {
    const first = cars.length
    for (let i = 0; i < count; i++) {
      const l = wrap(
        (dir === 1 ? 25 : 16) +
          (i * length) / count +
          9 * Math.sin(i * 7.81 + dir),
      )
      const c = {
        l,
        dir,
        speed: 9,
        cruise: 14 + 2 * Math.sin(i * 2.31),
        next: first + ((i + dir + count) % count),
      }
      place(c)
      cars.push(c)
    }
  }
  return cars
}

export function advanceVillage(cars, dt, player) {
  const p = nearest(player.x, player.z)
  for (const c of cars) {
    const lead = cars[c.next]
    let gap = wrap((lead.l - c.l) * c.dir)
    if (p && Math.abs(p.w - c.dir * 3.45) < 2.45)
      gap = Math.min(gap, wrap((p.l - c.l) * c.dir))
    const limit = c.l < 205 || c.l > length - 80 ? 9.5 : c.cruise
    const target = Math.min(limit, Math.max(0, (gap - 7) * 0.86))
    c.speed = Math.min(
      Math.max(0, (gap - 6.5) / dt),
      Math.max(c.speed - 7 * dt, Math.min(target, c.speed + 2.4 * dt)),
    )
  }
  for (const c of cars) {
    c.l = wrap(c.l + dt * c.speed * c.dir)
    place(c)
  }
}
