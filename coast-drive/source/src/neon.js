import * as T from 'three'
import { texture } from './textures.js'

// Soft additive pools share a single draw. Positions are in world metres.
export function halos(scene) {
  const coords = [], colors = [], radii = []
  function add(x, y, z, tint, radius, power) {
    coords.push(x, y, z)
    colors.push(...new T.Color(tint).multiplyScalar(power).toArray())
    radii.push(radius)
  }
  function finish() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setAttribute('radius', new T.Float32BufferAttribute(radii, 1))
    const points = new T.Points(geo, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
      uniforms: { height: { value: 720 } },
      vertexShader: `attribute float radius;
        uniform float height;
        varying vec3 glow;
        void main(){
          vec4 p = modelViewMatrix * vec4(position,1.);
          gl_Position = projectionMatrix * p;
          float z = max(1.,-p.z);
          gl_PointSize = min(250.,height*.5*projectionMatrix[1][1]*radius/z);
          glow = color * (1.-smoothstep(85.,150.,z)) * smoothstep(1.,4.,z);
        }`,
      fragmentShader: `varying vec3 glow;
        void main(){
          float d = length(gl_PointCoord-.5)*2.;
          float a = max(0.,1.-d);
          gl_FragColor = vec4(glow, a*a*a);
        }`,
    }))
    points.onBeforeRender = (renderer) => {
      points.material.uniforms.height.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height
    }
    scene.add(points)
  }
  return { add, finish }
}

const palette = ['#ff3360', '#20e4e4', '#ff9a35', '#bb65ff', '#ff5aa6', '#478aff']
const labels = ['HOTEL', 'PLAZA', 'ARCADE', 'AURORA', 'VINYL', 'WAVES']
const names = ['ASTER   CLUB', 'PALM   BEACH', 'LATE   SHIFT', 'LUNA   CAFÉ', 'STEREO • 87', 'BAY   MOTOR']

function neonMap(i, vertical) {
  const tint = palette[i]
  const map = texture(vertical ? 128 : 768, vertical ? 640 : 128, (c, w, h) => {
    c.fillStyle = '#100f22'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = c.shadowColor = tint
    c.shadowBlur = 14
    c.lineWidth = 5
    c.strokeRect(6, 6, w - 12, h - 12)
    c.strokeRect(12, 12, w - 24, h - 24)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `900 ${vertical ? 88 : 72}px sans-serif`
    for (const color of [tint, tint, '#fff7ea']) {
      c.fillStyle = color
      if (vertical) {
        const chars = [...labels[i]]
        chars.forEach((s, j) => c.fillText(s, 64, 23 + (h - 40) * (j + .5) / chars.length))
      } else c.fillText(names[i], w / 2, h / 2 + 3, w - 94)
    }
    for (let y = 0; y < h; y += 4) {
      c.fillStyle = '#1c112d49'
      c.fillRect(0, y, w, 1)
    }
  })
  return new T.MeshBasicMaterial({ vertexColors: true, map })
}

function poster(i) {
  const map = texture(512, 384, (c, w, h) => {
    const gradient = c.createLinearGradient(0, 0, w, h)
    gradient.addColorStop(0, '#13112c')
    gradient.addColorStop(.65, palette[i])
    gradient.addColorStop(1, '#100a39')
    c.fillStyle = gradient
    c.fillRect(0, 0, w, h)
    // Screen-printed sunset and stacked topographic wave lines.
    c.fillStyle = '#ffe7a3'
    c.beginPath()
    c.arc(355, 170, 128, 0, 2 * Math.PI)
    c.fill()
    c.lineWidth = 3
    c.strokeStyle = palette[(i + 1) % 6]
    c.fillStyle = '#191434'
    for (let j = 0; j < 22; j++) {
      c.beginPath()
      c.moveTo(-10, 420)
      for (let x = 0; x <= 520; x += 6) {
        c.lineTo(x, 182 + j * 11 + 38 * Math.sin(x / 91 + i - j * .15) + 25 * Math.cos(x / 62 + j * .18))
      }
      c.lineTo(530, 420)
      c.fill()
      c.stroke()
    }
    c.fillStyle = 'white'
    c.font = 'italic 900 83px sans-serif'
    c.shadowColor = '#18163b'
    c.shadowBlur = 10
    c.fillText(['NOVA', 'TIDAL', 'SOL', 'LUNA', 'PULSE', 'ECHO'][i], 31, 118)
    c.font = 'bold 21px sans-serif'
    c.fillText('0' + (i + 1) + '  /  AFTER HOURS', 36, 153)
    c.fillText('O C E A N    D R I V E', 34, 350)
    for (let y = 0; y < h; y += 4) {
      c.fillStyle = '#160f3540'
      c.fillRect(0, y, w, 1)
    }
  })
  return new T.MeshBasicMaterial({ vertexColors: true, map })
}

export function signage() {
  return palette.map((tint, i) => ({
    tint, blade: neonMap(i, true), marquee: neonMap(i, false), poster: poster(i),
  }))
}

// A moving elevated metro above the central cross streets.
export function metro(scene, batch, solid, neon) {
  const trains = []
  const viaduct = batch(scene)
  for (const z of [-104, 104]) {
    for (let i = -3; i <= 3; i++) {
      const x = i * 104
      for (const side of [-1, 1]) {
        for (const edge of [-11, 11]) viaduct.box(solid, '#39384a', x + side * 10.9, 5, z + edge, .32, 10, .32)
        viaduct.box(solid, '#474c64', x + side * 10.9, 9.5, z, .55, .8, 22.4)
      }
    }
    viaduct.box(solid, '#252b49', 0, 10.2, z, 806, .85, 4.6)
    for (const side of [-1, 1]) viaduct.box(neon, '#47d7e4', 0, 10.37, z + side * 2.32, 806, .075, .08)
    const group = new T.Group()
    const train = batch(group)
    for (let n = 0; n < 6; n++) {
      const x = n * 13.7
      train.box(solid, '#b2b8cf', x, 12.05, z, 13.5, 2.75, 3.4)
      train.box(neon, '#fb4c82', x, 11.18, z, 13.55, .18, 3.46)
      for (let j = -4; j <= 4; j++) train.box(neon, j % 3 === 0 ? '#839dc3' : '#f5dbb8', x + 1.44 * j, 12.34, z, 1.24, 1, 3.48)
    }
    train.finish()
    scene.add(group)
    trains.push(group)
  }
  viaduct.finish()
  return time => {
    trains[0].position.x = (time * 23 + 409) % 800 - 440
    trains[1].position.x = 370 - (time * 19 + 80) % 800
  }
}
