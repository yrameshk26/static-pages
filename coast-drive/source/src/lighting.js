import * as T from 'three'
import { texture } from './textures.js'
import { roadHeight } from './terrain.js'

// Project the light pools onto a road-following grid. Five extra realtime
// lights would add fragment work to every building and its reflection.
export function vehicleLights(scene) {
  const map = texture(256, 512, (ctx, w, h) => {
    ctx.translate(w / 2, h * .7)
    ctx.scale(w / 10, h / 20)
    function pool(x, z, width, length, color) {
      ctx.save()
      ctx.translate(x, z)
      ctx.scale(width, length)
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      glow.addColorStop(0, color)
      glow.addColorStop(1, 'transparent')
      ctx.fillStyle = glow
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
    for (const side of [-1, 1]) {
      pool(side * 1.1, -7.4, 3.2, 6.6, '#9ed7ff67')
      pool(side * .78, -4.28, 1.65, 2.4, '#d2f2ff7a')
      pool(side * .91, 0, .97, 2.5, '#ff772df0')
      pool(side * .72, 2.9, 1.18, 2.6, '#ff102edd')
    }
  })
  const geometry = new T.PlaneGeometry(10, 20, 10, 28).rotateX(-Math.PI / 2).translate(0, 0, -4)
  const mat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, vertexColors: true })
  const glow = new T.Mesh(geometry, mat)
  glow.renderOrder = 5
  glow.frustumCulled = false
  scene.add(glow)
  const p = geometry.attributes.position
  const colors = new T.BufferAttribute(new Float32Array(3 * p.count), 3)
  geometry.setAttribute('color', colors)
  return car => {
    const { x, z, heading, damage, braking } = car
    const c = Math.cos(heading), s = Math.sin(heading)
    const h = roadHeight(x, z)
    glow.position.set(x, h + .039, z)
    glow.rotation.y = -heading
    mat.opacity = .6 / (1 + Math.max(0, car.y - h) * 1.8)
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getZ(i)
      p.setY(i, roadHeight(x + c * u - s * v, z + s * u + c * v) - h)
      const light = v < -2 ? 1 : v > 2 && braking ? 1.15 : .56
      const end = v < -2 ? damage?.front : v > 2 ? damage?.rear : 0
      const side = u < 0 ? damage?.left : damage?.right
      const value = light * (1 - Math.max(end || 0, side || 0))
      colors.setXYZ(i, value, value, value)
    }
    p.needsUpdate = colors.needsUpdate = true
  }
}
