import * as T from 'three'
import { cladding } from '../surfaces.js'
import { buildingSurface } from '../building-materials.js'
import { random, texture } from '../textures.js'
import { route, nearest } from './route.js'

function roofTiles() {
  const rand = random(293)
  return texture(256, 256, (ctx, size) => {
    ctx.fillStyle = '#544b44'
    ctx.fillRect(0, 0, size, size)
    for (let row = 0; row < 6; row++) {
      const shift = row % 2 ? 16 : 0
      for (let col = -1; col < 8; col++) {
        const x = col * 32 + shift, y = Math.floor(row * size / 6)
        const tone = 126 + Math.floor(rand() * 32)
        ctx.fillStyle = `rgb(${tone},${tone - 7},${tone - 13})`
        ctx.fillRect(x + 1, y + 1, 30, 40)
        ctx.fillStyle = '#fff1db44'
        ctx.fillRect(x + 2, y + 1, 28, 2)
        ctx.fillStyle = '#18161450'
        ctx.fillRect(x + 1, y + 38, 30, 3)
      }
    }
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rand() < .5 ? '#fff0cb1b' : '#2420201e'
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 4, 1 + rand() * 2)
    }
  })
}

export function village(scene) {
  const groups = new Map()
  const colliders = []
  const frame = new T.Matrix4()
  const obj = new T.Object3D()
  const cube = new T.BoxGeometry()
  const gableShape = new T.Shape()
  gableShape.moveTo(-.5, 0)
  gableShape.lineTo(.5, 0)
  gableShape.lineTo(0, 1)
  gableShape.closePath()
  const gable = new T.ExtrudeGeometry(gableShape, {depth:1, bevelEnabled:false}).translate(0,0,-.5)
  const tiles = roofTiles()
  const solid = (color, roughness = .8) => new T.MeshStandardMaterial({ color, roughness })
  const stone = buildingSurface('masonry', 0xd2caba, { instanced: true, roughness: .93 })
  const mortar = solid(0x9b9587)
  const cream = [solid(0xcec3a8), solid(0xaeab9e), solid(0xb6a18a)]
  const timber = [0xe6bd98, 0xb49077, 0xf0c8a5].map(tint =>
    buildingSurface('timber', tint, { instanced: true, roughness: .77 }),
  )
  const roof = [0x957c6e, 0xa16e56, 0x666b72].map(tint => cladding(tint, tiles, 2.9))
  const gableTimber = [solid(0x684936), solid(0x4f3a31), solid(0x84664b)]
  const dark = solid(0x302821)
  const paint = [solid(0x344f48), solid(0x754437), solid(0x45505c)]
  const zinc = new T.MeshStandardMaterial({color:0x6b6e6d, roughness:.51, metalness:.38})
  const glass = [
    new T.MeshStandardMaterial({color:0x293742, roughness:.24, metalness:.36, envMapIntensity:1.15}),
    new T.MeshStandardMaterial({color:0x53606a, roughness:.31, metalness:.23, envMapIntensity:.83}),
  ]
  const curtain = solid(0xa79576)
  const stuccoJoint = solid(0x8d8677)
  const leaf = solid(0x475331)
  const flowers = solid(0x9d3c31)

  function part(mat, x, y, z, w, h, d, angle = 0, geometry = cube) {
    if (w <= 0 || h <= 0 || d <= 0) return
    const key = mat.id + ':' + geometry.id
    if (!groups.has(key)) groups.set(key, {mat, geometry, list:[]})
    obj.position.set(x, y, z)
    obj.rotation.z = angle
    obj.scale.set(w, h, d)
    obj.updateMatrix()
    groups.get(key).list.push(new T.Matrix4().multiplyMatrices(frame,obj.matrix))
  }

  for (let i = 0; i < 11; i++) {
    const side = i % 2 ? 1 : -1
    const [x, y, z] = route(i * 19 - 28, side * (16.4 + Math.sin(i * 2.5) * .8), -1.3)
    const p = nearest(x, z)
    const heading = Math.atan2(-side * p.nx, -side * p.nz)
    const sx = .86 + .18 * Math.sin(i * 4), sz = .95 + .12 * Math.cos(i * 3)
    frame.makeRotationY(heading).setPosition(x, y, z).scale(new T.Vector3(sx, 1, sz))
    const type = i % 3
    const h = [7.5, 5.9, 7.0][type], floor = [3.76, 3.40, 3.63][type]
    colliders.push({ x, z, w: 5 * sx, d: 3.5 * sz, heading, y: y - .275, top: y + h })
    const block = cream[(i + 1) % 3]
    const boards = timber[type]
    const shutters = paint[i % 3]
    const run = 5.72, pitch = [.50,.48,.60][type]
    const rise = Math.tan(pitch) * run
    const length = run / Math.cos(pitch)

    // The structural wall sits behind the outer skin. Frames and lintels
    // project beyond it while the panes sit inside the openings, not floating on paint.
    part(stone, 0, .55, 0, 10.3, 1.65, 7.20)
    part(mortar, 0, 1.41, 0, 10.33, .17, 7.23)
    // Sills actually carry through the stonework; upper stucco sits on
    // a weathered transition course rather than directly on the foundation.
    part(stuccoJoint, 0, 1.54, 0, 10.12, .10, 7.18)
    part(block, 0, (floor + 1.49) / 2, 0, 9.59, floor - 1.49, 6.59)
    part(type === 1 ? block : boards, 0, (h + floor) / 2, 0, 9.59, h - floor, 6.59)
    part(gableTimber[type], 0, h, 0, 10, rise * (5/run), 7, 0, gable)

    // Coordinates are local to each wall, with outward depth measured from its centreline.
    function front(mat,u,y,n,w,h,d) { part(mat,u,y,n,w,h,d) }
    function sideWall(sign) {
      return (mat,u,y,n,w,h,d) => part(mat,sign*n,y,u,d,h,w)
    }
    const makeGlass = (u,b) => glass[Math.abs(Math.round(u*3) + i + Math.round(b)) % 2]
    function wall(face, half, outer, mat, bottom, top, windows, size, centre, openingH, dressed) {
      const low = centre - openingH/2, high = centre + openingH/2
      const band = (a,b,y0,y1) => face(mat,(a+b)*.5,(y0+y1)*.5,outer-.11,b-a,y1-y0,.22)
      band(-half,half,bottom,low)
      band(-half,half,high,top)
      let from = -half
      for (const u of windows) {
        const a=u-size/2,b=u+size/2
        band(from,a,low,high)
        from=b
        face(dark,u,centre,outer-.115,size,openingH,.14)
        face(makeGlass(u,centre),u,centre,outer-.061,size-.15,openingH-.16,.04)
        face(curtain,u+size*.26,centre,outer-.039,size*.23,openingH-.19,.015)
        for (const edge of [-1,1]) {
          face(dark,u+edge*(size/2),centre,outer+.012,.115,openingH+.15,.17)
          face(boards,u,centre+edge*(openingH/2),outer+.011,size+.21,.10,.18)
        }
        face(boards,u,centre,outer-.012,.052,openingH-.13,.06)
        face(boards,u,centre+.19,outer-.012,size-.10,.052,.058)
        face(stone,u,low-.083,outer+.06,size+.3,.105,.39)
        if (dressed) for (const sign of [-1,1]) {
          face(shutters,u+sign*(size*.5+.25),centre,outer+.038,.33,openingH+.07,.11)
        }
      }
      band(from,half,low,high)
    }

    const frontWindows = type === 1 ? [-3.46, 3.46] : [-3.54, -1.70, 1.70, 3.54]
    // Distinguish a square-cut alpine masonry house from the timber lodges
    // without adding building volume outside the established roadside space.
    if (type === 1) {
      for (const x of [-4.82, 4.82]) {
        for (let j=0; j<8; j++) {
          const w = j % 2 ? .35 : .59
          part(stone, x, 1.70 + j * .49, 3.51, w, .43, .18)
        }
      }
    }
    wall(front,5,3.50,block,1.49,floor,frontWindows,1.10,2.57,1.24,true)
    wall(front,5,3.50,type === 1 ? block : boards, floor,h, frontWindows, type===0 ? 1.29 : 1.08, h-1.09,1.38,type!==0)
    for (const sign of [-1,1]) {
      const face = sideWall(sign)
      const centres = type === 1 ? [-1.85,1.45] : [-1.97,.09,2.08]
      wall(face,3.5,5,block,1.49,floor,centres,1.13,2.57,1.26,type!==0)
      wall(face,3.5,5,type === 1 ? block : boards,floor,h,centres,1.22,h-1.07,1.35,type===2)
      part(boards,sign*4.98,(h+1.48)/2,3.48,.21,h-1.48,.21)
      part(boards,sign*4.98,(h+1.48)/2,-3.48,.21,h-1.48,.21)
      part(boards,sign*5.03,floor,0,.12,.20,7.16)

      // Fascia, the under-eave shadow line and snow-friendly pitched roofs.
      part(roof[type],sign*run/2,h+rise/2,0,length,.245,8.67,-sign*pitch)
      for (const end of [-1,1]) {
        part(boards,sign*run/2,h+rise/2-.135,end*4.35,length,.22,.15,-sign*pitch)
      }
      part(boards,sign*5.60,h-.15,0,.23,.23,8.84)
      part(zinc,sign*5.73,h-.14,0,.17,.16,8.84)
      part(zinc,sign*4.96,(h-.30)/2,-3.29,.103,h-.30,.103)
    }

    // The road-facing door, porch and chimney are grounded in the silhouette.
    part(dark,0,2.20,3.56,1.38,2.37,.19)
    part(boards,0,2.21,3.672,1.19,2.24,.068)
    part(makeGlass(0,2),0,2.81,3.713,.66,.56,.033)
    part(zinc,.39,2.17,3.735,.17,.038,.045)
    part(stone,0,1.24,3.81,1.95,.20,.67)
    part(stone,0,1.10,4.16,2.19,.16,.65)
    part(roof[type],0,h + rise + .067,0,.30,.14,8.72)
    part(stone,-2.38,h+rise-.53,-1.08,.68,2.45,.73)
    part(zinc,-2.38,h+rise+.67,-1.08,.84,.13,.88)
    if (type !== 1) {
      // Attic vent: visible from the road rather than a featureless gable.
      part(dark,0,h+1.01,3.55,.92,1.09,.12)
      for (const x of [-.46,.46]) part(boards,x,h+1.01,3.65,.09,1.15,.17)
      for (let j=0; j<5; j++) part(boards,0,h+.79+j*.11,3.655,.80,.056,.079)
      part(stone,0,h+.43,3.65,1.04,.12,.29)
    }

    if (type === 0) {
      const balcony = floor+.23
      part(boards,0,balcony,4.26,8.65,.22,1.52)
      part(boards,0,balcony+1.05,4.96,8.62,.14,.13)
      part(dark,0,balcony+.26,4.96,8.62,.12,.11)
      for (let j=-8;j<=8;j++) part(boards,j*.50,balcony+.59,4.96,.075,.81,.078)
      for (const sign of [-1,1]) {
        part(boards,sign*4.06,(balcony+1.32)/2,4.73,.24,balcony-1.32,.24)
        part(boards,sign*4.27,balcony+1.05,4.25,.13,.14,1.43)
        part(boards,sign*3.54,balcony+.32,5.01,1.26,.20,.29)
        for(let j=-2;j<=2;j++)part(j%2 ? flowers : leaf,sign*3.54+j*.218,balcony+.52,5.04,.25,.26,.31)
      }
    } else {
      part(roof[type],0,3.50,3.91,2.18,.15,1.18)
      for (const off of [-.90,.90]) part(boards,off,2.91,3.92,.13,1.13,.16)
    }
    if (i === 4) {
      // A narrow rendered bell tower with a pyramidal cap breaks the roofline.
      part(block, -3, 7.0, -1.0, 3.30, 14, 3.30)
      part(stone,-3,13.75,-1,3.55,.31,3.55)
      for(let j=0;j<16;j++)part(roof[type],-3,14+j*.26,-1,3.64-.21*j,.28,3.64-.21*j)
      part(dark,-3,12.11,.68,1.07,1.68,.12)
      for(const s of [-1,1])part(stone,-3+s*.60,12.13,.69,.14,1.93,.15)
      for (let j=0;j<6;j++)part(boards,-3,11.50+j*.218,.772,1.02,.088,.08)
    }
  }
  for (const {mat,geometry,list} of groups.values()) {
    const mesh = new T.InstancedMesh(geometry,mat,list.length)
    list.forEach((matrix,i) => mesh.setMatrixAt(i,matrix))
    mesh.castShadow = !glass.includes(mat) && mat !== curtain
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  return colliders
}
