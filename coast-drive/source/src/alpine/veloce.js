import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function veloce() {
  const root = new T.Group(),
    wheels = []
  const mat = (color, metalness = 0.2, roughness = 0.4) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
    })
  const paint = new T.MeshPhysicalMaterial({
    color: 0xb51c09,
    metalness: 0.48,
    roughness: 0.21,
    clearcoat: 1,
    clearcoatRoughness: 0.09,
    side: T.DoubleSide,
  })
  const black = mat(0x101316),
    trim = mat(0x25282a, 0.77, 0.27),
    rubber = mat(0x161719, 0, 0.83)
  const alloy = mat(0xa8acb1, 0.85, 0.22),
    gold = mat(0xff9800),
    seat = mat(0x632c19, 0, 0.62)
  const glass = new T.MeshPhysicalMaterial({
    color: 0x365465,
    roughness: 0.09,
    transparent: true,
    opacity: 0.74,
    metalness: 0.35,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const led = new T.MeshBasicMaterial({ color: 0xeaffff }),
    red = new T.MeshBasicMaterial({ color: 0xec1009 })
  function add(parent, geo, m, x = 0, y = 0, z = 0) {
    const o = new T.Mesh(geo, m)
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  function box(m, x, y, z, w, h, d, r = 0.01, parent = root) {
    return add(parent, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z)
  }
  function strip(m, pts, r = 0.012) {
    add(
      root,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))),
        32,
        r,
        6,
      ),
      m,
    )
  }
  function skin(m, n, k, point) {
    const pos = [],
      idx = []
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= k; j++) {
        const a = pos.length / 3,
          b = a + k + 1
        pos.push(...point(i / n, j / k))
        if (i < n && j < k) idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    add(root, g, m)
  }
  // Each station specifies depth, half width, centre height and fender height.
  const stations = [
    [-2.31, 0.78, 0.405, 0.425],
    [-2.21, 0.94, 0.48, 0.53],
    [-1.89, 1, 0.55, 0.67],
    [-1.39, 1.035, 0.65, 0.873],
    [-0.91, 0.974, 0.704, 0.805],
    [-0.32, 0.953, 0.748, 0.765],
    [0.35, 0.976, 0.759, 0.77],
    [0.94, 1.04, 0.78, 0.856],
    [1.45, 1.06, 0.79, 0.904],
    [2.08, 1.01, 0.76, 0.806],
    [2.24, 0.942, 0.784, 0.79],
  ]
  const channels = [1, 2, 3].map(
    (j) =>
      new T.SplineCurve(stations.map((row) => new T.Vector2(row[0], row[j]))),
  )
  const profile = (t) => channels.map((c) => c.getPoint(t).y)
  const depth = (t) => channels[0].getPoint(t).x
  function arch(z) {
    const d = Math.abs(Math.abs(z) - 1.365)
    return d > 0.43 ? 0.145 : 0.35 + Math.sqrt(0.43 ** 2 - d * d)
  }
  for (const s of [-1, 1]) {
    function top(t, u) {
      const [w, h, f] = profile(t)
      return [
        s * w * u,
        h + (f - h) * u ** 3 + 0.017 * Math.sin(Math.PI * u) - 0.045 * u ** 28,
        depth(t),
      ]
    }
    skin(paint, 192, 32, top)
    function side(t, u) {
      const [x, y, z] = top(t, 1)
      return [
        x * (1 - 0.038 * u - 0.034 * Math.sin(Math.PI * u) ** 4),
        y + (arch(z) - y) * u,
        z,
      ]
    }
    skin(paint, 320, 12, side)
    skin(black, 320, 1, (t, u) => {
      const [x, y, z] = side(t, 1)
      return [x - s * u * 0.23, y - 0.092 * u, z]
    })
    box(black, 0.9 * s, 0.135, 0.01, 0.17, 0.09, 1.97)
    strip(
      paint,
      [
        [0.95 * s, 0.19, -0.92],
        [0.94 * s, 0.205, 0.13],
        [0.99 * s, 0.32, 0.91],
      ],
      0.025,
    )
    skin(black, 24, 2, (t, u) => [
      s * (0.936 + 0.048 * t),
      0.256 + 0.055 * t + u * 0.343 * t,
      0.06 + 0.8 * t - 0.075 * u,
    ])
    box(trim, 0.969 * s, 0.68, 0.465, 0.018, 0.028, 0.168)
    strip(
      trim,
      [
        [s * 0.75, 0.76, -0.63],
        [s * 0.963, 0.86, -0.57],
      ],
      0.023,
    )
    box(paint, 1.018 * s, 0.889, -0.562, 0.238, 0.112, 0.185, 0.055)
    box(alloy, 1.018 * s, 0.89, -0.466, 0.19, 0.074, 0.008)
    // Recessed lamp housings and twin running lights follow the hood.
    skin(black, 32, 6, (a, b) => {
      const [x, y, z] = top(0.068 + a * 0.165, 0.61 + 0.29 * b + 0.055 * a)
      return [x, y + 0.005, z]
    })
    for (const u of [0.681, 0.831])
      strip(
        led,
        Array.from({ length: 10 }, (_, i) => {
          const [x, y, z] = top(0.079 + i * 0.015, u + i * 0.008)
          return [x, y + 0.015, z]
        }),
        0.009,
      )
    strip(
      trim,
      Array.from({ length: 16 }, (_, i) => {
        const p = top(0.12 + i * 0.01, 0.42 + i * 0.011)
        p[1] += 0.002
        return p
      }),
      0.006,
    )
    box(black, s * 0.692, 0.302, -2.247, 0.375, 0.177, 0.117, 0.045)
    box(paint, s * 0.482, 0.273, -2.302, 0.072, 0.27, 0.087).rotation.z =
      -s * 0.34
    box(red, s * 0.63, 0.696, 2.25, 0.551, 0.034, 0.024)
    box(red, s * 0.74, 0.642, 2.25, 0.325, 0.018, 0.024)
    for (const dx of [-0.079, 0.079]) {
      add(
        root,
        new T.CylinderGeometry(0.076, 0.076, 0.17, 28),
        alloy,
        s * 0.671 + dx,
        0.259,
        2.24,
      ).rotation.x = Math.PI / 2
      add(
        root,
        new T.CircleGeometry(0.064, 28),
        black,
        s * 0.671 + dx,
        0.259,
        2.327,
      )
    }
    box(trim, s * 0.403, 0.86, 0.435, 0.16, 0.19, 0.05)
    box(seat, s * 0.403, 0.646, 0.378, 0.433, 0.65, 0.21, 0.09).rotation.x =
      0.18
    box(black, s * 0.403, 0.986, 0.45, 0.285, 0.24, 0.16, 0.06)
    for (const dx of [-0.18, 0.18])
      box(black, s * 0.403 + dx, 0.635, 0.265, 0.098, 0.507, 0.211, 0.044)
  }
  box(black, 0, 0.328, 0, 1.56, 0.315, 4.29, 0.11)
  box(black, 0, 0.275, -2.273, 1.71, 0.267, 0.104, 0.05)
  box(trim, 0, 0.13, -2.204, 1.92, 0.067, 0.34, 0.03)
  for (let i = -5; i <= 5; i++)
    box(trim, i * 0.073, 0.285, -2.33, 0.016, 0.19, 0.025)
  box(paint, 0, 0.509, 2.166, 1.887, 0.546, 0.154, 0.07)
  box(black, 0, 0.65, 2.226, 1.85, 0.181, 0.044, 0.02)
  // Rear diffuser, recessed grille, plate and machined edging.
  box(trim,0,.465,2.249,.62,.215,.026,.025)
  box(black,0,.469,2.267,.518,.164,.016)
  for(const s of [-1,1]){
    for(let i=0;i<6;i++)box(trim,s*.662,.584+i*.019,2.251,.485,.006,.008)
    box(trim,s*.689,.395,2.249,.42,.022,.019)
    box(red,s*.815,.397,2.261,.135,.012,.01)
    box(black,s*.607,.775,2.232,.68,.021,.073)
    box(alloy,s*.059,.652,2.254,.14,.015,.01).rotation.z=s*.36
    strip(black,[[s*.927,.714,-.709],[s*.94,.464,-.681],[s*.94,.237,-.54],[s*.91,.23,.29]],.005)
  }
  box(trim,0,.787,2.222,1.876,.027,.106)
  box(black, 0, 0.243, 2.154, 1.91, 0.233, 0.223, 0.055)
  for (let i = -2; i <= 2; i++)
    box(trim, i * 0.193, 0.182, 2.226, 0.027, 0.159, 0.175)
  box(black, 0, 0.73, -0.637, 1.498, 0.16, 0.41, 0.06)
  add(
    root,
    new T.TorusGeometry(0.155, 0.019, 8, 40),
    black,
    -0.404,
    0.803,
    -0.363,
  ).rotation.x = -0.31
  box(trim, -0.404, 0.802, -0.363, 0.29, 0.047, 0.061)
  // Continuous greenhouse with separate pillars and a painted roof.
  const roof = new T.SplineCurve(
    [
      [-1.023, 0.693],
      [-0.806, 0.84],
      [-0.188, 1.205],
      [0.168, 1.263],
      [0.625, 1.231],
      [1.47, 0.757],
    ].map((p) => new T.Vector2(...p)),
  )
  function canopy(t, u) {
    const { x: z, y: h } = roof.getPoint(t),
      a = Math.abs(u)
    const base = 0.701 + 0.039 * (z + 1)
    return [
      u * (0.87 - 0.19 * (h - base)),
      h - 0.056 * a * a - (h - base) * 0.97 * a ** 15,
      z,
    ]
  }
  skin(glass, 80, 64, (t, u) => {
    const p = canopy(t, u * 2 - 1)
    p[1] -= 0.012
    return p
  })
  skin(paint, 32, 32, (t, u) => canopy(0.422 + t * 0.365, (u * 2 - 1) * 0.84))
  for (const s of [-1, 1]) {
    for (const u of [0.842, 0.983])
      strip(
        u > 0.9 ? black : paint,
        Array.from({ length: 41 }, (_, j) => canopy(j / 40, s * u)),
        u > 0.9 ? 0.019 : 0.034,
      )
    skin(paint, 24, 10, (t, u) =>
      canopy(0.704 + 0.296 * t, s * (0.83 + 0.17 * u)),
    )
    strip(
      black,
      Array.from({ length: 11 }, (_, j) =>
        canopy(0.65 + j * 0.005, s * (0.837 + j * 0.016)),
      ),
      0.019,
    )
  }
  for (let i = 0; i < 6; i++)
    box(trim, 0, 0.827, 1.49 + i * 0.098, 1.162, 0.023, 0.059)
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? 1 : -1,
      hub = new T.Group(),
      wheel = new T.Group()
    root.add(hub)
    hub.add(wheel)
    hub.position.set(s * 0.882, 0.35, i < 2 ? -1.365 : 1.365)
    wheels.push({ hub, wheel })
    function disk(parent, m, r, w, x) {
      add(parent, new T.CylinderGeometry(r, r, w, 64), m, x * s).rotation.z =
        Math.PI / 2
    }
    disk(wheel, rubber, 0.345, 0.266, 0)
    disk(hub, alloy, 0.204, 0.023, 0.137)
    box(gold, s * 0.151, 0, 0.155, 0.042, 0.193, 0.065, 0.016, hub)
    for (const [r, x, m, b] of [
      [0.31, 0.103, rubber, 0.04],
      [0.254, 0.146, alloy, 0.01],
      [0.239, 0.145, trim, 0.009],
      [0.067, 0.16, trim, 0.008],
    ]) {
      add(wheel, new T.TorusGeometry(r, b, 10, 64), m, x * s).rotation.y =
        Math.PI / 2
    }
    for (let j = -2; j <= 2; j++)
      add(
        wheel,
        new T.TorusGeometry(0.345, 0.004, 5, 64),
        black,
        j * 0.041,
      ).rotation.y = Math.PI / 2
    disk(wheel, trim, 0.06, 0.06, 0.163)
    disk(wheel, gold, 0.025, 0.009, 0.198)
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5
      box(
        trim,
        s * 0.163,
        0.15 * Math.cos(a),
        0.15 * Math.sin(a),
        0.027,
        0.203,
        0.027,
        0.006,
        wheel,
      ).rotation.x = a + (j % 2 ? 0.18 : -0.18)
      for (let k = 0; k < 3; k++) {
        const b = a + k * 0.21
        disk(hub, black, 0.006, 0.006, 0.151)
        hub.children
          .at(-1)
          .position.set(s * 0.151, 0.17 * Math.cos(b), 0.17 * Math.sin(b))
      }
    }
  }
  // Batch static parts within each articulated group.
  for (const parent of [root, ...wheels.flatMap((w) => [w.hub, w.wheel])]) {
    const groups = new Map()
    for (const obj of [...parent.children])
      if (obj.isMesh) {
        obj.updateMatrix()
        const g = obj.geometry.index
          ? obj.geometry.toNonIndexed()
          : obj.geometry
        g.deleteAttribute('uv')
        g.applyMatrix4(obj.matrix)
        if (!groups.has(obj.material)) groups.set(obj.material, [])
        groups.get(obj.material).push(g)
        parent.remove(obj)
      }
    for (const [m, gs] of groups)
      add(parent, mergeGeometries(gs), m).castShadow = m !== glass
  }
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas')
    canvas.width=256;canvas.height=76
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#dadad2';ctx.fillRect(0,0,256,76)
    ctx.fillStyle='#16253a';ctx.font='bold 48px sans-serif';ctx.textAlign='center'
    ctx.fillText('CD  730',128,56)
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
    add(root,new T.PlaneGeometry(.456,.138),new T.MeshStandardMaterial({map}),0,.465,2.278)
  }
  return {
    root,
    paint,
    update(car, brake) {
      root.position.set(car.x, car.y, car.z)
      root.rotation.set(car.pitch, -car.heading, car.roll, 'YXZ')
      wheels.forEach(({ hub, wheel }, i) => {
        hub.position.y = 0.35 + car.wheelTravel[i]
        hub.rotation.y = i < 2 ? -car.steer : 0
        wheel.rotation.x = -car.spin
      })
      red.color.set(brake ? 0xff4433 : 0xb50904)
    },
  }
}
