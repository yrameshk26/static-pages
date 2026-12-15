import { CatmullRomCurve3, Vector3, MathUtils } from 'three'

// Distances in metres. Travel north from the village and cross the inlet
// before climbing the west ridge and descending through the southern bends.
const path = new CatmullRomCurve3(
  [
    [236, 54],
    [236, -52],
    [189, -145],
    [194, -238],
    [101, -317],
    [-22, -285],
    [-135, -341],
    [-245, -262],
    [-211, -145],
    [-310, -63],
    [-315, 40],
    [-218, 110],
    [-241, 225],
    [-149, 317],
    [-44, 255],
    [64, 319],
    [179, 270],
    [222, 174],
  ].map(([x, z]) => new Vector3(x, 0, z)),
  true,
)
path.arcLengthDivisions = 4096
export const length = path.getLength()
export const steps = Math.ceil(length)
const dl = length / steps
const centres = path.getSpacedPoints(steps)
const elev = (t) =>
  36 *
  MathUtils.smoothstep(t, 0.21, 0.54) *
  (1 - MathUtils.smoothstep(t, 0.58, 0.945))
const bins = new Map()
const key = (x, z) => Math.floor(x / 24) * 1000 + Math.floor(z / 24)
const segments = centres.slice(0, -1).map(({ x, z }, i) => {
  const dx = centres[i + 1].x - x,
    dz = centres[i + 1].z - z,
    len = Math.hypot(dx, dz)
  const seg = {
    x,
    z,
    dx,
    dz,
    len,
    i,
    y: elev(i / steps),
    dy: elev((i + 1) / steps) - elev(i / steps),
  }
  const id = key(x, z)
  if (!bins.has(id)) bins.set(id, [])
  bins.get(id).push(seg)
  return seg
})
export function route(l, w = 0, h = 0) {
  const f = MathUtils.euclideanModulo(l, length) / dl,
    i = Math.floor(f),
    t = f - i
  const { x, z, dx, dz, len, y, dy } = segments[i]
  return [
    x + dx * t - (w * dz) / len,
    y + dy * t + h,
    z + dz * t + (w * dx) / len,
  ]
}
export function nearest(x, z) {
  let best = Infinity,
    found,
    t
  const id = key(x, z)
  for (let u = -1; u <= 1; u++)
    for (let v = -1; v <= 1; v++) {
      const bin = bins.get(id + u * 1000 + v)
      if (!bin) continue
      for (const s of bin) {
        const a = x - s.x,
          b = z - s.z,
          k = MathUtils.clamp((a * s.dx + b * s.dz) / (s.len * s.len), 0, 1)
        const d = (a - k * s.dx) ** 2 + (b - k * s.dz) ** 2
        if (d < best) {
          best = d
          found = s
          t = k
        }
      }
    }
  if (!found) return null
  const { dx, dz, len, i, y, dy } = found,
    nx = -dz / len,
    nz = dx / len
  return {
    nx,
    nz,
    l: (i + t) * dl,
    y: y + dy * t,
    w: (x - found.x) * nx + (z - found.z) * nz,
  }
}
export const roadHeight = (x, z) => nearest(x, z)?.y ?? 0
export function edge(car) {
  const p = nearest(car.x, car.z)
  if (!p || Math.abs(p.w) <= 6.45) return p
  const { w, nx, nz } = p,
    offset = w - Math.sign(w) * 6.45
  car.x -= nx * offset
  car.z -= nz * offset
  const v = nx * car.vx + nz * car.vz
  if (v * w > 0) {
    car.vx -= 1.1 * v * nx
    car.vz -= 1.1 * v * nz
    car.yawRate *= 0.7
  }
  return p
}
export class Laps {
  distance = 0
  last = 0
  elapsed = 0
  count = 0
  tick(l, dt) {
    let d = l - this.last
    if (Math.abs(d) > length / 2) d -= Math.sign(d) * length
    this.last = l
    this.distance += d
    if (this.elapsed || Math.abs(d) > 0.0001) this.elapsed += dt
    if (this.distance >= length - 1e-6) {
      this.count++
      this.best = Math.min(this.best ?? Infinity, this.elapsed)
      this.elapsed = 0
      this.distance -= length
    }
  }
}
