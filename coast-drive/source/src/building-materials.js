import * as T from 'three'
import timberColor from './building-assets/timber-color.webp?inline'
import timberHeight from './building-assets/timber-height.webp?inline'
import masonryColor from './building-assets/masonry-color.webp?inline'
import masonryHeight from './building-assets/masonry-height.webp?inline'

const sources = {
  timber: [timberColor, timberHeight, 1, .012],
  masonry: [masonryColor, masonryHeight, 2, .031],
}
const maps = new Map()
const loader = new T.TextureLoader()

function getMaps(kind) {
  if (!maps.has(kind)) {
    const [albedo, elevation, metres, bump] = sources[kind]
    const map = loader.load(albedo)
    const bumpMap = loader.load(elevation)
    for (const tex of [map, bumpMap]) {
      tex.wrapS = tex.wrapT = T.RepeatWrapping
      tex.anisotropy = 4
    }
    map.colorSpace = T.SRGBColorSpace
    maps.set(kind, { map, bumpMap, metres, bump })
  }
  return maps.get(kind)
}

// Shared small photographic maps. The village projects at metre scale along
// the rotated facade, and the city supplies equivalent UVs in its static batch.
export function buildingSurface(kind, color, { instanced = false, roughness = .80 } = {}) {
  const { map, bumpMap, metres, bump } = getMaps(kind)
  const mat = new T.MeshStandardMaterial({
    color, map, bumpMap, bumpScale: bump, roughness, vertexColors: !instanced,
  })
  mat.userData.tileMetres = metres
  if (instanced) {
    mat.onBeforeCompile = shader => {
      shader.uniforms.buildingTile = { value: metres }
      shader.vertexShader = 'uniform float buildingTile;\n' + shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vec3 axisX = instanceMatrix[0].xyz;
        vec3 axisZ = instanceMatrix[2].xyz;
        vec3 origin = instanceMatrix[3].xyz;
        vec3 facadePosition = vec3(
          dot(origin, normalize(axisX)) + position.x * length(axisX),
          origin.y + position.y * length(instanceMatrix[1].xyz),
          dot(origin, normalize(axisZ)) + position.z * length(axisZ)
        );
        vec2 facadeUv = (abs(normal.y) > .5 ? facadePosition.xz
                        : abs(normal.x) > .5 ? facadePosition.zy
                        : facadePosition.xy) / buildingTile;
        vMapUv = facadeUv;
        vBumpMapUv = facadeUv;`,
      )
    }
  }
  return mat
}
