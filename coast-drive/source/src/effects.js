import * as T from 'three'
import { texture } from './textures.js'
import { roadHeight } from './terrain.js'

const rand = T.MathUtils.randFloat

function contactShadow(scene) {
  const map = texture(128, 256, c => {
    c.filter = 'blur(8px)'
    c.fillRect(16, 19, 96, 218)
  })
  const shadow = new T.Mesh(new T.PlaneGeometry(2.8, 5.35, 4, 8).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, opacity: .8, depthWrite: false }))
  scene.add(shadow)
  const p = shadow.geometry.attributes.position
  return (car, sin, cos) => {
    const h = roadHeight(car.x, car.z)
    const air = Math.max(0, car.y - h)
    const size = 1 + Math.min(.34, air * .1)
    shadow.position.set(car.x, h + .021, car.z)
    shadow.rotation.y = -car.heading
    shadow.scale.set(size, 1, size)
    shadow.material.opacity = .8 / (1 + .6 * air)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * size, z = p.getZ(i) * size
      p.setY(i, roadHeight(car.x + cos * x - sin * z, car.z + sin * x + cos * z) - h)
    }
    p.needsUpdate = true
  }
}

// Skid strips and smoke each occupy one draw call, independent of their count.
function quads(scene, capacity, material) {
  const geometry = new T.BufferGeometry(), indices = []
  const position = new T.BufferAttribute(new Float32Array(capacity * 12), 3)
  geometry.setAttribute('position', position.setUsage(T.DynamicDrawUsage))
  for (let i = 0; i < capacity * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  geometry.setIndex(indices)
  geometry.setDrawRange(0, 0)
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  return mesh
}

function skidMarks(scene) {
  const capacity = 512
  const mesh = quads(scene, capacity, new T.MeshBasicMaterial({
    color: 0x151721, transparent: true, opacity: .48, depthWrite: false,
  }))
  const g = mesh.geometry, pos = g.attributes.position
  const last = [null, null]
  let cursor = 0
  function vertex(i, x, z) {
    pos.setXYZ(i, x, roadHeight(x, z) + .027, z)
  }
  function mark(wheel, x, z, sliding) {
    if (!sliding) {
      last[wheel] = null
      return
    }
    const p = last[wheel] ??= new T.Vector2(x, z)
    const dx = x - p.x, dz = z - p.y, length = Math.hypot(dx, dz)
    if (length < .08) return
    if (length < 8) {
      const u = -.128 * dz / length, v = .128 * dx / length
      const steps = Math.ceil(length / .8)
      for (let j = 0; j < steps; j++) {
        const a = p.x + dx * j / steps, b = p.y + dz * j / steps
        const c = a + dx / steps, d = b + dz / steps, k = cursor * 4
        vertex(k, a - u, b - v)
        vertex(k + 1, a + u, b + v)
        vertex(k + 2, c + u, d + v)
        vertex(k + 3, c - u, d - v)
        cursor = (cursor + 1) % capacity
      }
      g.drawRange.count = Math.min(capacity * 6, g.drawRange.count + steps * 6)
      pos.needsUpdate = true
    }
    p.set(x, z)
  }
  return { mesh, mark, reset() { last.fill(null); cursor = g.drawRange.count = 0 } }
}

function smokeCloud(scene) {
  const capacity = 36
  // Expand each puff in camera space so it still faces the viewer when
  // orbiting the car. Fade at the near plane to keep the bumper view clear.
  const mesh = quads(scene, capacity, new T.ShaderMaterial({
    depthWrite: false, transparent: true,
    vertexShader: `
      attribute vec2 cloud;
      varying vec2 vOffset;
      varying vec2 vShade;
      void main() {
        vec4 center = modelViewMatrix * vec4(position, 1.);
        vOffset = uv * 2. - 1.;
        center.xy += vOffset * (.17 + .69 * (1. - cloud.y));
        vShade = vec2(cloud.x, .37 * cloud.y * smoothstep(.35, 1.35, -center.z));
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      varying vec2 vOffset;
      varying vec2 vShade;
      void main() {
        float alpha = 1. - smoothstep(0., 1., length(vOffset));
        gl_FragColor = vec4(vec3(vShade.x), vShade.y * alpha);
        #include <colorspace_fragment>
      }`,
  }))
  const g = mesh.geometry, pos = g.attributes.position
  const cloud = new T.BufferAttribute(new Float32Array(capacity * 8), 2)
  g.setAttribute('cloud', cloud.setUsage(T.DynamicDrawUsage))
  const uv = new T.BufferAttribute(new Float32Array(capacity * 8), 2)
  for (let i = 0; i < capacity; i++) uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8)
  g.setAttribute('uv', uv)
  const pool = Array.from({ length: capacity }, () => ({ life: 0 }))
  let cursor = 0
  function puff(x, y, z, soot = false) {
    const p = pool[cursor]
    cursor = (cursor + 1) % capacity
    p.x = x
    p.y = y
    p.z = z
    p.vx = rand(-.75, .75)
    p.vy = soot ? rand(1.5, 2.7) : rand(.36, 1)
    p.vz = rand(-.75, .75)
    p.grey = soot ? rand(.06, .19) : rand(.61, .86)
    p.life = p.max = soot ? rand(.88, 1.36) : rand(.44, .95)
  }
  function step(dt) {
    let k = 0
    for (const p of pool) {
      if (p.life <= 0 || (p.life -= dt) <= 0) continue
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      for (let i = 0; i < 4; i++) {
        pos.setXYZ(k, p.x, p.y, p.z)
        cloud.setXY(k++, p.grey, p.life / p.max)
      }
    }
    g.setDrawRange(0, k * 1.5)
    if (k) pos.needsUpdate = cloud.needsUpdate = true
  }
  return { mesh, puff, step, reset() { for (const p of pool) p.life = 0 } }
}

