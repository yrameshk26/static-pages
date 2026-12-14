import * as T from 'three'

export function random(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}

export function texture(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  return map
}

export function streetMap() {
  const rand = random(712)
  return texture(2048, 2048, (c, w) => {
    c.scale(w / 104, w / 104)
    c.translate(52, 52)
    c.fillStyle = '#292d3d'
    c.fillRect(-52, -52, 104, 104)
    for (let j = 0; j < 4; j++, c.rotate(Math.PI / 2)) {
      // Rubber in the wheel tracks, poured seams and patched tarmac.
      for (let lane = -6.9; lane < 8; lane += 4.6) {
        for (let i = -1; i <= 1; i += 2) {
          const x = lane + i * .85
          const band = c.createLinearGradient(x - .8, 0, x + .8, 0)
          band.addColorStop(0, '#14111e00')
          band.addColorStop(.5, '#14111e2b')
          band.addColorStop(1, '#14111e00')
          c.fillStyle = band
          c.fillRect(x - .8, 10, 1.6, 43)
        }
      }
      for (let i = 0; i < 150; i++) {
        c.fillStyle = rand() < .5 ? '#ffffff05' : '#1a182109'
        c.fillRect(rand() * 18 - 9, 11 + rand() * 40, rand() * 2, rand() * 9)
      }
      for (const x of [-9.5, 9.5]) {
        c.fillStyle = '#475060'
        c.fillRect(x - .25, 10, .5, 43)
        c.fillStyle = '#aec7d0'
        c.fillRect(x - .08 - Math.sign(x) * .55, 10.2, .16, 42)
        c.fillStyle = '#2b3035'
        for (let t = 0; t < 12; t++) c.fillRect(x - .18, 28 + t * .07, .36, .045)
      }
      c.fillStyle = '#f8b733'
      for (const x of [-.24, .08]) c.fillRect(x, 14, .16, 38.1)
      c.fillStyle = '#b7becd'
      for (const x of [-4.62, 4.62]) {
        for (let y = 14; y < 51; y += 8) c.fillRect(x - .08, y, .16, 3.5)
      }
      c.fillRect(.22, 13.7, 8.8, .36)
      for (let x = -8.7; x < 9; x += 1.05) c.fillRect(x, 10.1, .57, 2.7)
      for (const x of [2.35, 6.85]) {
        c.beginPath()
        c.moveTo(x, 19)
        c.lineTo(x + .68, 21)
        c.lineTo(x + .19, 20.64)
        c.lineTo(x + .19, 23.6)
        c.lineTo(x - .19, 23.6)
        c.lineTo(x - .19, 20.64)
        c.lineTo(x - .68, 21)
        c.fill()
      }
      // Long irregular sealed cracks.
      for (let i = 0; i < 18; i++) {
        let x = rand() * 17 - 9, y = 15 + rand() * 36
        c.strokeStyle = '#28252c6b'
        c.lineWidth = .036
        c.beginPath()
        c.moveTo(x, y)
        for (let t = 0; t < 12; t++) c.lineTo(x += rand() * .5 - .16, y += rand() * .5 - .2)
        c.stroke()
      }
    }
    const img = c.getImageData(0, 0, w, w)
    for (let i = 0; i < img.data.length; i += 4) {
      const noise = (rand() - .5) * 24
      for (let k = 0; k < 3; k++) img.data[i + k] += noise
    }
    c.putImageData(img, 0, 0)
  })
}

