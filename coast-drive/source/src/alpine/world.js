import * as T from 'three'
import {surfaces,alpineSky,pavement} from '../surfaces.js'
import { length, steps, route, roadHeight, nearest } from './route.js'
import { village } from './village.js'
export function valley(scene, renderer) {
  let seed = 131
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const sun = new T.DirectionalLight(0xffebcf, 3.05)
  sun.castShadow = true
  sun.shadow.mapSize.set(innerWidth>850?2048:1024,innerWidth>850?2048:1024)
  Object.assign(sun.shadow.camera, {
    left: -35,
    right: 35,
    top: 35,
    bottom: -35,
    near: 1,
    far: 160,
  })
  sun.shadow.normalBias = 0.012
  sun.shadow.bias = -0.0002
  sun.shadow.camera.updateProjectionMatrix()
  const light = new T.Vector3(56, 43, 26)
  sun.position.copy(light)
  scene.add(sun, sun.target, new T.HemisphereLight(0xcbe2ff, 0xbfa98e, 1.34))
  scene.add(alpineSky())
  scene.fog = new T.FogExp2(0x93adbe, 0.00155)
  function mesh(g, m) {
    const o = new T.Mesh(g, m)
    scene.add(o)
    return o
  }
  const std = (color, props = {}) =>
    new T.MeshStandardMaterial({ color, ...props })
  // Stable world-space noise for vegetation and shoreline shading.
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
  const water = std(0x15505b, { roughness: 0.19, metalness: 0.31 })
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
  waves.magFilter=waves.minFilter=T.LinearFilter
  waves.needsUpdate = true
  water.normalMap = waves
  water.normalScale.set(.31,.68)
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
  // Partition the shoreline for frustum culling rather than drawing the entire loop.
  const chunks=new Map()
  for(let i=0;i<visible.length;i+=3){
    const index=visible[i]
    const id=Math.floor(index/stride/40)*16+Math.floor(index%stride/40)
    if(!chunks.has(id))chunks.set(id,[])
    chunks.get(id).push(index,visible[i+1],visible[i+2])
  }
  const shore=std(0xffffff,{vertexColors:true})
  for(const indices of chunks.values()){
    const chunk=new T.BufferGeometry()
    chunk.attributes=shelf.attributes
    chunk.setIndex(indices)
    const bounds=new T.Box3()
    const pt=new T.Vector3()
    for(const i of indices)bounds.expandByPoint(pt.fromBufferAttribute(ground,i))
    chunk.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
    mesh(chunk,shore)
  }
  const blockers = village(scene).map(o => ({...o, heading:-o.heading}))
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
  ribbon(0,length,-8,8,0,0,pavement())
  const turf=surfaces.grass.clone()
  turf.repeat.set(4,5)
  const grass=std(0xc8c6a8,{map:turf,roughness:.94})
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
    batch.castShadow=!m.isMeshLambertMaterial
    batch.receiveShadow=!m.isMeshLambertMaterial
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
    emissive:0x152312,emissiveMap:treeMap, color:0xb4c1ac,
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
        const h = 5 + hash(i, s) * 11,
          w = 13 + hash(i, 9) * 7
        const l = length * hash(i, 7 + s)

        o.position.set(...route(l, w * s, h * 0.5 - 0.7))
        o.rotation.y = rotation + hash(i, 5) * 3
        o.scale.set(h * 0.48, h, 1)
        if (
          (l < 485 && (l>262 || l<184 || i%3!==0)) ||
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
  // Low verge vegetation breaks up the perfectly straight shoulder.
  const rng=()=>random()-.5
  instances(new T.DodecahedronGeometry(1,0),std(0x465329),520,(o,i)=>{
    const l=i<200?random()*225:480+random()*(length-485)
    const s=i%2?1:-1
    o.position.set(...route(l,s*(9.3+random()*2),-.31))
    o.rotation.set(rng(),rng()*5,rng())
    o.scale.set(.38+random(),.42+random()*.62,.45+random()*.8)
  })
  // Cluster conifers between chalet plots instead of covering the entrances.
  for(const turn of [0,Math.PI/2])instances(new T.PlaneGeometry(1,1),pine,42,(o,i)=>{
    const l=(i%10)*19-9+(hash(i,3)-.5)*5
    const s=i%2?1:-1
    const h=6+hash(i,6)*10
    o.position.set(...route(l,s*(11+hash(i,2)*9),h/2-.8))
    o.rotation.y=turn+hash(i,1)*3
    o.scale.set(h*.55,h,1)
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
  camera.position.set(...route(0, 0, 1))
  camera.update(renderer, scene)
  scene.environment = probe.texture
  scene.environmentIntensity = .58
  function update(car) {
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
    sun.target.position.set(car.x+11*Math.sin(car.heading), car.y, car.z-11*Math.cos(car.heading))
    sun.position.copy(sun.target.position).add(light)
  }
  return {update, blockers}
}
