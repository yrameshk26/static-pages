import './style.css'
import * as T from 'three'
import { createIcons, createElement, Volume2, VolumeX, CarFront, Camera, Maximize, Pause, MapPin,
  ChevronLeft, ChevronRight, RotateCcw, Play, X, ArrowRight } from 'lucide'
import { buildCity } from './city.js'
import { Car, specs } from './physics.js'
import { makeCar } from './cars.js'
import { createTraffic } from './traffic.js'
import { resolveContacts, spawn } from './collisions.js'
import { groundEffects, engine } from './effects.js'
import { $, notify, drawHud } from './hud.js'

createIcons({ icons: { VolumeX, CarFront, Camera, Maximize, Pause, MapPin, ChevronLeft, ChevronRight, RotateCcw, Play, X, ArrowRight } })

function start() {
  const renderer = new T.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, 1, .08, 750)
  const city = buildCity(scene, renderer)
  const trafficGroup = new T.Group()
  scene.add(trafficGroup)
  const traffic = createTraffic(trafficGroup)
  const effects = groundEffects(scene)
  const models = []
  const vehicle = new T.Group()
  scene.add(vehicle)
  let car, index = 0, selected = 0, mode = 'drive', view = 0, angle = 0
  let elapsed = 0, accumulator = 0, shake = 0, sound, audible = false
  const keys = new Set()
  const cameras = ['Chase', 'Wide chase', 'Bumper']
  let resolution = 1, slowFrames = 0, dirty = true

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(2400000 / (innerWidth * innerHeight))) * resolution)
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    dirty = true
  }
  addEventListener('resize', resize)
  resize()

  function setModel(i) {
    models[i] ??= makeCar(i)
    vehicle.clear()
    vehicle.add(models[i].group)
    selected = i
  }
  function reset() {
    car = new Car(index)
    spawn(car, traffic.cars)
    setModel(index)
    angle = shake = 0
  }
  reset()

  function clearInput() {
    keys.clear()
    document.querySelectorAll('.held').forEach(b => b.classList.remove('held'))
  }
  function changeMode(next) {
    mode = next
    dirty = true
    trafficGroup.visible = mode !== 'garage'
    clearInput()
    $('menu').hidden = mode !== 'paused'
    $('selection').hidden = mode !== 'garage'
    $('hud').hidden = mode !== 'drive'
    document.querySelector('header').hidden = mode !== 'drive'
    $('notice').style.opacity = 0
    if (mode !== 'drive') sound?.(false, car)
    if (mode === 'garage') preview(index)
    else setModel(index)
  }
  function preview(i) {
    dirty = true
    setModel(i)
    $('model').textContent = specs[i].name
    $('stats').textContent = `${specs[i].hp} HP  ·  ${specs[i].maxSpeed} km/h  ·  ${specs[i].mass} kg`
    Array.from($('cars').children).forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)))
  }
  specs.forEach(({ name, type }, i) => {
    const button = document.createElement('button')
    button.innerHTML = `<i></i>${name}<small>${type}</small>`
    button.style.setProperty('--paint', ['#ff5c16', '#217eff', '#ee263f', '#f8f8ff'][i])
    button.onclick = () => preview(i)
    $('cars').append(button)
  })
  $('drive').onclick = () => {
    index = selected
    reset()
    view = 0
    changeMode('drive')
    notify(car.spec.name)
  }
  $('close').onclick = $('resume').onclick = () => changeMode('drive')
  $('garage').onclick = () => changeMode('garage')
  $('pause').onclick = () => changeMode('paused')
  $('audio').onclick = () => {
    sound ??= engine()
    audible = !audible
    $('audio').replaceChildren(createElement(audible ? Volume2 : VolumeX))
    $('audio').setAttribute('aria-pressed', String(audible))
    notify(audible ? 'Sound on' : 'Sound off')
  }
  $('camera').onclick = () => {
    view = (view + 1) % cameras.length
    notify(cameras[view])
  }
  if (!document.fullscreenEnabled) $('fullscreen').hidden = true
  $('fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { notify('Fullscreen unavailable') }
  }
  $('gear').onclick = () => {
    car.automatic = !car.automatic
    notify(car.automatic ? 'Automatic' : 'Manual · Q / E to shift')
  }
  const shortcuts = { KeyC: 'camera', KeyV: 'audio', KeyM: 'gear', KeyF: 'fullscreen' }
  function press(code) {
    if (code === 'Escape' || code === 'KeyP') return changeMode(mode === 'drive' ? 'paused' : 'drive')
    if (code === 'KeyG') return changeMode(mode === 'garage' ? 'drive' : 'garage')
    if (mode === 'garage') {
      if (code === 'ArrowLeft' || code === 'ArrowRight') preview((selected + (code === 'ArrowRight' ? 1 : 3)) % 4)
      if (code === 'Enter') $('drive').click()
      return
    }
    if (mode !== 'drive') return
    if (shortcuts[code]) $(shortcuts[code]).click()
    if (code === 'KeyR') { reset(); notify('Car reset') }
    if (code === 'KeyQ' || code === 'KeyE') {
      car.shift(code === 'KeyQ' ? -1 : 1)
      notify(`Manual · Gear ${car.gear}`)
    }
    keys.add(code)
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return
    if (!e.repeat) press(e.code)
  })
  addEventListener('keyup', e => keys.delete(e.code))
  for (const b of document.querySelectorAll('[data-key]')) {
    b.onpointerdown = e => {
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      b.classList.add('held')
      press(b.dataset.key)
    }
    b.onlostpointercapture = () => {
      b.classList.remove('held')
      keys.delete(b.dataset.key)
    }
    b.oncontextmenu = e => e.preventDefault()
  }
  addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'drive') changeMode('paused')
  })
  const down = (...codes) => Number(codes.some(c => keys.has(c)))
  function simulate(dt) {
    const input = {
      gas: down('KeyW', 'ArrowUp'), brake: down('KeyS', 'ArrowDown'),
      left: down('KeyA', 'ArrowLeft'), right: down('KeyD', 'ArrowRight'), handbrake: down('Space'),
    }
    let impact = 0
    accumulator += dt
    const tick = 1 / 120
    while (accumulator >= tick) {
      elapsed += tick
      traffic.step(tick, elapsed, car)
      car.step(tick, input)
      impact = Math.max(impact, resolveContacts(car, city.blockers, traffic.cars))
      accumulator -= tick
    }
    traffic.draw(car)
    shake = Math.max(shake * Math.exp(-8 * dt), Math.min(.17, impact * .006))
    sound?.(audible, car, input.gas, impact)
    vehicle.position.set(car.x, 0, car.z)
    vehicle.rotation.set(car.pitch, -car.heading, car.roll, 'YXZ')
    models[index].animate(car.steer, car.spin, input.brake || input.handbrake, car.gear < 0)
    effects(car)
    drawHud(car, traffic.cars)
  }

  function frameCamera(dt) {
    const garage = mode === 'garage'
    const narrow = innerWidth <= 590
    vehicle.visible = garage || view !== 2
    camera.clearViewOffset()
    if (garage) {
      // Stable showroom angle, independent of where the car stopped.
      vehicle.position.set(2.35, 0, 46)
      vehicle.rotation.set(0, -.85, 0)
      const distance = narrow ? 7.85 / camera.aspect : Math.max(6.25, 12.8 / camera.aspect)
      camera.position.set(2.35, .72 + distance * .175, 46 + distance)
      camera.lookAt(2.35, .72, 46)
      camera.fov = 41
      camera.setViewOffset(innerWidth, innerHeight, narrow ? 0 : -.18 * innerWidth, narrow ? .20 * innerHeight : 0, innerWidth, innerHeight)
      effects({ x: 2.35, z: 46, heading: .85, slip: 0 })
      return
    }
    angle += (car.heading - angle) * (1 - Math.exp(-10 * dt))
    if (view === 2) angle = car.heading
    const wide = view === 1
    const speed = Math.min(1, Math.abs(car.speed) / 54)
    let distance = view === 2 ? -1.7 : (wide ? 9.3 : 6.45) + (narrow ? 1.65 : 0)
    const y = view === 2 ? 1 : (wide ? 4.35 : 2.45) + (narrow ? .5 : 0)
    const sx = Math.sin(angle), cz = Math.cos(angle)
    // Lift the chase camera over the player when backing against a building.
    const desired = distance
    for (const o of city.blockers) {
      if (o.w < 10 || Math.abs(car.x - o.x) > 30 || Math.abs(car.z - o.z) > 30) continue
      for (let r = .5; r <= distance; r += .25) {
        if (Math.abs(car.x - sx * r - o.x) < o.w + .8 && Math.abs(car.z + cz * r - o.z) < o.d + .8) {
          distance = r - .5
          break
        }
      }
    }
    const lift = (desired - distance) * .7
    const pitch = view === 2 ? .068 : wide ? .285 : .155
    const focus = Math.max(0, y / Math.tan(pitch) - desired)
    camera.position.set(car.x - sx * distance, y + lift + shake * (Math.random() - .5), car.z + cz * distance)
    camera.rotation.set(lift ? -Math.atan2(y + lift, distance + focus * distance / desired) : -pitch, -angle, -car.roll * .23, 'YXZ')
    camera.fov = (narrow ? 65 : 54) + speed * 10
    if (narrow) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .085, innerWidth, innerHeight)
    camera.updateProjectionMatrix()
  }
  let last = performance.now()
  function render(now) {
    const dt = Math.min(.2, Math.max(0, (now - last) / 1000))
    last = now
    requestAnimationFrame(render)
    if (!dirty && mode !== 'drive') return
    dirty = false
    // Keep the HTML instruments sharp while scaling only the 3D buffer on
    // devices that can't keep up with a full-resolution moving scene.
    if (mode === 'drive' && dt > .045 && (Math.abs(car.speed) > 1 || keys.size)) {
      if (++slowFrames >= 3 && resolution > .5) {
        resolution = dt > .14 ? .5 : Math.max(.5, resolution * .8)
        slowFrames = 0
        resize()
      }
    } else slowFrames = 0
    if (resolution < 1 && (mode === 'garage' || (!keys.size && Math.abs(car.speed) < .1))) {
      resolution = 1
      resize()
    }
    if (mode === 'drive') simulate(dt)
    frameCamera(dt)
    city.update(camera, elapsed)
    renderer.render(scene, camera)
    $('loading').hidden = true
  }
  requestAnimationFrame(render)
}

try {
  start()
} catch (error) {
  $('loading').querySelector('p').textContent = 'Unable to start. Check that WebGL 2 and hardware acceleration are enabled.'
  console.error(error)
}
