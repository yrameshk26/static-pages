import * as T from 'three'
import { facade, random, sky, streetMap, texture } from './textures.js'
import { signal } from './traffic.js'

export const streets = ['Bayfront', 'Coral Way', 'Palm Avenue', 'Ocean Drive', 'Grand Avenue', 'Bayside', 'Sunset Drive']
export const avenues = ['Marina Way', 'North Beach', 'Pacific Street', 'Central Blvd', 'Villa Street', 'South Beach', 'Port Street']
const pick = (rand, items) => items[Math.floor(rand() * items.length)]
const cube = new T.BoxGeometry()
const cone = new T.CylinderGeometry(.5, .72, 1, 7)
const bush = new T.DodecahedronGeometry(.5)
const up = new T.Vector3(0, 1, 0)

// Bake static shapes by material per district. Each batch has its own bounds so
// streets outside the camera frustum don't consume vertex or shadow work.
function batch(scene) {
  const batches = new Map()
  const pos = new T.Vector3(), normal = new T.Vector3(), color = new T.Color()
  function shape(geo, mat, tint, x, y, z, w, h, d, yaw = 0, repeat = false) {
    const key = repeat || w >= 30 && d >= 30 ? -mat.id : mat.id
    if (!batches.has(key)) batches.set(key, { mat, p: [], n: [], c: [], uv: [], indices: [] })
    const out = batches.get(key)
    const start = out.p.length / 3
    const { position, normal: normals, uv } = geo.attributes
    color.set(tint)
    for (let i = 0; i < position.count; i++) {
      pos.fromBufferAttribute(position, i)
      normal.fromBufferAttribute(normals, i)
      pos.set(pos.x * w, pos.y * h, pos.z * d)
      const u = repeat ? Math.max(3, Math.round((normal.x ? d : w) / 3)) / 8 : 1
      const v = repeat ? Math.max(1, Math.round(h / 3.5)) / 16 : 1
      if (yaw) {
        pos.applyAxisAngle(up, yaw)
        normal.applyAxisAngle(up, yaw)
      }
      out.p.push(x + pos.x, y + pos.y, z + pos.z)
      out.n.push(normal.x, normal.y, normal.z)
      const shade = repeat && pos.y < 0 ? .68 : 1
      out.c.push(color.r * shade, color.g * shade, color.b * shade)
      out.uv.push(uv.getX(i) * u, uv.getY(i) * v)
    }
    for (let i = 0; i < (geo.index?.count ?? position.count); i++) out.indices.push(start + (geo.index ? geo.index.getX(i) : i))
  }
  return {
    shape,
    box: (...args) => shape(cube, ...args),
    finish() {
      for (const [key, b] of batches) {
        const { mat } = b
        const geometry = new T.BufferGeometry()
        for (const [attr, values, size] of [['position', b.p, 3], ['normal', b.n, 3], ['color', b.c, 3], ['uv', b.uv, 2]]) {
          geometry.setAttribute(attr, new T.Float32BufferAttribute(values, size))
        }
        geometry.setIndex(b.indices)
        const mesh = new T.Mesh(geometry, mat)
        mesh.userData.detail = key > 0
        mesh.castShadow = !mat.isMeshBasicMaterial
        mesh.receiveShadow = true
        scene.add(mesh)
      }
    },
  }
}

function frond() {
  const p = []
  // A curved midrib, with split, tapering leaflets on either side.
  const point = (t, side) => [t, 1.45 * t - 1.78 * t * t - Math.abs(side) * .07, side * (.04 + Math.sin(t * Math.PI) * .105)]
  for (let i = 0; i < 6; i++) {
    const a = i / 6.6, b = a + .18
    for (const side of [-1, 1]) {
      p.push(...point(a, 0), ...point(b, 0), ...point(b + .035, side),
        ...point(a, 0), ...point(b + .035, side), ...point(a + .065, side))
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2))
  geo.computeVertexNormals()
  return geo
}

