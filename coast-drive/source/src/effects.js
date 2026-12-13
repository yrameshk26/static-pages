import * as T from 'three'
import { texture } from './textures.js'

export function groundEffects(scene) {
  const map = texture(128, 256, c => {
    c.filter = 'blur(8px)'
    c.fillRect(16, 19, 96, 218)
  })
  const shadow = new T.Mesh(new T.PlaneGeometry(2.8, 5.35).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, opacity: .8, depthWrite: false }))
  scene.add(shadow)
  const tracks = new T.InstancedMesh(new T.PlaneGeometry(.27, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x151721, transparent: true, opacity: .5, depthWrite: false }), 460)
  tracks.count = 0
  tracks.frustumCulled = false
  scene.add(tracks)
  let cursor = 0
  const matrix = new T.Matrix4()
  const previous = [new T.Vector3(), new T.Vector3()]
  const current = new T.Vector3()
  return function update(car) {
    shadow.position.set(car.x, .02, car.z)
    shadow.rotation.y = -car.heading
    for (let i = 0; i < 2; i++) {
      current.set(i ? .8 : -.8, .014, 1.35).applyQuaternion(shadow.quaternion).add(shadow.position)
      const p = previous[i], length = current.distanceTo(p)
      if (car.slip > .45 && length < 6 && length > .01) {
        matrix.makeRotationY(Math.atan2(current.x - p.x, current.z - p.z))
        matrix.scale(new T.Vector3(1, 1, length + .03))
        matrix.setPosition((current.x + p.x) / 2, current.y, (current.z + p.z) / 2)
        tracks.setMatrixAt(cursor, matrix)
        cursor = (cursor + 1) % 460
        tracks.count = Math.min(460, tracks.count + 1)
        tracks.instanceMatrix.needsUpdate = true
      }
      p.copy(current)
    }
  }
}

// Web Audio only starts from a gesture, and stays silent in the menus.
export function engine() {
  const ctx = new AudioContext()
  const volume = ctx.createGain(), filter = ctx.createBiquadFilter()
  volume.gain.value = 0
  filter.connect(volume).connect(ctx.destination)
  const voices = [1, 2.01, 3.98].map(ratio => {
    const osc = ctx.createOscillator()
    osc.type = ratio === 1 ? 'sawtooth' : 'triangle'
    osc.connect(filter)
    osc.start()
    return { osc, ratio }
  })
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.loop = true
  src.buffer = noise
  const tire = ctx.createBiquadFilter(), skid = ctx.createGain(), bump = ctx.createGain()
  tire.type = 'bandpass'
  tire.frequency.value = 1450
  tire.Q.value = 8
  skid.gain.value = bump.gain.value = 0
  src.connect(tire).connect(skid).connect(ctx.destination)
  src.connect(bump).connect(filter)
  src.start()
  return (active, car, gas, impact) => {
    const t = ctx.currentTime
    volume.gain.setTargetAtTime(active ? .046 + gas * .032 : 0, t, .035)
    skid.gain.setTargetAtTime(active ? car.slip * .55 : 0, t, .035)
    if (!active) return
    if (impact > 3) {
      bump.gain.setValueAtTime(Math.min(14, impact), t)
      bump.gain.setTargetAtTime(0, t, .07)
    }
    const base = car.rpm * (car.spec.hp > 450 ? 4 : 3) / 120
    for (const { osc, ratio } of voices) osc.frequency.setTargetAtTime(base * ratio, t, .025)
    filter.frequency.setTargetAtTime(base * 2 + 110 + 300 * gas, t, .05)
  }
}
