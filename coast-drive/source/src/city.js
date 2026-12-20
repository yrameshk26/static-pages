import * as T from 'three'
import { facade, random, sky, texture } from './textures.js'
import { buildingSurface } from './building-materials.js'
import { wetStreet, shower } from './rain.js'
import { halos, signage, metro } from './neon.js'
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
    const tile = mat.userData.tileMetres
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
      if (tile) {
        // Adjacent facade sections share a continuous real-world brick course.
        if (Math.abs(normal.y) > .5) out.uv.push((x + pos.x) / tile, (z + pos.z) / tile)
        else out.uv.push((Math.abs(normal.x) > .5 ? z + pos.z : x + pos.x) / tile, (y + pos.y) / tile)
      } else out.uv.push(uv.getX(i) * u, uv.getY(i) * v)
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

function sign(label) {
  const map = texture(512, 96, (c, w, h) => {
    c.fillStyle = '#08535e'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = c.fillStyle = '#fff9e9'
    c.lineWidth = 3
    c.strokeRect(6, 6, w - 12, h - 12)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 51px sans-serif'
    c.fillText(label, w / 2, h / 2 + 2, w - 42)
  })
  return new T.MeshBasicMaterial({ map, vertexColors: true })
}

export function buildCity(scene, renderer) {
  const dome = sky(scene, renderer)
  dome.renderOrder = 500
  const rand = random(117)
  scene.fog = new T.FogExp2(0x584671, .0052)
  renderer.shadowMap.enabled = false
  const sun = new T.DirectionalLight(0xffc4ba, .84)
  sun.position.set(-75, 98, -68)
  scene.add(sun, new T.HemisphereLight(0xb5c8ff, 0xba7f9e, 1.55))
  // Broad reflections change on the paint as the player passes storefronts.
  const rim = new T.PointLight(0x24bfff, 48, 12)
  const fill = new T.PointLight(0xff356e, 36, 11)
  scene.add(rim, fill)
  const wet = wetStreet(scene, renderer)
  const rain = shower(scene)
  const glow = halos(scene)
  const backdrop = new T.Group()
  backdrop.renderOrder = 400
  backdrop.add(wet.ground, dome)
  scene.add(backdrop)
  const solid = new T.MeshLambertMaterial({ vertexColors: true })
  const facestone = buildingSurface('masonry', 0xe1d7d2, { roughness: .85 })
  const neon = new T.MeshBasicMaterial({ vertexColors: true })
  const leaf = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  // The emissive layer preserves lit rooms while the glass catches the skyline.
  const glass = Array.from({ length: 7 }, (_, i) => {
    const map=facade(i)
    return new T.MeshStandardMaterial({
      map, emissiveMap:map, emissive:0xfff8ed, emissiveIntensity:i===0?.86:i<3?.60:.45,
      vertexColors:true, roughness:i<3?.24:.4, metalness:i<3?.48:.22,envMapIntensity:.52
    })
  })
  const lights = Array.from({ length: 2 }, () => Array.from({ length: 3 }, () => new T.MeshBasicMaterial({ vertexColors: true })))
  const signs = signage()
  const roadSigns = [sign('↑  Downtown'), sign('↑  Marina')]
  const trains = metro(scene, batch, solid, neon)
  const blockers = [], districts = []
  const palmLeaf = frond()
  const trimmed = ['#233c38', '#1b4432', '#354c40', '#1b3430']
  const white = 0xffffff
  const steel = '#444b67'
  const concrete = '#54556b'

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
      const tint = px > 0 ? '#ff5799' : '#22e8f2'
      if (Math.abs(px+pz)%3===0)shape(cone, neon, tint, px, .52, pz, .54, .049, .54)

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
        for (let k = 0; k < 3; k++) part(lane, 5.83 - k * .41, -10.8, .32, .32, .05, white, lights[side % 2][k])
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
      box(solid, '#242536', x + 12 + i * 4.2, .134, cz, .035, .004, 84)
      box(solid, '#242536', cx, .134, z + 12 + i * 4.2, 84, .004, .035)
    }
    for (const s of [-1, 1]) {
      box(solid, '#829095', cx + s * 42.3, .105, cz, .054, .056, 80)
      box(solid, '#829095', cx, .105, cz + s * 42.3, 80, .056, .054)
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
        const trim = pick(rand, [concrete, '#303248', '#33334d', '#454d6a'])
        const brand = start && dz < 0 ? signs[ix === -1 ? 0 : 1] : pick(rand, signs)
        block(px, pz, 35.6, 35.6)
        const masonry = ['#b9ae9b', '#9e8f8e', '#9a8c8d', '#bfae9e'][Math.abs(ix*7+iz*3+dx+dz)%4]
        // The showroom glazing is recessed behind full-height stone piers.
        // Keep the enclosure inside the collider; the shop canopy sits above the car.
        box(glass[0], '#e3d6d4', px, 2.04, pz, 34.93, 4.08, 34.93, 0, true)
        box(facestone, masonry, px, 4.02, pz, 35.92, .66, 35.92)
        box(solid, trim, px, 4.24, pz, 36.50, .22, 36.50)
        if(style===3||style===5)box(neon, brand.tint, px, 4.18, pz, 36.58, .085, 36.58)
        // Leave the ground floor on the collision footprint. Vary the tower
        // setbacks above the podium, including stepped penthouses.
        const variant=Math.abs(ix*13+iz*7+dx+dz*3)%5
        const w=35.6-[0,3,6,1,4][variant], d=35.6-[5,0,1,6,3][variant]
        const lower=floors>=7 ? Math.ceil(floors*.71)*3.5 : h
        box(glass[style],white,px,4.2+lower/2,pz,w,lower,d,0,true)
        if(lower<h){
          box(solid,trim,px,4.2+lower,pz,w+.5,.42,d+.5)
          box(glass[style],white,px,4.2+(h+lower)/2,pz,w-4,h-lower,d-4,0,true)
        }
        const topW=lower<h?w-4:w,topD=lower<h?d-4:d
        box(solid, trim, px, 4.3+h,pz,topW+.5,.6,topD+.5)
        box(solid, '#383b4c', px,5.7+h,pz,12,3,8)
        if (variant % 2 === 0) {
          for (const offset of [-3.6, 0, 3.6]) {
            box(solid, concrete, px+offset, 7.41+h, pz+2.15, 1.70, .78, 1.78)
            box(solid, steel, px+offset, 7.83+h, pz+2.15, 1.71, .07, 1.79)
          }
        }
        if(style<2)box(neon,brand.tint,px,4.66+h,pz,topW+.54,.08,topD+.54)
        if(h>34||variant===1){
          box(solid, steel, px, h + 11, pz, .19, 14, .19)
          box(neon, '#ff245b', px, h + 18, pz, .27, .4, .27)
          glow.add(px, h + 18.5, pz, '#ff2050', 3, .45)
        }
        if(style>=3){
          for(let f=1;f<floors;f++){
            const level=4.2+3.5*f, inset=f*3.5>=lower?4:0
            box(solid,trim,px,level,pz,w+.56-inset,.21,d+.56-inset)
            if(f<=4&&variant%2===0){
              for(const offset of [-7,7]){
                const edge=px+dx*((w-inset)/2+.72)
                box(solid,concrete,edge,level,pz+offset,1.56,.16,6.6)
                box(solid,steel,edge+dx*.71,level+1,pz+offset,.07,.08,6.6)
                for(const a of [-3.2,0,3.2])box(solid,steel,edge+dx*.71,level+.5,pz+offset+a,.06,1,.06)
              }
            }
          }
        }else{
          for(let i=-2;i<=2;i++){
            box(solid,trim,px+i*(w-.35)/4,4.2+lower/2,pz,.21,lower,d+.22)
            box(solid,trim,px,4.2+lower/2,pz+i*(d-.35)/4,w+.22,lower,.21)
          }
        }
        // Mirrors this local facade on the two street-facing sides, so the
        // pane sits behind its trim on either side instead of clipping it.
        function storefront(mat, tint, offset, height, depth, width, tall, thick) {
          box(mat,tint,px+dx*depth,height,pz+offset,thick,tall,width)
          box(mat,tint,px+offset,height,pz+dz*depth,width,tall,thick)
        }
        storefront(facestone, masonry, 0,.19,17.55,34.98,.38,.32)
        storefront(solid, trim, 0,3.69,17.54,35.1,.44,.35)
        for (const offset of [-17.3,-12.9,-8.6,-4.3,0,4.3,8.6,12.9,17.3]) {
          storefront(facestone, masonry, offset,2.07,17.56,.56,3.94,.35)
        }
        for (const offset of [-15.1,-10.75,-6.45,-2.15,2.15,6.45,10.75,15.1]) {
          storefront(solid, trim, offset,.60,17.54,4.01,.60,.35)
          storefront(solid, steel, offset,2.06,17.54,.075,2.40,.22)
          storefront(solid, steel, offset,2.77,17.54,3.69,.075,.23)
          if ((Math.round(offset * 2) + variant) % 3 !== 0) {
            storefront(neon, '#ffddb7', offset,3.16,17.48,2.32,.075,.045)
          }
        }
        // A broad corner bay and hood give the masonry buildings a distinct
        // street-level silhouette while keeping the road and collider fixed.
        if (style >= 4) {
          const hBay = 3.16
          const off = (variant % 2 ? -1 : 1) * 14.83
          storefront(facestone, masonry, off,hBay,17.64,4.99,.48,.47)
          storefront(solid, steel, off,2.82,17.92,4.86,.12,.72)
          storefront(solid, trim, off,1.71,17.63,.18,2.08,.35)
        }
        // Door sets, a metal canopy and low interior light on the pavement.
        for (const off of [-13, 0, 13]) {
          box(solid, steel, px + dx * 17.64, 1.46, pz + off, .31, 2.9, 2.64)
          box(solid, steel, px + off, 1.46, pz + dz * 17.64, 2.64, 2.9, .31)
          for (const j of [-.58, .58]) {
            box(glass[4], '#f5c1bb', px + dx * 17.81, 1.43, pz + off + j, .06, 2.35, 1)
            box(glass[4], '#f5c1bb', px + off + j, 1.43, pz + dz * 17.81, 1, 2.35, .06)
          }
          box(solid,trim,px+dx*18.43,2.81,pz+off,1.96,.19,3.46)
          box(solid,trim,px+off,2.81,pz+dz*18.43,3.46,.19,1.96)
          box(neon, '#ffd6a3', px + dx * 19.21, 2.7, pz + off, .12, .045, 2.6)
          box(neon, brand.tint, px + off, 2.66, pz + dz * 17.92, 2.6, .08, .61)
        }
        for (const off of [-9, 9]) {
          const ad = off < 0 ? brand : pick(rand, signs)
          box(ad.marquee, white, px + dx * 18.23, 3.33, pz + off, .25, 1.28, 10)
          box(ad.marquee, white, px + off, 3.33, pz + dz * 18.23, 10, 1.28, .25)
          glow.add(px + dx * 19, 3.46, pz + off, ad.tint, 10, .28)
          glow.add(px + off, 3.46, pz + dz * 19, ad.tint, 10, .28)
        }
        const height = Math.min(7.9, h - .6)
        const blade = start ? brand : pick(rand, signs)
        if(start||variant===2){
          box(solid,steel,px+dx*18.45,5.2,pz+dz*14,6.7,.24,.23)
          box(solid,steel,px+dx*18.45,3.95+height,pz+dz*14,6.7,.24,.23)
          box(blade.blade, white, px + dx * 19.5, 4.5 + height / 2, pz + dz * 14, 2.42, height, .33)
        glow.add(px + dx * 19.5, 7, pz + dz * 14 + .38, blade.tint, 10, .55)
        }
        const billboard = pick(rand, signs)
        const adHeight = start ? 4.6 : height
        if(variant===1||start)box(billboard.poster, white, px + dx * (w/2+.31), 5 + adHeight / 2, pz + (start ? -5 : 0), .4, adHeight, adHeight * 1.4)
        if (h > 10 && variant===3) box(brand.poster, white, px + dx * 8, 10.1, pz + dz * (d/2+.34), 12.4, 9.1, .42)
      }
    }
    for (const side of [-1, 1]) {
      for (const i of [-32, -16, 0, 16, 32]) {
        const edge = side * 40.5
        if (i === 0 || Math.abs(i) === 32) {
          palm(cx + edge, cz + i, 5.8 + rand() * 3)
          palm(cx + i, cz + edge, 5.8 + rand() * 3)
        } else {
          for (const [px, pz, ax, az] of [[cx + edge, cz + i, side, 0], [cx + i, cz + edge, 0, side]]) {
            block(px, pz, .3, .3)
            box(solid, steel, px, 3.5, pz, .13, 7, .13)
            box(solid, steel, px + ax * 1.25, 7, pz + az * 1.25, ax ? 2.7 : .11, .11, az ? 2.7 : .11)
            box(solid, '#414952', px + ax * 2.6, 6.93, pz + az * 2.6, ax ? 1.1 : .4, .2, az ? 1.1 : .4)
            box(neon, '#ffebcd', px + ax * 2.6, 6.81, pz + az * 2.6, ax ? 1 : .37, .12, az ? 1 : .37)
            glow.add(px + ax * 2.6, 6.66, pz + az * 2.6, '#ffdfbc', 7, .8)
            box(neon, '#52cceb', px - ax * .08, 3.9, pz - az * .08, .1, 4.1, .1)
          }
        }
        box(solid, steel, cx + side * 38.6, .38, cz + i, 1.5, .56, 6)
        block(cx + side * 38.6, cz + i, 1.5, 6)
        for (const offset of [-2, 0, 2]) shape(bush, solid, pick(rand, trimmed), cx + side * 38.6, .92, cz + i + offset, 1.8, 1.5, 2.8)
      }
    }
    finish()
  }

  // Waterfront promenade, rail, and skyline on the opposite shore.
  const horizon = batch(backdrop)
  const towers = new T.MeshBasicMaterial({ map: facade(1), color: 0xa58ac9, fog: false })
  const haze = new T.MeshBasicMaterial({ color: 0x594772, fog: false })
  // Keep the water outside the street grid so that it doesn't occlude the
  // reflection camera below the pavement.
  for (const s of [-1, 1]) {
    for (const y of [.24, .77]) {
      horizon.box(solid, concrete, 322 * s, y, 0, .58, .48, 645)
      horizon.box(solid, concrete, 0, y, 322 * s, 645, .48, .58)
    }
    horizon.box(solid, '#1c324f', 461 * s, 0, 0, 278, .05, 1200)
    horizon.box(solid, '#1c324f', 0, 0, 461 * s, 644, .05, 278)
    for (let j = -420; j <= 420; j += 20) {
      const h = 34 + 32 * Math.abs(Math.cos(j * 1.7))
      horizon.box(haze, white, j, h / 2, 515 * s, 21, h, 18)
      horizon.box(haze, white, 515 * s, h / 2, j, 18, h, 21)
    }
    for (let i = -430; i <= 430; i += 32) {
      const h = 18 + rand() * 82
      const coast = s * (440 + rand() * 45)
      const w = 16 + rand() * 16
      horizon.box(towers, white, i, h / 2, coast, w, h, w, 0, true)
      horizon.box(towers, white, i, h, coast, w * .55, 9, w * .55, 0, true)
      horizon.box(haze, white, i, h + 6, coast, .62, 12, .62)
      horizon.box(neon, '#ff5182', i, h + 12, coast, .96, 1.4, .96)
      horizon.box(towers, white, coast, h / 2, i, w, h, w, 0, true)
    }
  }
  horizon.finish()
  glow.finish()
  return { blockers, update(camera, time, car) {
    dome.position.copy(camera.position)
    dome.material.uniforms.time.value = time
    const along = Math.abs(Math.cos(car.heading)) > .7 ? car.z : car.x
    const phase = (along + 52) * Math.PI / 18
    rim.position.set(car.x + 4, 3.8, car.z + Math.sin(phase) * 4.5)
    fill.position.set(car.x - 4, 3, car.z + Math.cos(phase) * 4.5)
    rim.intensity = 28 + 14 * Math.cos(phase)
    fill.intensity = 22 + 12 * Math.sin(phase)
    trains(time)
    rain(time, car)
    const { x, z } = camera.position
    for (const district of districts) {
      const r2 = (x - district.x) ** 2 + (z - district.z) ** 2
      district.group.visible = r2 < 340 ** 2
      district.group.renderOrder = Math.round(Math.sqrt(r2))
      for (const mesh of district.group.children) {
        if (mesh.userData.detail) mesh.visible = r2 < 167 ** 2
      }
    }
    lights.forEach((group, i) => {
      const state = signal(time, i === 0)
      group.forEach((m, k) => m.color.set(['red', 'yellow', 'green'][k] === state ? ['#ff3217', '#ffb411', '#17ff93'][k] : '#101718'))
    })
    wet.update(camera, time, car)
  } }
}