function sign(label, bg, vertical = false) {
  const map = texture(vertical ? 128 : 512, vertical ? 512 : 96, (c, w, h) => {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.strokeStyle = c.fillStyle = '#fff9e9'
    c.lineWidth = 3
    c.strokeRect(6, 6, w - 12, h - 12)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `bold ${vertical ? 88 : 51}px sans-serif`
    if (vertical) [...label].forEach((s, i) => c.fillText(s, 64, 59 + 100 * i))
    else c.fillText(label, w / 2, h / 2 + 2, w - 42)
  })
  return new T.MeshBasicMaterial({ map, vertexColors: true })
}

export function buildCity(scene, renderer) {
  const dome = sky(scene, renderer)
  dome.renderOrder = 500
  const rand = random(117)
  scene.fog = new T.FogExp2(0xf1efea, .0041)
  const sun = new T.DirectionalLight(0xffe3bd, 2.26)
  sun.castShadow = true
  // Only buildings and vegetation cast into this atlas. Cache it while the
  // player is nearby; moving vehicles have separate contact shadows.
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -62, right: 62, bottom: -62, top: 62, near: 5, far: 330 })
  sun.shadow.normalBias = .035
  sun.shadow.bias = -.00016
  scene.add(sun, sun.target, new T.HemisphereLight(0xe3f3ff, 0xf3d9db, 1.82))

  const road = streetMap()
  road.repeat.set(7, 7)
  const ground = new T.Mesh(new T.PlaneGeometry(728, 728), new T.MeshLambertMaterial({ map: road }))
  ground.rotation.x = -Math.PI / 2
  ground.renderOrder = 400
  ground.receiveShadow = true
  const backdrop = new T.Group()
  backdrop.renderOrder = 400
  backdrop.add(ground, dome)
  scene.add(backdrop)
  const solid = new T.MeshLambertMaterial({ vertexColors: true })
  const leaf = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const glass = Array.from({ length: 7 }, (_, i) => new T.MeshLambertMaterial({ map: facade(i), vertexColors: true }))
  const lights = Array.from({ length: 2 }, () => Array.from({ length: 3 }, () => new T.MeshBasicMaterial({ vertexColors: true })))
  const signs = [sign('HOTEL', '#ea513c', true), sign('PLAZA', '#206174', true), sign('OCEAN', '#0a9ca3', true)]
  const shops = [sign('C A F É', '#197269'), sign('R I V I E R A', '#242e44'), sign('M A R K E T', '#c14f29'), sign('SURF  CLUB', '#268598')]
  const roadSigns = [sign('↑  Downtown', '#127361'), sign('↑  Marina', '#127361')]
  const blockers = [], districts = []
  const palmLeaf = frond()
  const trimmed = ['#376040', '#507a36', '#659331', '#488044']
  const white = 0xffffff
  const steel = '#34404a'
  const concrete = '#e5d9c8'

  for (let ix = -3; ix <= 3; ix++) for (let iz = -3; iz <= 3; iz++) {
    const x = ix * 104, z = iz * 104
    const group = new T.Group()
    scene.add(group)
    districts.push({ group, x: x + 46, z: z + 46 })
    const { box, shape, finish } = batch(group)
    function block(cx, cz, w, d) {
      blockers.push({ x: cx, z: cz, w: w / 2, d: d / 2 })
    }
    function palm(px, pz, height) {
      shape(cone, solid, '#795443', px, height / 2, pz, .37, height, .37)
      shape(cone, solid, '#9d8753', px, height - .6, pz, .55, 1.3, .55)
      for (let i = 0; i < 11; i++) {
        const length = 2.5 + rand() * 1.65
        shape(palmLeaf, leaf, pick(rand, trimmed), px, height, pz, length, i % 2 ? length : length * .48, length, i * 2.4)
      }
      block(px, pz, .45, .45)
    }
    // Cantilevered lights, one pair per approach.
    for (let side = 0; side < 4; side++) {
      const angle = side * Math.PI / 2
      const co = Math.cos(angle), si = Math.sin(angle)
      const X = (a, b) => x + a * co + b * si
      const Z = (a, b) => z - a * si + b * co
      function part(a, y, b, w, h, d, tint, mat = solid) {
        box(mat, tint, X(a, b), y, Z(a, b), w, h, d, angle)
      }
      part(10.9, 3, -11, .19, 6, .19, steel)
      block(X(10.9, -11), Z(10.9, -11), .3, .3)
      part(6.4, 5.86, -11, 9, .15, .15, steel)
      for (const lane of [2.35, 6.85]) {
        part(lane, 5.42, -11, .54, 1.31, .36, '#242d34')
        for (let k = 0; k < 3; k++) part(lane, 5.83 - k * .41, -10.8, .29, .29, .05, white, lights[side % 2][k])
      }
      if ((ix + iz) % 2 === 0) part(4.6, 5.52, -11, 3.35, .76, .11, white, roadSigns[side % 2])
    }
    if (ix === 3 || iz === 3) {
      finish()
      continue
    }
    const cx = x + 52, cz = z + 52
    box(solid, concrete, cx, .04, cz, 84.6, .18, 84.6)
    for (let i = 0; i < 20; i++) {
      box(solid, '#aa9d8f', x + 12 + i * 4.2, .134, cz, .035, .004, 84)
      box(solid, '#aa9d8f', cx, .134, z + 12 + i * 4.2, 84, .004, .035)
    }
    const park = (ix * 5 + iz + 4) % 9 === 0
    if (park) {
      box(solid, '#779e43', cx, .12, cz, 76, .12, 76)
      for (let i = 0; i < 32; i++) {
        const px = cx + rand() * 66 - 33, pz = cz + rand() * 66 - 33
        shape(cone, solid, '#67524a', px, 2.3, pz, .54, 4.6, .54)
        shape(bush, solid, pick(rand, trimmed), px, 5, pz, 6, 6, 6)
        block(px, pz, .6, .6)
      }
    } else {
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
        const px = cx + dx * 18, pz = cz + dz * 18
        const start = iz === 0 && (ix === -1 || ix === 0)
        const waterfront = iz === -1 && ix === -1 && dx === 1
        const floors = start ? (ix === -1 ? 3 : 5) : waterfront ? (dz === 1 ? 2 : 6) : 2 + Math.floor(rand() ** 1.6 * 19)
        const h = floors * 3.5
        const style = start ? ix === -1 ? 5 : 3 : waterfront ? 4 : Math.floor(rand() * (h > 40 ? 3 : 7))
        const trim = pick(rand, [concrete, '#fcf7eb', '#e1e7e9', '#b5c0c2'])
        block(px, pz, 35.6, 35.6)
        box(glass[0], '#92a5ab', px, 2.1, pz, 35, 4.2, 35, 0, true)
        box(solid, trim, px, 4.1, pz, 36.5, .46, 36.5)
        box(glass[style], white, px, 4.2 + h / 2, pz, 35.6, h, 35.6, 0, true)
        box(solid, trim, px, 4.3 + h, pz, 36, .6, 36)
        box(solid, '#a8a4a2', px, 5.7 + h, pz, 12, 3, 8)
        if (style >= 3) {
          for (let f = 1; f < floors; f++) box(solid, trim, px, 4.2 + 3.5 * f, pz, 36.4, .27, 36.4)
        } else {
          for (let i = -17; i <= 17; i += 8.5) {
            box(solid, trim, px + i, 4.2 + h / 2, pz, .34, h, 36.1)
            box(solid, trim, px, 4.2 + h / 2, pz + i, 36.1, h, .34)
          }
        }
        for (let i = -16; i <= 16; i += 4) {
          box(solid, trim, px + i, 2, pz + dz * 17.6, .42, 4, .62)
          box(solid, trim, px + dx * 17.6, 2, pz + i, .62, 4, .42)
        }
        box(pick(rand, shops), white, px + dx * 18.23, 3.58, pz, .25, 1.02, 9)
        box(pick(rand, shops), white, px, 3.58, pz + dz * 18.23, 9, 1.02, .25)
        if (start || rand() < .38) box(start ? signs[ix + 1] : pick(rand, signs), white, px + dx * 18.6, 8, pz + dz * 15, 1.84, 6.4, .53)
      }
    }
    for (const side of [-1, 1]) {
      for (const i of [-32, -16, 0, 16, 32]) {
        const edge = side * 40.5
        if (i === 0 || Math.abs(i) === 32) {
          palm(cx + edge, cz + i, 6.5 + rand() * 4)
          palm(cx + i, cz + edge, 6.5 + rand() * 4)
        } else {
          for (const [px, pz, ax, az] of [[cx + edge, cz + i, side, 0], [cx + i, cz + edge, 0, side]]) {
            block(px, pz, .3, .3)
            box(solid, steel, px, 3.5, pz, .13, 7, .13)
            box(solid, steel, px + ax * 1.25, 7, pz + az * 1.25, ax ? 2.7 : .11, .11, az ? 2.7 : .11)
            box(solid, '#414952', px + ax * 2.6, 6.93, pz + az * 2.6, ax ? 1.1 : .4, .2, az ? 1.1 : .4)
          }
        }
        box(solid, '#bcafa2', cx + side * 38.6, .38, cz + i, 1.5, .56, 6)
        block(cx + side * 38.6, cz + i, 1.5, 6)
        for (const offset of [-2, 0, 2]) shape(bush, solid, pick(rand, trimmed), cx + side * 38.6, .92, cz + i + offset, 1.8, 1.5, 2.8)
      }
    }
    finish()
  }

  // Waterfront promenade, rail, and skyline on the opposite shore.
  const horizon = batch(backdrop)
  horizon.box(solid, '#409ab3', 0, -1, 0, 1200, 1, 1200)
  for (const s of [-1, 1]) {
    for (const y of [.24, .77]) {
      horizon.box(solid, concrete, 322 * s, y, 0, .58, .48, 645)
      horizon.box(solid, concrete, 0, y, 322 * s, 645, .48, .58)
    }
    horizon.box(solid, '#409ab3', 344 * s, 0, 0, 44, .05, 728)
    horizon.box(solid, '#409ab3', 0, 0, 344 * s, 728, .05, 44)
    for (let i = -430; i <= 430; i += 32) {
      const h = 18 + rand() * 94
      horizon.box(glass[1], white, i, h / 2, s * (448 + rand() * 50), 30, h, 30, 0, true)
      horizon.box(glass[0], white, s * (450 + rand() * 50), h / 2, i, 30, h, 30, 0, true)
    }
  }
  horizon.finish()
  sun.position.set(-98, 119, 70)
  return { blockers, update(camera, time) {
    dome.position.copy(camera.position)
    const { x, z } = camera.position
    for (const district of districts) {
      const r2 = (x - district.x) ** 2 + (z - district.z) ** 2
      district.group.visible = r2 < 340 ** 2
      district.group.renderOrder = Math.round(Math.sqrt(r2))
      for (const mesh of district.group.children) {
        if (mesh.userData.detail) mesh.visible = r2 < 167 ** 2
      }
    }
    if (Math.hypot(x - sun.target.position.x, z - sun.target.position.z) > 16) {
      sun.target.position.set(x, 0, z)
      sun.position.set(x - 98, 119, z + 70)
      sun.shadow.needsUpdate = true
    }
    lights.forEach((group, i) => {
      const state = signal(time, i === 0)
      group.forEach((m, k) => m.color.set(['red', 'yellow', 'green'][k] === state ? ['#ff3217', '#ffb411', '#17ff93'][k] : '#101718'))
    })
  } }
}
