import { streets, avenues } from './city.js'
import { rises } from './terrain.js'

export const $ = id => document.getElementById(id)
const map = $('map').getContext('2d')
const tach = $('tach').getContext('2d')
const motion = $('motion').getContext('2d')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const tau = 2 * Math.PI

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fill()
}

import {route,length} from './alpine/route.js'
const loop = new Path2D()
for(let i=0;i<=540;i++){
  const [x,,z]=route(length*i/540)
  loop.lineTo(x*.49,z*.49)
}
function clock(t){
  const ticks=Math.round(t*100)
  return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0')
}
function valleyRadar(car,traffic,laps){
  map.clearRect(0,0,440,440)
  map.save()
  map.translate(220,220)
  circle(map,0,0,211,'#132b39df')
  map.lineWidth=11
  map.strokeStyle='#cbe7e9'
  map.stroke(loop)
  for(const t of traffic)circle(map,t.x*.49,t.z*.49,3,'#547484')
  map.translate(car.x*.49,car.z*.49)
  map.rotate(car.heading)
  map.beginPath()
  map.moveTo(0,-24)
  map.lineTo(17,17)
  map.lineTo(0,10)
  map.lineTo(-17,17)
  map.closePath()
  map.fillStyle='#ff641a'
  map.fill()
  map.strokeStyle='white'
  map.lineWidth=4
  map.stroke()
  map.restore()
  $('street').lastElementChild.textContent='Lap '+(laps.count+1)+' · '+clock(laps.elapsed)
  $('best').textContent=laps.best?'Best '+clock(laps.best):''
}
function radar(car, traffic) {
  map.clearRect(0, 0, 440, 440)
  map.save()
  map.translate(220, 220)
  circle(map, 0, 0, 211, '#213346ee')
  map.clip()
  map.rotate(-car.heading)
  map.save()
  map.scale(1.48, 1.48)
  map.translate(-car.x, -car.z)
  map.fillStyle = '#143449'
  map.fillRect(-500, -500, 1000, 1000)
  map.fillStyle = '#63687e'
  map.fillRect(-322, -322, 644, 644)
  for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) {
    const x = i * 104, z = j * 104
    map.fillStyle = (i * 5 + j + 4) % 9 === 0 ? '#184344' : '#14172b'
    map.beginPath()
    map.roundRect(x + 9, z + 9, 86, 86, 5)
    map.fill()
    map.fillStyle = '#ffffff0e'
    for (const dx of [13, 54]) for (const dz of [13, 54]) map.fillRect(x + dx, z + dz, 37, 37)
  }
  map.strokeStyle = '#77f9fb'
  map.lineWidth = 3.5
  for (const span of rises) {
    map.save()
    map.translate(span.x, span.z)
    if (span.east) map.rotate(Math.PI / 2)
    map.beginPath()
    for (const y of [-3, 4]) {
      map.moveTo(-7, y + 4)
      map.lineTo(0, y - 2)
      map.lineTo(7, y + 4)
    }
    map.stroke()
    map.restore()
  }
  for (const t of traffic) {
    if (Math.abs(t.x - car.x) < 145 && Math.abs(t.z - car.z) < 145) circle(map, t.x, t.z, 2.8, '#ffffffc9')
  }
  map.restore()
  map.translate(0, -181)
  map.rotate(car.heading)
  circle(map, 0, 0, 27, '#0d151e')
  map.fillStyle = '#fff'
  map.textAlign = 'center'
  map.font = 'bold 29px sans-serif'
  map.fillText('N', 0, 10)
  map.restore()
  map.save()
  circle(map, 220, 220, 38, '#ff671c33')
  map.beginPath()
  map.moveTo(220, 186)
  map.lineTo(244, 247)
  map.lineTo(220, 236)
  map.lineTo(196, 247)
  map.closePath()
  map.lineJoin = 'round'
  map.strokeStyle = '#fff'
  map.lineWidth = 5
  map.fillStyle = '#ff671c'
  map.fill()
  map.stroke()
  map.beginPath()
  map.arc(220, 220, 212, 0, tau)
  map.lineWidth = 6
  map.strokeStyle = '#cfddeb77'
  map.stroke()
  map.restore()
  const ix = Math.round(car.x / 104), iz = Math.round(car.z / 104)
  const name = Math.abs(car.x - ix * 104) < Math.abs(car.z - iz * 104) ? streets[ix + 3] : avenues[iz + 3]
  $('street').lastElementChild.textContent = name
}

