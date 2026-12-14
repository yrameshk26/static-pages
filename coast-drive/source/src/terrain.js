import * as T from 'three'
import { random, texture } from './textures.js'

// Centres of raised spans between junctions. The long, shallow approaches
// build vertical speed before the road falls away on the other side.
export const rises = [
  { x: 0, z: -52, height: 2.55 },
  { x: -208, z: 156, height: 3.1 },
  { x: 208, z: -156, height: 1.65 },
  { x: 156, z: 104, height: 2.2, east: true },
  { x: -156, z: -208, height: 2.9, east: true },
  { x: 52, z: 312, height: 1.85, east: true },
]

// Round the crest over the last two metres. Unlike a vertical drop this
// can be driven in both directions, and a slow car stays on the ground.
function profile(across, along, height) {
  const d = Math.abs(along)
  const rise = d < 2 ? 1 - d * d / 64 : (32 - d) ** 2 / 960
  const shoulder = 1 - T.MathUtils.smoothstep(Math.abs(across), 7.5, 9.5)
  return height * rise * shoulder
}

export function roadHeight(x, z) {
  for (const span of rises) {
    const dx = x - span.x, dz = z - span.z
    const u = span.east ? dz : dx, v = span.east ? dx : dz
    if (Math.abs(u) < 9.5 && Math.abs(v) < 32) return profile(u, v, span.height)
  }
  return 0
}

function deckMap() {
  const rand = random(725)
  return texture(512, 2048, (ctx, w, h) => {
    ctx.fillStyle = '#33415a'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 35000; i++) {
      ctx.fillStyle = rand() > .5 ? '#11162040' : '#91abbd30'
      ctx.fillRect(rand() * w, rand() * h, 1 + rand(), 2 + rand() * 6)
    }
    for (let i = 0; i < 2; i++) {
      ctx.translate(w, h)
      ctx.rotate(Math.PI)
      ctx.fillStyle = '#d68d48'
      ctx.fillRect(w / 2 + 2, 0, 3, h)
      ctx.fillStyle = '#bac5d0'
      for (let y = 0; y < h; y += 256) ctx.fillRect(380, y + 76, 4, 104)
      ctx.fillStyle = '#111c2d'
      ctx.fillRect(471, 0, 41, h)
      ctx.fillStyle = '#64fff3'
      for (let y = 0; y < h; y += 64) ctx.fillRect(460, y + 2, 6, 57)
      for (const x of [193, 319]) {
        for (let j = 0; j < 3; j++) {
          const y = h - 350 - j * 58
          ctx.beginPath()
          ctx.moveTo(x - 40, y + 26)
          ctx.lineTo(x, y)
          ctx.lineTo(x + 40, y + 26)
          ctx.strokeStyle = `rgba(132,246,255,${.42 + j * .21})`
          ctx.lineWidth = 10
          ctx.stroke()
        }
      }
    }
  })
}

export function buildRises(scene) {
  const map = deckMap()
  const deck = new T.MeshStandardMaterial({ map, metalness: .28, roughness: .34,
    emissiveMap: map, emissive: 0x6489af, emissiveIntensity: .46 })
  for (const span of rises) {
    const g = new T.PlaneGeometry(19, 64, 38, 96).rotateX(-Math.PI / 2)
    if (span.east) g.rotateY(Math.PI / 2)
    g.translate(span.x, 0, span.z)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, roadHeight(p.getX(i), p.getZ(i)) + .009)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, deck)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
}
