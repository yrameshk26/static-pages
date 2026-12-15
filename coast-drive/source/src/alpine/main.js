import * as T from 'three'
import { Car } from '../physics.js'
import { engine } from '../audio.js'
import { valley, radius, edge } from './world.js'
import { veloce } from './veloce.js'

const $ = (s) => document.querySelector(s)
const canvas = $('canvas'),
  renderer = new T.WebGLRenderer({ canvas, antialias: true })
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.88
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(39, 1, 0.055, 4500)
const light = valley(scene, renderer),
  model = veloce()
scene.add(model.root)
let car,
  drive = false,
  view = 0,
  angle = -2.28,
  height = 0.14,
  zoom = 1,
  drag,
  audio,
  follow = 0
const keys = new Set()
function reset() {
  car = new Car()
  car.x = radius + 2
  car.z = 65
  follow = 0
  keys.clear()
}
reset()
function resize() {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
  renderer.setSize(innerWidth, innerHeight)
}
resize()
window.onresize = resize
function enter(active) {
  drive = active
  keys.clear()
  document.body.classList.toggle('moving', drive)
  $('#mode').hidden = $('#speed').hidden = !drive
  if (active && window.AudioContext) {
    audio ??= engine()
    audio.resume()
  }
  follow = car.heading
}
$('#drive').onclick = () => enter(true)
$('#mode').onclick = () => enter(false)
$('#reset').onclick = reset
$('#camera').onclick = () => {
  if (drive) view = (view + 1) % 3
  else angle += Math.PI / 2
}
for (const button of document.querySelectorAll('section button'))
  button.onclick = () => {
    $('section [aria-pressed=true]').ariaPressed = 'false'
    button.ariaPressed = 'true'
    model.paint.color.set(button.style.getPropertyValue('--c'))
  }
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  drag = [e.clientX, e.clientY]
}
canvas.onpointermove = (e) => {
  if (!drag || drive) return
  angle -= (e.clientX - drag[0]) * 0.009
  height = T.MathUtils.clamp(height + (e.clientY - drag[1]) * 0.005, 0.035, 1.3)
  drag = [e.clientX, e.clientY]
}
canvas.onlostpointercapture = () => (drag = null)
canvas.onwheel = (e) =>
  (zoom = T.MathUtils.clamp(zoom + e.deltaY * 0.0006, 0.64, 1.45))
for (const b of document.querySelectorAll('[data-key]')) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    keys.add(b.dataset.key)
  }
  b.onlostpointercapture = () => keys.delete(b.dataset.key)
}
window.onkeydown = (e) => {
  if (e.repeat) return
  if (e.code === 'KeyR') reset()
  if (e.code === 'KeyC') $('#camera').click()
  if (['Escape', 'KeyG'].includes(e.code)) enter(!drive)
  if (!drive && ['ArrowUp', 'KeyW'].includes(e.code)) enter(true)
  keys.add(e.code)
}
window.onkeyup = (e) => keys.delete(e.code)
window.onblur = () => {
  if (drive) enter(false)
}
const down = (a, b) => Number(keys.has(a) || keys.has(b))
let dirty = true
for (const event of [
  'click',
  'resize',
  'pointermove',
  'wheel',
  'keydown',
  'blur',
]) {
  window.addEventListener(event, () => {
    dirty = true
  })
}
let last = performance.now(),
  debt = 0
const target = new T.Vector3()
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (!dirty && !drive) {
    requestAnimationFrame(frame)
    return
  }
  dirty = false
  const input = {
    gas: down('ArrowUp', 'KeyW'),
    brake: down('ArrowDown', 'KeyS'),
    left: down('ArrowLeft', 'KeyA'),
    right: down('ArrowRight', 'KeyD'),
    handbrake: down('Space'),
  }
  if (drive) {
    debt += dt
    while (debt >= 1 / 120) {
      car.step(1 / 120, input)
      edge(car)
      debt -= 1 / 120
    }
    $('#speed').textContent =
      Math.round(Math.abs(car.speed) * 3.6) +
      ' km/h   ' +
      (car.gear < 0 ? 'R' : car.gear)
  }
  audio?.update(drive, car, input, 0, [], dt)
  light(car)
  model.update(car, input.brake)
  target.set(car.x, drive ? 0.68 : 0.53, car.z)
  if (drive) {
    follow = T.MathUtils.damp(follow, car.heading, 8, dt)
    const a = view === 2 ? car.heading : follow,
      d = [6.8, 10, -1.04][view]
    camera.position.set(
      car.x - d * Math.sin(a),
      [2.33, 4, 1.13][view],
      car.z + d * Math.cos(a),
    )
    target.x += Math.sin(a) * 5
    target.z -= Math.cos(a) * 5
  } else {
    const a = angle - car.heading,
      d = zoom * Math.max(7.5, 8.4 / camera.aspect)
    camera.position.set(
      car.x + Math.sin(a) * d * Math.cos(height),
      0.63 + d * Math.sin(height),
      car.z + Math.cos(a) * d * Math.cos(height),
    )
  }
  camera.lookAt(target)
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