function dial(car) {
  const start = tau * .377, sweep = tau * .746
  const redline = Math.ceil(car.spec.redline / 1000)
  const revs = car.rpm / (redline * 1000)
  tach.clearRect(0, 0, 580, 580)
  tach.save()
  tach.translate(290, 290)
  const arc = (r, a, b, color, width) => {
    tach.beginPath()
    tach.arc(0, 0, r, start + sweep * a, start + sweep * b)
    tach.strokeStyle = color
    tach.lineWidth = width
    tach.stroke()
  }
  arc(259, 0, 1, '#ffffff45', 12)
  arc(259, .84, 1, '#ff4c32', 12)
  arc(259, 0, revs, '#ff7126', 14)
  tach.font = '700 28px Barlow, sans-serif'
  tach.textAlign = 'center'
  tach.textBaseline = 'middle'
  for (let i = 0; i <= redline * 5; i++) {
    const t = i / (redline * 5), angle = start + sweep * t
    const x = Math.cos(angle), y = Math.sin(angle), big = i % 5 === 0
    tach.strokeStyle = tach.fillStyle = t > .84 ? '#ff5237' : '#fff'
    tach.lineWidth = big ? 6 : 3
    tach.beginPath()
    tach.moveTo(242 * x, 242 * y)
    tach.lineTo((big ? 217 : 230) * x, (big ? 217 : 230) * y)
    tach.stroke()
    if (big) tach.fillText(String(i / 5), 191 * x, 191 * y)
  }
  tach.rotate(start + sweep * revs)
  tach.fillStyle = '#ff7326'
  tach.beginPath()
  tach.moveTo(144, 0)
  tach.lineTo(273, -9)
  tach.lineTo(273, 9)
  tach.fill()
  tach.restore()
  $('speed').textContent = Math.round(Math.hypot(car.vx, car.vz) * 3.6)
  $('gear').firstElementChild.textContent = car.gear < 0 ? 'R' : car.gear
  $('gear').lastElementChild.textContent = car.automatic ? 'AUTO' : 'MAN'
}

let timeout
export function notify(text) {
  $('notice').textContent = text
  $('notice').style.opacity = 1
  clearTimeout(timeout)
  timeout = setTimeout(() => { $('notice').style.opacity = 0 }, 1300)
}

const zones = ['front', 'rear', 'left', 'right']
let lastDamage = {}
function condition(damage) {
  if (lastDamage.total === damage.total && zones.every(zone => lastDamage[zone] === damage[zone])) return
  lastDamage = { ...damage }
  const amount = Math.ceil(damage.total * 100)
  $('damage').textContent = `${amount}%`
  $('repair').disabled = amount === 0
  $('repair').setAttribute('aria-label', `${amount}% damage. Repair car`)
  for (const zone of zones) {
    const value = damage[zone]
    $(zone).style.fill = value > 0 ? `hsl(${48 * (1 - value)}, 100%, 59%)` : '#d9e4ec'
  }
}

let air = 0, linger = 0
function telemetry(car, dt) {
  const el = $('stunt')
  const speed = Math.hypot(car.vx, car.vz)
  const drift = Math.atan2(Math.abs(car.vx * Math.cos(car.heading) + car.vz * Math.sin(car.heading)), Math.abs(car.speed))
  air = car.grounded ? 0 : air + dt
  if (air > .12 || (car.grounded && car.slip > .35 && drift > .19 && speed > 6)) {
    el.firstElementChild.textContent = air ? 'AIR TIME' : 'DRIFT'
    el.lastElementChild.textContent = air ? air.toFixed(1) + ' s' : Math.round(drift * 180 / Math.PI) + '°'
    linger = .55
  } else linger -= dt
  el.hidden = linger <= 0
}

// Faint tapered streaks live on a small, transparent layer rather than
// sampling or blurring the full WebGL framebuffer on phones.
let phase = 0, flash = 0, painted = false
function speedLines(car, dt, impact, landing) {
  const speed = Math.hypot(car.vx, car.vz)
  const intensity = Math.min(1, Math.max(0, (speed - 29) / 34))
  flash = Math.max(flash * Math.exp(-10 * dt), Math.min(.6, (Math.max(impact, landing) - 4) / 43))
  const { canvas } = motion
  if (painted) motion.clearRect(0, 0, canvas.width, canvas.height)
  painted = !reduced.matches && (intensity > 0 || flash > .015)
  if (!painted) return
  const w = Math.round(innerWidth / 2), h = Math.round(innerHeight / 2)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  motion.save()
  motion.translate(w * .5, h * .43)
  motion.scale(w * .5, h * .57)
  if (flash > .015) {
    const tint = motion.createRadialGradient(0, 0, .45, 0, 0, 1.22)
    tint.addColorStop(0, 'transparent')
    tint.addColorStop(1, `rgba(255,71,21,${flash})`)
    motion.fillStyle = tint
    motion.fillRect(-1, -1, 2, 2)
  }
  phase += dt * speed * .038
  motion.beginPath()
  for (let i = 0; i < 76 && intensity; i++) {
    const a = i * 2.4, x = Math.cos(a), y = Math.sin(a)
    const r = .79 + ((i * .577 + phase) % 1) * .75
    const length = intensity * .28
    motion.moveTo(x * r, y * r)
    motion.lineTo(x * (r + length), y * (r + length))
    motion.lineTo(x * (r + length) - y * .006, y * (r + length) + x * .006)
  }
  motion.fillStyle = `rgba(222,242,255,${.28 * intensity})`
  motion.fill()
  motion.restore()
}

export function drawHud(car, traffic, dt, impact, landing, laps) {
  document.body.classList.toggle('moving', Math.abs(car.speed) > 2)
  condition(car.damage)
  telemetry(car, dt)
  speedLines(car, dt, impact, landing)
  if(laps)valleyRadar(car,traffic,laps)
  else radar(car, traffic)
  dial(car)
}