export function facade(style) {
  const rand = random(90 + style)
  return texture(512, 1024, (c, w, h) => {
    const glass = style < 3
    c.fillStyle = ['#11162a', '#192237', '#1a1e39', '#36304a', '#2c2137', '#292b41', '#252239'][style]
    c.fillRect(0, 0, w, h)
    const gap = glass ? 2 : 12
    for (let y = 0; y < h; y += 64) {
      for (let x = 0; x < w; x += 64) {
        c.fillStyle = '#101425'
        c.fillRect(x + gap, y + gap, 64 - gap * 2, 64 - gap * 2)
        const lit = rand() < (style === 0 ? .72 : .38)
        const glow = ['#8cd9ff', '#ffe7af', '#c4c4ff', '#ff9d85', '#ffdfa1', '#8ed9ef', '#ffbfa6'][style]
        c.fillStyle = lit ? glow : ['#254262', '#344060', '#303051', '#2a2e4b'][style % 4]
        c.fillRect(x + gap + 2, y + gap + 4, 61 - gap * 2, 59 - gap * 2)
        const shadow = c.createLinearGradient(0, y, 0, y + 64)
        shadow.addColorStop(0, '#101227d5')
        shadow.addColorStop(.26, '#10122711')
        shadow.addColorStop(1, '#11142ce0')
        c.fillStyle = shadow
        c.fillRect(x + gap, y + gap, 64 - gap * 2, 64 - gap * 2)
        c.fillStyle = `rgba(17,16,39,${rand() * .47})`
        c.fillRect(x + gap, y + gap, 64 - gap * 2, 64 - gap * 2)
        if (lit) {
          c.fillStyle = glow
          c.fillRect(x + gap + 6, y + gap + 6, 52 - 2 * gap, 3)
          c.fillStyle = '#141629a0'
          for (let j = 0; j < 5; j++) {
            const height = rand() * 19
            c.fillRect(x + gap + rand() * (50 - 2 * gap), y + 64 - gap - height, 7, height)
          }
        }
        c.fillStyle = '#162f4177'
        c.fillRect(x + 31, y + gap, 2, 64 - gap * 2)
        c.fillRect(x + gap, y + 15, 64 - gap * 2, 2)
        c.fillStyle = '#b1caff26'
        c.fillRect(x, y + 62, 64, 2)
      }
      if (glass) {
        c.fillStyle = '#142c425c'
        c.fillRect(0, y, w, style === 1 ? 10 : 5)
      }
    }
    const sheen = c.createLinearGradient(0, h, 0, 0)
    sheen.addColorStop(0, '#1c143727')
    sheen.addColorStop(.55, '#271b3800')
    sheen.addColorStop(1, '#b983bc16')
    c.fillStyle = sheen
    c.fillRect(0, 0, w, h)
  })
}

export function sky(scene, renderer) {
  const rand = random(905)
  // A fading sun behind layers of moving storm clouds.
  const noise = texture(256, 256, (c, w) => {
    const img = c.createImageData(w, w)
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = rand() * 255
      img.data[i + 3] = 255
    }
    c.putImageData(img, 0, 0)
  })
  noise.colorSpace = T.NoColorSpace
  const dome = new T.Mesh(new T.SphereGeometry(650, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { noise: { value: noise }, time: { value: 0 } },
    vertexShader: `varying vec3 v;
      void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 v; uniform sampler2D noise; uniform float time;
      float n(vec2 uv){return texture2D(noise,uv/256.).r;}
      void main(){
        vec3 d=normalize(v);
        float y=max(0.,d.y);
        vec3 col=mix(vec3(.19,.13,.30),vec3(.025,.03,.125),smoothstep(.06,.46,y));
        vec2 p=d.xz*3.8/(y+.035)+vec2(time*.075,0.);
        float a=.49*n(p)+.26*n(p*2.2)+.14*n(p*4.4)+.07*n(p*9.)+.04*n(p*19.);
        float clouds=smoothstep(.35,.75,a)*smoothstep(.02,.25,y);
        float s=max(0.,dot(d,normalize(vec3(-.028,.225,-1.))));
        col+=vec3(.68,.155,.075)*pow(s,17.)+vec3(.4,.15,.086)*pow(s,110.);
        col=mix(col,vec3(.061,.044,.138),clouds*.77);
        float disc=smoothstep(.9974,.99758,s);
        col=mix(col,vec3(1.,.44+1.9*(y-.14),.25+.9*(y-.14)),disc*(1.-clouds*.37));
        col=mix(vec3(.16,.09,.22),col,smoothstep(0.,.14,y));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  }))
  scene.add(dome)
  const reflection = texture(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    for (const [stop, color] of [[0, '#413572'], [.32, '#ef8b97'], [.49, '#f4edff'], [.51, '#4c4770'], [1, '#181b38']]) g.addColorStop(stop, color)
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 32) {
      c.fillStyle = rand() < .5 ? '#111932' : '#29283e'
      const a = 60 + rand() * 165
      c.fillRect(x, 256 - a, 32, a)
      const hue = ['#fff4de', '#00edff', '#ff397f', '#fff6fd'][Math.floor(rand() * 4)]
      c.fillStyle = hue
      c.fillRect(x + 3, 256 - a, 3, a)
      for (let yy = 252; yy > 256 - a; yy -= 9) {
        if (rand() < .4) c.fillRect(x + 6, yy, 17, 3)
      }
      if (rand() < .32) c.fillRect(x, 213, 27, 17)
    }
  })
  reflection.mapping = T.EquirectangularReflectionMapping
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromEquirectangular(reflection).texture
  scene.environmentIntensity = 1.6
  pmrem.dispose()
  reflection.dispose()
  return dome
}
