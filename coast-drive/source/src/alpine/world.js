import * as T from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
export const radius = 115,
  half = 175
export function edge(car) {
  const x = car.x,
    z = car.z - T.MathUtils.clamp(car.z, -half, half)
  const d = Math.hypot(x, z),
    diff = d - radius
  if (Math.abs(diff) <= 6.5) return
  const nx = x / d,
    nz = z / d,
    offset = diff - Math.sign(diff) * 6.5
  car.x -= nx * offset
  car.z -= nz * offset
  const v = nx * car.vx + nz * car.vz
  if (v * diff > 0) {
    car.vx -= 1.1 * v * nx
    car.vz -= 1.1 * v * nz
    car.yawRate *= 0.7
  }
}
export function valley(scene, renderer) {
  let seed = 131
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const sun = new T.DirectionalLight(0xffebce, 3.25)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {
    left: -8,
    right: 8,
    top: 8,
    bottom: -8,
    near: 1,
    far: 65,
  })
  sun.shadow.normalBias = 0.012
  sun.shadow.bias = -0.0002
  sun.shadow.camera.updateProjectionMatrix()
  const light = new T.Vector3(19, 23, -14)
  sun.position.copy(light)
  scene.add(sun, sun.target, new T.HemisphereLight(0xd5ebff, 0xcdb89a, 1.25))
  const sky = new Sky()
  sky.scale.setScalar(3800)
  const u = sky.material.uniforms
  u.sunPosition.value.copy(light).normalize().multiplyScalar(450000)
  u.turbidity.value = 4
  u.rayleigh.value = 1.45
  scene.add(sky)
  scene.fog = new T.FogExp2(0xbed5ec, 0.00143)
  function mesh(g, m) {
    const o = new T.Mesh(g, m)
    scene.add(o)
    return o
  }
  const std = (color, props = {}) =>
    new T.MeshStandardMaterial({ color, ...props })
  // Fractal ridges with slope-dependent snow cover.
  const hash = (i, j) => {
    const v = Math.sin(i * 127.1 + j * 311.7) * 43758.545
    return v - Math.floor(v)
  }
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j
    return T.MathUtils.lerp(
      T.MathUtils.lerp(hash(i, j), hash(i + 1, j), a),
      T.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), a),
      b,
    )
  }
  const land = new T.PlaneGeometry(2350, 2350, 230, 230).rotateX(-Math.PI / 2)
  const p = land.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      d = Math.hypot(x, z - T.MathUtils.clamp(z, -half, half))
    let h = 0
    for (let f = 290; f > 3; f *= 0.5)
      h += f * (1 - Math.abs(2 * noise(x / f + 3, z / f) - 1))
    p.setY(i, (h * 0.32 + 2) * T.MathUtils.smoothstep(d, 228, 740) - 16)
  }
  land.computeVertexNormals()
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      slope = land.attributes.normal.getY(i)
    const c = new T.Color(y < 27 + random() * 7 ? 0x234437 : 0x655f59)
    if (y > 115 + random() * 12 - 32 * slope && slope > 0.5) c.setHex(0xeaf5ff)
    c.multiplyScalar(0.74 + random() * 0.36).toArray(colors, i * 3)
  }
  land.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  mesh(land, std(0xffffff, { vertexColors: true, flatShading: true }))
  mesh(
    new T.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2),
    std(0x196777, { roughness: 0.28 }),
  ).position.y = -1.4
  const length = 4 * half + 2 * Math.PI * radius
  function route(l, w, y) {
    const r = radius + w
    if (l < 2 * half) return [r, y, half - l]
    l -= 2 * half
    if (l < Math.PI * radius)
      return [r * Math.cos(l / radius), y, -half - r * Math.sin(l / radius)]
    l -= Math.PI * radius
    if (l < 2 * half) return [-r, y, l - half]
    const a = (l - 2 * half) / radius
    return [-r * Math.cos(a), y, half + r * Math.sin(a)]
  }
  function ribbon(l1, l2, w1, w2, y1, y2, m, n = 512) {
    const g = new T.PlaneGeometry(1, 1, 1, n)
    for (let i = 0; i <= n; i++)
      for (let j = 0; j < 2; j++) {
        const l = l1 + ((l2 - l1) * i) / n
        g.attributes.position.setXYZ(
          i * 2 + j,
          ...route(l, j ? w2 : w1, j ? y2 : y1),
        )
        g.attributes.uv.setXY(i * 2 + j, j, l / 16)
      }
    if (w2 > w1) {
      const ix = g.index.array
      for (let i = 0; i < ix.length; i += 3)
        [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]
    }
    g.computeVertexNormals()
    m.side = T.DoubleSide
    mesh(g, m).receiveShadow = true
  }
  function grain(base) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1024
    const ctx = canvas.getContext('2d'),
      im = ctx.createImageData(1024, 1024)
    for (let i = 0; i < im.data.length; i += 4) {
      const x = (i / 4) % 1024,
        y = Math.floor(i / 4096)
      const a =
        0.62 +
        random() * 0.61 +
        noise(x / 87, y / 93) * 0.22 -
        0.13 * Math.cos(x * 0.025)
      im.data.set([...base.map((c) => c * a), 255], i)
    }
    ctx.putImageData(im, 0, 0)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
    return map
  }
  ribbon(0, length, -8, 8, 0, 0, std(0xffffff, { map: grain([53, 54, 57]) }))
  const grass = std(0xffffff, { map: grain([78, 90, 40]) })
  const rail = std(0x90979a, { metalness: 0.55 }),
    white = std(0xeeeae0)
  function instances(g, m, count, place) {
    const batch = new T.InstancedMesh(g, m, count),
      obj = new T.Object3D()
    for (let i = 0; i < count; i++) {
      place(obj, i)
      obj.updateMatrix()
      batch.setMatrixAt(i, obj.matrix)
    }
    scene.add(batch)
  }
  const needles = document.createElement('canvas')
  needles.width = 384
  needles.height = 768
  const brush = needles.getContext('2d')
  brush.fillStyle = '#423629'
  brush.fillRect(187, 84, 10, 684)
  for (let j = 0; j < 540; j++) {
    const y = 650 - j * 1.18,
      r = (random() - 0.5) * y * 0.54
    brush.strokeStyle = ['#18352c', '#233e32', '#304936', '#42563e'][j % 4]
    brush.beginPath()
    brush.moveTo(192, y)
    for (let k = 1; k <= 55; k++) {
      const t = k / 55
      brush.lineTo(
        192 + r * t,
        y +
          Math.abs(r) * t * 0.36 -
          random() * (1 - t * 0.6) * Math.min(56, y * 0.28),
      )
    }
    brush.lineWidth = 3
    brush.stroke()
  }
  const treeMap = new T.CanvasTexture(needles)
  treeMap.colorSpace = T.SRGBColorSpace
  const pine = new T.MeshLambertMaterial({
    map: treeMap,
    alphaTest: 0.41,
    side: T.DoubleSide,
  })
  for (const s of [-1, 1]) {
    ribbon(0, length, s * 8, s * 22, -0.01, -0.75, grass)
    ribbon(0, length, s * 22, s * 25, -0.75, -2, std(0x665a49))
    ribbon(0, length, s * 6.81, s * 6.95, 0.008, 0.008, white)
    ribbon(0, length, s * 7.86, s * 7.86, 0.49, 0.73, rail)
    ribbon(0, length, s * 7.86, s * 7.99, 0.73, 0.73, white)
    instances(new T.BoxGeometry(0.13, 0.77, 0.14), rail, 280, (o, i) =>
      o.position.set(...route((length * i) / 280, s * 7.98, 0.37)),
    )
    instances(new T.PlaneGeometry(1, 1), pine, 540, (o, i) => {
      const h = 3 + hash(i, s) * 8,
        w = 12 + hash(i, 9) * 9
      const l = length * hash(i, 7)
      o.position.set(...route(l, w * s, h * 0.5 - 0.7))
      o.rotation.y = Math.atan2(-o.position.x, -o.position.z) + 0.66
      o.scale.set(h * 0.48, h, 1)
      if ((s === 1 && l < half * 2) || (s === -1 && l < half * 2 && i % 5))
        o.scale.setScalar(0)
    })
  }
  const yellow = std(0xf8c15b)
  const dash = new T.BoxGeometry(0.15, 0.004, 4)
  instances(dash, yellow, 144, (o, i) => {
    const l = (i * length) / 144
    o.position.set(...route(l, 0, 0.009))
    o.lookAt(...route(l + 1, 0, 0.009))
  })
  const shadowCanvas = document.createElement('canvas')
  shadowCanvas.width = shadowCanvas.height = 128
  const ctx = shadowCanvas.getContext('2d')
  ctx.filter = 'blur(8px)'
  ctx.fillRect(14, 14, 100, 100)
  const contact = mesh(
    new T.PlaneGeometry(2.88, 5.8).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(shadowCanvas),
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    }),
  )
  const probe = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType })
  const camera = new T.CubeCamera(0.1, 4500, probe)
  camera.position.set(radius, 1, 0)
  camera.update(renderer, scene)
  scene.environment = probe.texture
  scene.environmentIntensity = 0.61
  return (car) => {
    contact.position.set(car.x, 0.018, car.z)
    contact.rotation.y = -car.heading
    sun.target.position.set(car.x, 0, car.z)
    sun.position.copy(sun.target.position).add(light)
  }
}
