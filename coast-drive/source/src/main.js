import './style.css'
import {loadSurfaces} from './surfaces.js'
import {valley} from './alpine/world.js'
import {veloce} from './alpine/veloce.js'
import {edge,route,nearest,Laps,roadHeight as mountain} from './alpine/route.js'
import * as T from 'three'
import { createIcons, createElement, Volume2, VolumeX, CarFront, Camera, Maximize, Pause, MapPin, Wrench,
  ChevronLeft, ChevronRight, RotateCcw, Play, X, ArrowRight } from 'lucide'
import { buildCity } from './city.js'
import { Car, specs } from './physics.js'
import { makeCar } from './cars.js'
import { createTraffic } from './traffic.js'
import { resolveContacts, spawn } from './collisions.js'
import { groundEffects } from './effects.js'
import { engine } from './audio.js'
import { ChaseCamera } from './camera.js'
import { roadHeight, buildRises } from './terrain.js'
import { vehicleLights } from './lighting.js'
import { $, notify, drawHud } from './hud.js'

createIcons({ icons: { Volume2, Wrench, CarFront, Camera, Maximize, Pause, MapPin, ChevronLeft, ChevronRight, RotateCcw, Play, X, ArrowRight } })

function start() {
  const renderer = new T.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance' })
  let scene, city, lights, trafficGroup, traffic, effects, alpine, laps, surface, models
  const worlds = new Map()
  const camera = new T.PerspectiveCamera(54, 1, .08, 750)
  const chase = new ChaseCamera()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const vehicle = new T.Group()
  const display = { x: 2.35, z: 46, y: 0, heading: .85, slip: 0, grounded: true,
    speed: 0, vx: 0, vz: 0, steer: 0, pitch: 0, roll: 0, braking: false }

  let car, index = 0, selected = 0, mode = 'tracks', view = 0
  let elapsed = 0, accumulator = 0, sound, audible = true
  let drag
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

  function loadTrack(name){
    alpine = name === 'village'
    surface = alpine ? mountain : roadHeight
    camera.far = alpine ? 4500 : 750
    camera.updateProjectionMatrix()
    renderer.toneMapping = alpine ? T.ACESFilmicToneMapping : T.NoToneMapping
    renderer.toneMappingExposure = alpine ? 1.04 : 1
    renderer.shadowMap.enabled = alpine
    if(!worlds.has(name)){
      const scene=new T.Scene()
      const trafficGroup=new T.Group()
      scene.add(trafficGroup)
      let city, lights, effects
      if(alpine){
        const mountainWorld=valley(scene, renderer)
        city={blockers:mountainWorld.blockers,update:()=>{}}
        lights=mountainWorld.update
        effects=()=>{}
      }else{
        city=buildCity(scene,renderer)
        buildRises(scene)
        lights=vehicleLights(scene)
        effects=groundEffects(scene)
      }
      worlds.set(name,{scene,city,lights,effects,trafficGroup,
        traffic:createTraffic(trafficGroup,alpine), models:[]})
    }
    ;({scene,city,lights,effects,trafficGroup,traffic,models}=worlds.get(name))
    scene.add(vehicle)
    display.x=alpine?236:2.35
    display.z=alpine?54:46
    $('best').textContent=''
    $('trackName').textContent=alpine?'GLACIER VALLEY':'NEON CITY'
    $('game').ariaLabel=alpine?'Glacier Valley circuit':'Neon City streets'
    view=elapsed=0
    reset()
    changeMode('drive')
  }

  function setModel(i) {
    if(alpine && i===0 && !models[i]){
      const custom=veloce()
      const parked=new Car()
      models[i]={group:custom.root,paint:custom.paint,animate(steer,spin,braking,reverse,state){
        custom.update(state||parked,braking)
        // The shared vehicle parent owns world transforms.
        custom.root.position.set(0,0,0)
        custom.root.rotation.set(0,0,0)
      }}
    }
    if(!models[i]){
      models[i]=makeCar(i)
      models[i].group.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=o.receiveShadow=true})
    }
    vehicle.clear()
    vehicle.add(models[i].group)
    selected = i
  }
  function reset() {
    car = new Car(index)
    laps=alpine?new Laps():null
    if(alpine){
      traffic.reset()
      ;[car.x,car.y,car.z]=route(0,3.45)
      const p=nearest(car.x,car.z)
      car.heading=Math.atan2(p.nz,p.nx)
    }else{
      spawn(car, traffic.cars)
      car.y = roadHeight(car.x, car.z)
    }
    setModel(index)
    chase.reset()
    chase.angle=car.heading
    accumulator = 0
  }
  let previousMode
  function tracks(){
    if(!scene||mode==='tracks')return
    previousMode=mode
    changeMode('tracks')
    $('dismiss').hidden=false
    $(alpine?'village':'neon').focus()
  }
  function dismiss(){
    if(!scene)return
    $('chooser').hidden=true
    changeMode(previousMode)
  }
  $('tracks').onclick=$('pauseTracks').onclick=tracks
  $('dismiss').onclick=dismiss
  for(const id of ['village','neon'])$(id).onclick=()=>{
    if(scene&&alpine===(id==='village'))return changeMode('drive')
    $('chooser').hidden=true
    $('loading').hidden=false
    $('loading').querySelector('p').textContent=id==='village'?'Loading Glacier Valley…':'Loading Neon City…'
    requestAnimationFrame(()=>requestAnimationFrame(async()=>{
      try{ await loadSurfaces(id==='village'); loadTrack(id) }
      catch(error){
        $('loading').querySelector('p').textContent='Could not load the track. Reload to try again.'
        console.error(error)
      }
    }))
  }
  for(const b of document.querySelectorAll('[data-color]')){
    b.onclick=()=>{
      models[0].paint.color.set(b.dataset.color)
      for(const swatch of $('paints').children)swatch.setAttribute('aria-pressed',String(swatch===b))
      dirty=true
    }
  }

  function clearInput() {
    keys.clear()
    drag = null
    document.querySelectorAll('.held').forEach(b => b.classList.remove('held'))
  }
  function changeMode(next) {
    mode = next
    $('chooser').hidden=mode!=='tracks'
    $('village').setAttribute('aria-current',String(alpine))
    $('neon').setAttribute('aria-current',String(!alpine))
    dirty = true
    trafficGroup.visible = mode !== 'garage'
    clearInput()
    $('menu').hidden = mode !== 'paused'
    $('selection').hidden = mode !== 'garage'
    $('hud').hidden = mode !== 'drive'
    $('motion').hidden = mode !== 'drive'
    document.querySelector('header').hidden = mode !== 'drive'
    $('notice').style.opacity = 0
    if (mode !== 'drive') sound?.update(false, car)
    if (mode === 'garage') {
      display.heading = .85
      preview(index)
    } else setModel(index)
  }
  function preview(i) {
    dirty = true
    setModel(i)
    $('paints').hidden=!(alpine&&i===0)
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
  // Some browsers allow audio only on touch release. Keep the context
  // gesture-bound and reusable across interrupted mobile audio sessions.
  function soundUnavailable() {
    audible = false
    $('audio').disabled = true
    $('audio').replaceChildren(createElement(VolumeX))
    $('audio').setAttribute('aria-pressed', 'false')
    notify('Sound unavailable in this browser')
  }
  function unlockSound() {
    if (!audible || $('audio').disabled) return
    try {
      sound ??= engine()
      sound.resume()?.catch(soundUnavailable)
    } catch {
      soundUnavailable()
    }
  }
  for (const type of ['keydown', 'pointerdown', 'pointerup']) {
    addEventListener(type, e => {
      if (!e.repeat && e.target.closest?.('button') !== $('audio')) unlockSound()
    }, true)
  }
  $('audio').onclick = () => {
    audible = !audible
    if (audible) unlockSound()
    else sound?.update(false, car)
    if ($('audio').disabled) return
    $('audio').replaceChildren(createElement(audible ? Volume2 : VolumeX))
    $('audio').setAttribute('aria-pressed', String(audible))
    notify(audible ? 'Sound on' : 'Sound off')
  }
  $('camera').onclick = () => {
    view = (view + 1) % cameras.length
    notify(cameras[view])
  }
  $('repair').onclick = () => {
    car.repair()
    notify('Car repaired')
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
  const shortcuts = { KeyC: 'camera', KeyV: 'audio', KeyM: 'gear', KeyF: 'fullscreen', KeyH: 'repair' }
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
    if(mode==='tracks'){
      if(e.code==='Escape')dismiss()
      if(e.code==='ArrowLeft')$('neon').focus()
      if(e.code==='ArrowRight')$('village').focus()
      return
    }
    if(e.code==='KeyT'&&!e.repeat){tracks();return}
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return
    if (!e.repeat) press(e.code)
  })
  addEventListener('keyup', e => keys.delete(e.code))
  // Capture only the pointer that started the orbit. A second finger can
  // continue to hold a pedal or steer while the camera is moving.
  for (const surface of [$('game'), $('selection')]) {
    surface.onpointerdown = e => {
      if (drag || e.button !== 0 || e.target !== surface) return
      surface.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    surface.onpointermove = e => {
      if (drag?.id !== e.pointerId) return
      const dx = (e.clientX - drag.x) / innerWidth
      const dy = (e.clientY - drag.y) / innerHeight
      if (mode === 'garage') display.heading -= dx * Math.PI * 2
      else chase.drag(dx, dy)
      dirty = true
      drag.x = e.clientX
      drag.y = e.clientY
    }
    surface.onlostpointercapture = e => {
      if (drag?.id === e.pointerId) drag = null
    }
  }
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
    let impact = 0, landing = 0, strongestHit = null
    accumulator += dt
    const tick = 1 / 120
    while (accumulator >= tick) {
      elapsed += tick
      traffic.step(tick, elapsed, car)
      car.step(tick, input, surface)
      landing = Math.max(landing, car.landing)
      const hit = resolveContacts(car, city.blockers, traffic.cars,!alpine)
      if(alpine)laps.tick(edge(car).l,tick)
      if (hit > impact) {
        strongestHit = car.lastHit
        impact = hit
      }
      accumulator -= tick
    }
    // A lighter scrape a few simulation ticks later should not move the
    // impact burst to the other side of the car. Panel history is separate.
    if (strongestHit) car.lastHit = strongestHit
    traffic.draw(car)
    sound?.update(audible, car, input, impact, traffic.cars, dt, landing)
    vehicle.position.set(car.x, car.y, car.z)
    vehicle.rotation.set(car.pitch, -car.heading, car.roll, 'YXZ')
    car.braking = !!(input.handbrake || (car.gear < 0 ? input.gas : input.brake))
    models[index].animate(car.steer, car.spin, car.braking, car.gear < 0, car)
    effects(car, dt, impact, landing)
    drawHud(car, traffic.cars, dt, impact, landing,laps)
    vehicle.visible = view !== 2
    chase.update(camera, car, city.blockers, view, dt, !!drag, impact, landing, reduced.matches,surface)
  }

  function showroom(dt) {
    const narrow = innerWidth <= 590
    if (!drag && !reduced.matches) display.heading += .19 * dt
    vehicle.visible = true
    vehicle.position.copy(display)
    vehicle.rotation.set(0, -display.heading, 0)
    models[selected].animate(0, 0, false, false)
    const distance = narrow ? 7.4 / camera.aspect : Math.max(6.25, 12.8 / camera.aspect)
    camera.position.set(display.x, .72 + distance * .175, display.z + distance)
    camera.lookAt(display.x, .72, display.z)
    camera.fov = 41
    camera.setViewOffset(innerWidth, innerHeight, narrow ? 0 : -.18 * innerWidth, narrow ? .20 * innerHeight : 0, innerWidth, innerHeight)
    effects(display, dt, 0, 0)
  }
  let last = performance.now()
  function render(now) {
    const dt = Math.min(.2, Math.max(0, (now - last) / 1000))
    last = now
    requestAnimationFrame(render)
    if(mode==='tracks')return
    if (!dirty && (mode === 'paused' || (mode === 'garage' && reduced.matches))) return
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
    if (mode === 'garage') showroom(dt)
    else {
      if (camera.view?.enabled) camera.clearViewOffset()
      if (mode === 'drive') simulate(dt)
    }
    const displayCar = mode === 'garage' ? display : car
    lights(displayCar)
    city.update(camera, elapsed, displayCar, mode === 'garage' ? [] : traffic.cars)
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
