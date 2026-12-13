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
    c.fillStyle = '#53555b'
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
        c.fillStyle = '#aaa59f'
        c.fillRect(x - .25, 10, .5, 43)
        c.fillStyle = '#ddded6'
        c.fillRect(x - .08 - Math.sign(x) * .55, 10.2, .16, 42)
        c.fillStyle = '#2b3035'
        for (let t = 0; t < 12; t++) c.fillRect(x - .18, 28 + t * .07, .36, .045)
      }
      c.fillStyle = '#f8b733'
      for (const x of [-.24, .08]) c.fillRect(x, 14, .16, 38.1)
      c.fillStyle = '#eeeae0'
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
    c.fillStyle = ['#23506c', '#b7d0da', '#557684', '#fff2df', '#d6b199', '#f4ead8', '#ad7866'][style]
    c.fillRect(0, 0, w, h)
    const gap = glass ? 2 : 12
    for (let y = 0; y < h; y += 64) {
      for (let x = 0; x < w; x += 64) {
        c.fillStyle = '#182f3f'
        c.fillRect(x + gap, y + gap, 64 - gap * 2, 64 - gap * 2)
        c.fillStyle = ['#437896', '#78a4b8', '#679aab', '#537e95', '#3a566c', '#57798a', '#384959'][style]
        c.fillRect(x + gap + 2, y + gap + 4, 61 - gap * 2, 59 - gap * 2)
        c.fillStyle = `rgba(12,28,48,${rand() * .36})`
        c.fillRect(x + gap, y + gap, 64 - gap * 2, 64 - gap * 2)
        c.fillStyle = `rgba(252,241,210,${rand() * .36})`
        c.fillRect(x + gap + 2, y + gap + 4, 61 - gap * 2, rand() ** 3 * 29)
        c.fillStyle = '#162f4177'
        c.fillRect(x + 31, y + gap, 2, 64 - gap * 2)
        c.fillStyle = '#ffffff60'
        c.fillRect(x, y + 62, 64, 2)
      }
      if (glass) {
        c.fillStyle = '#142c425c'
        c.fillRect(0, y, w, style === 1 ? 10 : 5)
      }
    }
    const sheen = c.createLinearGradient(0, h, 0, 0)
    sheen.addColorStop(0, '#14223477')
    sheen.addColorStop(.55, '#c5e8ff0a')
    sheen.addColorStop(1, '#e6f7ff48')
    c.fillStyle = sheen
    c.fillRect(0, 0, w, h)
  })
}

export function sky(scene, renderer) {
  const rand = random(905)
  // Tileable noise at multiple scales gives the sky a band of sunlit cumulus.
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
    uniforms: { noise: { value: noise } },
    vertexShader: `varying vec3 v;
      void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 v; uniform sampler2D noise;
      float n(vec2 uv){return texture2D(noise,uv/256.).r;}
      void main(){
        vec3 d=normalize(v);
        float y=max(0.,d.y);
        vec3 col=mix(vec3(.95,.94,.92),vec3(.20,.66,.94),smoothstep(0.,.38,y));
        col=mix(col,vec3(.07,.35,.74),smoothstep(.38,1.,y));
        vec2 p=d.xz*2.8/(y+.04);
        float a=.49*n(p)+.26*n(p*2.2)+.14*n(p*4.4)+.07*n(p*9.)+.04*n(p*19.);
        float clouds=smoothstep(.51,.69,a)*smoothstep(.04,.19,y);
        col=mix(col,vec3(1.,.99,.97),clouds*.92);
        float s=max(0.,dot(d,normalize(vec3(-.6,.52,-1.))));
        col+=vec3(1.,.8,.5)*(.28*pow(s,10.)+.52*pow(s,170.)+pow(s,1400.));
        gl_FragColor=vec4(col,1.);
      }`,
  }))
  scene.add(dome)
  const reflection = texture(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    for (const [stop, color] of [[0, '#66acfa'], [.43, '#ffffff'], [.5, '#c2dafa'], [.51, '#544f52'], [1, '#212126']]) g.addColorStop(stop, color)
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 26; i++) {
      c.fillStyle = rand() < .5 ? '#23425b' : '#6886a3'
      const a = 16 + rand() * 127
      c.fillRect(rand() * w, 256 - a, rand() * 75, a)
    }
  })
  reflection.mapping = T.EquirectangularReflectionMapping
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromEquirectangular(reflection).texture
  pmrem.dispose()
  reflection.dispose()
  return dome
}
