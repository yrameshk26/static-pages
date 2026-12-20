import * as T from 'three'
import atlas from './materials.webp'
import panorama from './alpine/range.webp'

const loader = new T.TextureLoader()
let tiles, range
export const surfaces = {}
export function loadSurfaces(alpine) {
  tiles ??= loader.loadAsync(atlas).then((texture) => {
    const image = texture.image
    for (const [i, key] of ['asphalt', 'timber', 'stone', 'grass'].entries()) {
      const tile = document.createElement('canvas')
      tile.width = tile.height = 608
      const w = image.width / 2,
        h = image.height / 2
      tile
        .getContext('2d')
        .drawImage(
          image,
          (i % 2) * w + 7,
          Math.floor(i / 2) * h + 7,
          w - 14,
          h - 14,
          0,
          0,
          608,
          608,
        )
      const map = new T.CanvasTexture(tile)
      map.wrapS = map.wrapT = T.MirroredRepeatWrapping
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 8
      surfaces[key] = map
    }
    texture.dispose()
  })
  if (alpine)
    range ??= loader.loadAsync(panorama).then((map) => {
      map.colorSpace = T.SRGBColorSpace
      map.wrapS = T.MirroredRepeatWrapping
      surfaces.range = map
    })
  return Promise.all([tiles, alpine ? range : null])
}

// World-scale UVs keep timber and masonry courses the same height even
// when a single draw contains walls, porch beams and stone foundations.
export function cladding(color, map, scale) {
  const mat = new T.MeshStandardMaterial({ color, map, roughness: 0.86 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tileSize = { value: scale }
    shader.vertexShader =
      'uniform float tileSize;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
   #include <uv_vertex>
   vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   vMapUv=uv*(abs(normal.y)>.5?dims.xz:abs(normal.x)>.5?dims.zy:dims.xy)/tileSize;
   `,
      )
  }
  return mat
}

export function alpineSky() {
  // Use azimuth rather than mesh UVs to keep the horizon level on climbs.
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { sky: { value: surfaces.range } },
    vertexShader: `varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader: `varying vec3 ray;uniform sampler2D sky;
      void main(){
        vec3 d=normalize(ray);
        float u=atan(d.x,-d.z)/3.14159265+.404;
        float v=asin(clamp(d.y,-1.,1.))*1.85+.121;
        vec3 c=texture2D(sky,vec2(u,v)).rgb;
        c=mix(c,vec3(.42,.58,.72),.18*(1.-smoothstep(.12,.67,v)));
        c=mix(c,vec3(.084,.22,.44),smoothstep(.8,1.4,v));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
  const sky = new T.Mesh(new T.SphereGeometry(1, 32, 16), mat)
  sky.frustumCulled = false
  sky.renderOrder = 900
  return sky
}

export function pavement() {
  const map = surfaces.asphalt.clone()
  map.repeat.set(5, 5)
  const mat = new T.MeshStandardMaterial({
    color: 0xb8b9ba,
    map,
    roughness: 0.83,
    bumpMap: map,
    bumpScale: 0.012,
  })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      float x=abs(vMapUv.x/5.-.5)*16.;
      float y=vMapUv.y*3.2;
      float wear=abs(abs(x-3.45)-.84+.065*sin(y*.28));
      float shoulder=smoothstep(6.2,8.,x);
      float tracks=smoothstep(.0,.68,wear);
      diffuseColor.rgb*=.78+.22*tracks+.12*sin(.38*y+x)*sin(.12*y-x);
      diffuseColor.rgb*=1.-.45*shoulder;
    `,
    )
  }
  return mat
}
