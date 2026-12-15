import * as T from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { length, steps, route, roadHeight, nearest } from './route.js'
import { village } from './village.js'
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
  scene.fog = new T.FogExp2(0xbed5ec, 0.00105)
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
  const land = new T.PlaneGeometry(3200, 3200, 320, 320).rotateX(-Math.PI / 2)
  const p = land.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      d = Math.hypot(x, z)
    let h = 0
    for (let f = 290; f > 3; f *= 0.5)
      h += f * (1 - Math.abs(2 * noise(x / f + 3, z / f) - 1))
    p.setY(i, (h * 0.69 + 7) * T.MathUtils.smoothstep(d, 475, 915) - 16)
  }
  land.computeVertexNormals()
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      slope = land.attributes.normal.getY(i)
    const c = new T.Color(y < 27 + random() * 7 ? 0x234437 : 0x655f59)
    if (y > 175 + random() * 32 - 60 * slope && slope > 0.5) c.setHex(0xeaf5ff)
    c.multiplyScalar(0.74 + random() * 0.36).toArray(colors, i * 3)
  }
  land.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  mesh(land, std(0xffffff, { vertexColors: true, flatShading: true }))

  const water = std(0x0e666b, { roughness: 0.34, metalness: 0.22 })
  const ripple = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < ripple.length; i += 4) {
    const x = (i / 4) % 256,
      y = i >> 10
    ripple.set(
      [
        127 + random() * 6,
        126 + Math.sin(y * 0.56 + noise(x / 17, y / 9) * 5) * 12,
        254,
        255,
      ],
      i,
    )
  }
  const waves = new T.DataTexture(ripple, 256, 256)
  waves.wrapS = waves.wrapT = T.RepeatWrapping
  waves.repeat.set(64, 64)
  waves.needsUpdate = true
  water.normalMap = waves
  mesh(
    new T.PlaneGeometry(2100, 2100).rotateX(-Math.PI / 2),
    water,
  ).position.y = -3
  // Build a continuous sloping shoreline beneath the road except at the viaduct.
  const size = 480,
    stride = size + 1
  const shelf = new T.PlaneGeometry(960, 960, size, size).rotateX(-Math.PI / 2)
  const ground = shelf.attributes.position
  const height = new Float32Array(ground.count).fill(-8)
  for (let l = 0; l < length; l += 2) {
    if (l > 270 && l < 475) continue
    const [x, y, z] = route(l)
    const cx = Math.round((x + 480) / 2),
      cz = Math.round((z + 480) / 2)
    for (let j = cz - 32; j <= cz + 32; j++)
      for (let i = cx - 32; i <= cx + 32; i++) {
        const k = j * stride + i,
          d = Math.hypot(i * 2 - 480 - x, j * 2 - 480 - z)
        height[k] = Math.max(
          height[k],
          y - 1.5 - Math.max(0, d - 18) * (0.45 + y * 0.018),
        )
      }
  }
  const shades = []
  for (let i = 0; i < height.length; i++) {
    const y = height[i],
      x = ground.getX(i),
      z = ground.getZ(i)
    const c = new T.Color(y < -1.8 || (y > 4 && y < 29) ? 0x686257 : 0x637439)
    c.multiplyScalar(0.54 + 0.64 * noise(x / 9, z / 9)).toArray(shades, i * 3)
    ground.setY(i, y + random() * 0.4)
  }
  shelf.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  // Cull submerged terrain triangles before sending the mesh to the GPU.
  const visible = []
  const indices = shelf.index.array
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k],
      b = indices[k + 1],
      c = indices[k + 2]
    if (Math.max(ground.getY(a), ground.getY(b), ground.getY(c)) >= -3)
      visible.push(a, b, c)
  }
  shelf.setIndex(visible)
  shelf.computeVertexNormals()
  mesh(shelf, std(0xffffff, { vertexColors: true }))
  village(scene)
  function ribbon(l1, l2, w1, w2, y1, y2, m, n = steps) {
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
        0.08 * Math.cos(x * 0.025)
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
  const rail = std(0x696e70, { metalness: 0.55 }),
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
    for (const [a, b] of [
      [0, 270],
      [475, length],
    ]) {
      ribbon(a, b, s * 8, s * 21, -0.01, -0.8, grass, Math.ceil(b - a))
      ribbon(a, b, s * 21, s * 23, -0.8, -6, std(0x635c50), Math.ceil(b - a))
    }
    ribbon(248, 495, s * 8, s * 8, 0, -1.15, std(0x615953), 250)
    instances(new T.BoxGeometry(1.2, 5, 1.65), std(0x837e75), 12, (o, i) =>
      o.position.set(...route(256 + i * 21, s * 6, -3)),
    )
    instances(new T.BoxGeometry(0.11, 0.13, 0.09), std(0xffad24), 180, (o, i) =>
      o.position.set(...route((length * i) / 180, s * 7.83, 0.62)),
    )
    ribbon(0, length, s * 6.81, s * 6.95, 0.008, 0.008, white)
    ribbon(0, length, s * 7.86, s * 7.86, 0.49, 0.73, rail)
    ribbon(0, length, s * 7.86, s * 7.99, 0.73, 0.73, white)
    instances(new T.BoxGeometry(0.13, 0.77, 0.14), rail, 280, (o, i) =>
      o.position.set(...route((length * i) / 280, s * 7.98, 0.37)),
    )
    for (const rotation of [0, Math.PI / 2])
      instances(new T.PlaneGeometry(1, 1), pine, 730, (o, i) => {
        const h = 4 + hash(i, s) * 10,
          w = 13 + hash(i, 9) * 7
        const l = length * hash(i, 7 + s)
        o.position.set(...route(l, w * s, h * 0.5 - 0.7))
        o.rotation.y = rotation + hash(i, 5) * 3
        o.scale.set(h * 0.48, h, 1)
        if (
          l < 485 ||
          l > length - 70 ||
          (s === -1 && l > 940 && l < 1390) ||
          (s === 1 && l > 1500 && l < 1770)
        )
          o.scale.setScalar(0)
      })
  }
  const yellow = std(0xf8c15b)
  const dash = new T.BoxGeometry(0.15, 0.004, 4)
  instances(dash, yellow, 216, (o, i) => {
    const l = (i * length) / 216
    o.position.set(...route(l, 0, 0.009))
    o.lookAt(...route(l + 0.05, 0, 0.009))
  })
  // Chevron boards face oncoming drivers on the outside of tighter turns.
  const turns = []
  for (let l = 12; l < length; l += 17) {
    const [x, , z] = route(l)
    const { nx, nz } = nearest(x, z)
    const [tx, , tz] = route(l + 17)
    const bend = (tx - x) * nx + (tz - z) * nz
    if (Math.abs(bend) > 1.65) turns.push({ l, s: Math.sign(bend), nx, nz })
  }
  instances(new T.BoxGeometry(0.09, 1.82, 0.09), rail, turns.length, (o, i) => {
    const { l, s } = turns[i]
    o.position.set(...route(l, -8.15 * s, 0.9))
  })
  for (const s of [-1, 1]) {
    const board = document.createElement('canvas')
    board.width = board.height = 128
    const c = board.getContext('2d')
    c.fillStyle = '#ffd02d'
    c.fillRect(0, 0, 128, 128)
    c.strokeStyle = '#131412'
    c.lineWidth = 27
    c.beginPath()
    c.moveTo(64 - s * 28, 0)
    c.lineTo(64 + s * 28, 64)
    c.lineTo(64 - s * 28, 128)
    c.stroke()
    const tex = new T.CanvasTexture(board)
    tex.colorSpace = T.SRGBColorSpace
    const signs = turns.filter((t) => t.s === s)
    instances(
      new T.PlaneGeometry(1.12, 1.26),
      new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }),
      signs.length,
      (o, i) => {
        const { l, nx, nz } = signs[i]
        o.position.set(...route(l, -s * 8.15, 1.77))
        o.rotation.y = Math.atan2(-nz, nx) + s * 0.3
      },
    )
  }
  for (let j = 0; j < 2; j++)
    instances(
      new T.BoxGeometry(0.5, 0.006, 0.5),
      j ? white : std(0x18191b),
      28,
      (o, i) => {
        const [x, y, z] = route(
          (((i + j) % 2) - 0.5) * 0.5,
          (i - 13.5) * 0.5,
          0.018,
        )
        const { nx, nz } = nearest(x, z)
        o.position.set(x, y, z)
        o.rotation.y = Math.atan2(-nz, nx)
      },
    )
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
  camera.position.set(...route(0, 0, 1))
  camera.update(renderer, scene)
  scene.environment = probe.texture
  scene.environmentIntensity = 0.61
  return (car) => {
    const p = nearest(car.x, car.z)
    const grade =
      (roadHeight(car.x + p.nz, car.z - p.nx) -
        roadHeight(car.x - p.nz, car.z + p.nx)) *
      0.5
    contact.position.set(car.x, p.y + 0.031, car.z)

    contact.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(-grade * p.nz, 1, grade * p.nx).normalize(),
    )
    contact.rotateY(-car.heading)
    waves.offset.x = performance.now() * 0.000018
    sun.target.position.set(car.x, car.y, car.z)
    sun.position.copy(sun.target.position).add(light)
  }
}