function fragments(scene) {
  const capacity = 80
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), capacity)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  const pool = Array.from({ length: capacity }, () => ({ life: 0, color: new T.Color() }))
  const obj = new T.Object3D(), color = new T.Color()
  const shades = [0x1c2027, 0x525968, 0xa9bfc6, 0x901626]
  let cursor = 0
  function burst(car, x, y, z, force, landing = false) {
    const count = Math.min(48, 5 + Math.floor(force * 1.65))
    for (let i = 0; i < count; i++) {
      const p = pool[cursor]
      cursor = (cursor + 1) % capacity
      p.spark = landing || i % 3 !== 0
      p.x = x
      p.y = y
      p.z = z
      const speed = rand(2, Math.min(16, 4 + force * .53))
      const angle = rand(0, Math.PI * 2)
      p.vx = Math.sin(angle) * speed + (car.vx ?? 0) * .3
      p.vy = rand(1, p.spark ? 5 : 7)
      p.vz = Math.cos(angle) * speed + (car.vz ?? 0) * .3
      p.size = p.spark ? rand(.012, .029) : rand(.038, .112)
      p.life = p.max = p.spark ? rand(.2, .58) : rand(1.3, 2.65)
      p.color.setHex(shades[i % shades.length])
    }
  }
  function step(dt) {
    mesh.count = 0
    for (const p of pool) {
      if (p.life <= 0 || (p.life -= dt) <= 0) continue
      p.x += p.vx * dt
      p.z += p.vz * dt
      p.vy -= 14 * dt
      p.y += p.vy * dt
      const h = roadHeight(p.x, p.z) + .022
      if (p.y < h) {
        p.y = h
        p.vy = Math.abs(p.vy) * .32
        p.vx *= .68
        p.vz *= .68
      }
      obj.position.set(p.x, p.y, p.z)
      const r = p.size * Math.min(1, p.life * 6)
      if (p.spark) {
        const t = p.life / p.max
        color.setRGB(1, .2 + .78 * t, .025 + .49 * t ** 3)
        obj.scale.set(r, r, .04 + t * .25)
        obj.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz)
      } else {
        color.copy(p.color)
        obj.scale.set(r, .38 * r, 1.7 * r)
        obj.rotation.set(p.y * 4, p.max * 8, p.y * 7)
      }
      obj.updateMatrix()
      mesh.setMatrixAt(mesh.count, obj.matrix)
      mesh.setColorAt(mesh.count++, color)
    }
    if (mesh.count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
  }
  return { mesh, burst, step, reset() { for (const p of pool) p.life = 0 } }
}

export function groundEffects(scene) {
  const shadow = contactShadow(scene), tracks = skidMarks(scene)
  const smoke = smokeCloud(scene), chips = fragments(scene)
  let owner, damage, skidTime = 0, smokeTime = 0
  return function update(car, dt = 0, impact = 0, landing = 0) {
    const sin = Math.sin(car.heading), cos = Math.cos(car.heading)
    shadow(car, sin, cos)
    const garage = !car.spec && !car.damage
    tracks.mesh.visible = smoke.mesh.visible = chips.mesh.visible = !garage
    if (garage) return
    if (car !== owner || (damage > 0 && !car.damage?.total)) {
      if (car !== owner) tracks.reset()
      smoke.reset()
      chips.reset()
      skidTime = smokeTime = 0
      owner = car
    }
    damage = car.damage?.total ?? 0
    const halfTrack = (car.spec?.track ?? 1.6) / 2
    const axle = (car.spec?.wheelbase ?? 2.7) / 2
    skidTime -= dt
    for (let i = 0; i < 2; i++) {
      const r = i ? halfTrack : -halfTrack
      const x = car.x + cos * r - sin * axle, z = car.z + sin * r + cos * axle
      const h = roadHeight(x, z)
      const gap = car.y - axle * car.pitch + r * car.roll + (car.wheelTravel?.[i + 2] ?? 0) - h
      const sliding = car.grounded && gap < .045 && car.slip > .45
      tracks.mark(i, x, z, sliding)
      if ((sliding && skidTime <= 0) || landing > 2) smoke.puff(x, h + .13, z)
      if (landing > 5) chips.burst(car, x, h + .09, z, landing, true)
    }
    if (skidTime <= 0) skidTime = .055
    if (impact > 2 && car.lastHit) {
      const { x, z } = car.lastHit
      const wx = car.x + cos * x - sin * z, wz = car.z + sin * x + cos * z
      const y = car.y + .46 - car.pitch * z + car.roll * x
      chips.burst(car, wx, y, wz, impact)
      for (let i = 0; i < Math.min(7, impact / 3); i++) smoke.puff(wx, y, wz)
    }
    const front = car.damage?.front ?? 0, rear = car.damage?.rear ?? 0
    const heat = Math.max(front, rear * .73)
    smokeTime -= dt
    if (heat > .32 && smokeTime <= 0) {
      const x = (car.damage.right > car.damage.left ? .46 : -.46) + rand(-.22, .22)
      const z = (heat === front ? -1 : 1) * (axle + .26)
      smoke.puff(car.x + cos * x - sin * z, car.y + .86 - z * car.pitch + x * car.roll,
        car.z + sin * x + cos * z, true)
      smokeTime = .078 / heat
    }
    chips.step(dt)
    smoke.step(dt)
  }
}
