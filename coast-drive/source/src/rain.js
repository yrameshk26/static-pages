import {surfaces} from './surfaces.js'
import * as T from 'three'
import { random, streetMap, texture } from './textures.js'

// A small mirrored view supplies actual signs, cars and skyline to the puddles.
// The street mesh is flat so the projection needs just a vertical screen flip.
export function wetStreet(scene, renderer) {
  const rand = random(618)
  const gravel = texture(256, 256, (c, w, h) => {
    const data = c.createImageData(w, h)
    for (let i = 0; i < data.data.length; i++) data.data[i] = rand() * 255
    c.putImageData(data, 0, 0)
  })
  gravel.colorSpace = T.NoColorSpace
  gravel.premultiplyAlpha = false
  gravel.anisotropy = 1
  const mirror = new T.PerspectiveCamera()
  mirror.matrixAutoUpdate = false
  const flip = new T.Matrix4().makeScale(1, -1, 1)
  const rt = new T.WebGLRenderTarget(640, 384, { colorSpace: T.SRGBColorSpace })
  const uniforms = {
    aggregate: { value: surfaces.asphalt },
    road: { value: streetMap() },
    noise: { value: gravel },
    reflection: { value: rt.texture },
    time: { value: 0 },
    driver: { value: new T.Vector4() },
    fogColor: { value: scene.fog.color },
  }
  const ground = new T.Mesh(new T.PlaneGeometry(728, 728), new T.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 world, roadUV;
      varying vec4 clip;
      void main(){
        vec4 p = modelMatrix * vec4(position,1.);
        world = p.xz;
        roadUV = uv * 7.;
        gl_Position = clip = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `uniform float time;
      uniform vec4 driver;
      uniform vec3 fogColor;
      uniform sampler2D road, noise, reflection, aggregate;
      varying vec2 world, roadUV;
      varying vec4 clip;
      void main(){
        vec3 asphalt = texture2D(road,roadUV).rgb;
        float rock=texture2D(aggregate,world*.31).r;
        asphalt*=.72+clamp(rock*4.2,0.,.84);
        vec2 screen = clip.xy/clip.w * vec2(.5,-.5)+.5;
        vec2 grain = texture2D(noise,world*.13).rg-.5;
        vec2 ripple = texture2D(noise,world*.041+vec2(0.,time*.0017)).gb-.5;
        float wet = smoothstep(.22,.78,texture2D(noise,world*.0021).r+.24*ripple.y);
        vec2 lookup = screen+vec2(0.,clamp(rock-.065,-.09,.09)*.03)+(grain*.012+ripple*.023)*vec2(.32,1.)*(1.15-wet*.64);
        vec2 smear = vec2(0.,.01*(1.-wet*.76));
        vec3 glow = texture2D(reflection,lookup).rgb*.52
                  + texture2D(reflection,lookup+smear).rgb*.24
                  + texture2D(reflection,lookup-smear).rgb*.24;
        vec2 rel = world-driver.xy;
        float fwd = dot(rel,driver.zw);
        float side = abs(dot(rel,vec2(-driver.w,driver.z)));
        float beam = smoothstep(1.,3.,fwd)*(1.-smoothstep(3.,24.,fwd))
                   * (1.-smoothstep(.65,1.9,abs(side-.83)/(1.+max(0.,fwd)*.19)));
        vec2 lane = abs(mod(world+52.,104.)-52.);
        float curb = min(lane.x,lane.y);
        float lamp = max(0.,cos(max(lane.x,lane.y)*.19635-.65));
        vec3 spill = mix(vec3(.032,.09,.17),vec3(.14,.023,.10),step(.0,world.x));
        float stripe = smoothstep(.12,.32,max(asphalt.r,asphalt.g));
        vec3 tint = vec3(.46,.53,.83)+beam*vec3(1.25,1.7,2.3)+lamp*.33;
        vec3 color = asphalt*tint + spill*lamp*smoothstep(2.,10.,curb);
        color += vec3(.03,.055,.083)*beam;
        float fresnel = smoothstep(2.,32.,clip.w);
        color += glow*(.038+.23*wet+.24*fresnel)*(1.-stripe*.81);
        color += glow*glow*.069+grain.r*.007;
        color = mix(color, fogColor, smoothstep(60.,270.,clip.w));
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  }))
  ground.rotation.x = -Math.PI / 2
  ground.renderOrder = 400
  let last = -1
  function update(camera, time, car) {
    uniforms.time.value = time
    uniforms.driver.value.set(car.x, car.z, Math.sin(car.heading), -Math.cos(car.heading))
    // Limit mirror updates while idling. Never reuse the old perspective when
    // the camera moves, even while the simulation clock is paused in the garage.
    camera.updateMatrixWorld()
    if (last !== time && time - last < .065 && mirror.position.equals(camera.position)
        && mirror.quaternion.equals(camera.quaternion) && mirror.fov === camera.fov) return
    last = time
    mirror.position.copy(camera.position)
    mirror.quaternion.copy(camera.quaternion)
    mirror.fov = camera.fov
    mirror.matrix.multiplyMatrices(flip, camera.matrixWorld).multiply(flip)
    mirror.updateMatrixWorld(true)
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    mirror.projectionMatrix.elements[9] *= -1
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
    const target = renderer.getRenderTarget()
    ground.visible = false
    renderer.setRenderTarget(rt)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(target)
    ground.visible = true
  }
  return { ground, update }
}

// World-anchored raindrops wrap in a volume around the viewer, so driving
// changes their relative direction without resetting the whole shower.
export function shower(scene) {
  const rand = random(304)
  const points = []
  for (let i = 0; i < 2600; i++) {
    const x = rand() * 42, y = rand() * 16, z = rand() * 42
    points.push(x,y,z, x,y,z)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const uniforms = { time: { value: 0 }, velocity: { value: new T.Vector2() } }
  const rain = new T.LineSegments(geo, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time;
      uniform vec2 velocity;
      varying float alpha;
      void main(){
        float tail = float(gl_VertexID % 2);
        vec3 dir = vec3(-1.4,-13.-fract(position.z)*4.,.55);
        vec3 p = mod(position+time*dir-cameraPosition*vec3(1.,0.,1.)+21.,vec3(42.,16.,42.));
        p.xz += cameraPosition.xz-21.;
        p -= (dir-vec3(velocity.x,0.,velocity.y))*.019*tail;
        vec4 eye = viewMatrix * vec4(p,1.);
        alpha = (.17-.13*tail)*smoothstep(1.4,5.,-eye.z)*(1.-smoothstep(12.,21.,-eye.z));
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `varying float alpha;
      void main(){ gl_FragColor=vec4(.69,.79,1.,alpha); }`,
  }))
  rain.frustumCulled = false
  scene.add(rain)
  return (time, car) => {
    uniforms.time.value = time
    uniforms.velocity.value.set(car.vx || 0, car.vz || 0)
  }
}
