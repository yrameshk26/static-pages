import * as T from 'three'
import { route, nearest } from './route.js'

export function village(scene) {
  const groups = new Map()
  function part(color, x, y, z, w, h, d, angle = 0) {
    if (!groups.has(color)) groups.set(color, [])
    const obj = new T.Object3D()
    obj.position.set(x, y, z)
    obj.rotation.z = angle
    obj.scale.set(w, h, d)
    obj.updateMatrix()
    groups.get(color).push(frame.clone().multiply(obj.matrix))
  }
  const frame = new T.Matrix4()
  const wood = 0x4e3025,
    glass = 0x20363b,
    stone = 0xc9bfa8
  for (let i = 0; i < 11; i++) {
    const side = i % 2 ? 1 : -1,
      l = i * 19 - 28
    const [x, y, z] = route(l, side * 16, -1.3)
    const p = nearest(x, z)
    frame
      .makeRotationY(Math.atan2(-side * p.nx, -side * p.nz))
      .setPosition(x, y, z)
    const roof = [0x54332b, 0x753326, 0x30343b][i % 3]
    const h = i % 3 === 1 ? 5.8 : 7.6
    part(stone, 0, 1.9, 0, 10, 3.8, 7)
    part(i % 2 ? 0x85533b : 0xe2d9c3, 0, (h + 3.8) / 2, 0, 10, h - 3.8, 7)
    for (let j = 0; j < 14; j++)
      part(wood, 0, h + j * 0.21, 0, 10 - j * 0.71, 0.23, 7)
    for (const s of [-1, 1]) {
      for (const dz of [-1.8, 0.1, 2])
        for (const b of [2.45, h - 1.1]) {
          part(wood, s * 5.04, b, dz, 0.14, 1.58, 1.15)
          part(glass, s * 5.13, b, dz, 0.06, 1.34, 0.98)
          part(stone, s * 5.17, b, dz, 0.05, 1.34, 0.055)
          part(wood, s * 5.14, b - 0.77, dz, 0.27, 0.1, 1.34)
        }
      part(wood, s * 5.05, 3.79, 0, 0.18, 0.16, 7.2)
      part(wood, s * 5.05, 1.03, 0, 0.18, 0.35, 7.2)
      part(roof, s * 2.87, h + 1.25, 0, 6.98, 0.31, 9, -s * 0.51)
      part(wood, s * 4.85, h * 0.5, 3.55, 0.22, h, 0.2)
      for (const b of [2.45, h - 1.1]) {
        for (const k of [1.7, 3.7]) {
          part(wood, s * k, b, 3.56, 1.38, 1.64, 0.14)
          part(glass, s * k, b, 3.65, 1.15, 1.38, 0.06)
          part(stone, s * k, b, 3.69, 0.064, 1.38, 0.07)
        }
      }
    }
    part(wood, 0, 2, 3.56, 1.45, 2.6, 0.18)
    part(wood, 0, h - 2, 4, 10, 0.19, 1.3)
    part(wood, 0, h - 1.16, 4.57, 10, 0.13, 0.12)
    for (let j = -15; j <= 15; j++)
      part(wood, j * 0.32, h - 1.54, 4.57, 0.088, 0.85, 0.095)
    part(0x73635b, 2, h + 1.89, -1, 0.76, 4, 0.78)
    if (i === 4) {
      part(stone, -3, 7, -1, 3.3, 14, 3.3)
      for (let j = 0; j < 22; j++)
        part(0x353739, -3, 14 + 0.32 * j, -1, 4 - 0.18 * j, 0.34, 4 - 0.18 * j)
      part(glass, -3, 12.3, 0.67, 1, 2, 0.14)
    }
  }
  for (const [color, list] of groups) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial({ color }),
      list.length,
    )
    list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    scene.add(mesh)
  }
}
