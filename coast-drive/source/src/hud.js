import { streets, avenues } from './city.js'

export const $ = id => document.getElementById(id)
const map = $('map').getContext('2d')
const tach = $('tach').getContext('2d')
const tau = 2 * Math.PI

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fill()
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
  map.fillStyle = '#16637a'
  map.fillRect(-500, -500, 1000, 1000)
  map.fillStyle = '#75828d'
  map.fillRect(-322, -322, 644, 644)
  for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) {
    const x = i * 104, z = j * 104
    map.fillStyle = (i * 5 + j + 4) % 9 === 0 ? '#285848' : '#202c38'
    map.beginPath()
    map.roundRect(x + 9, z + 9, 86, 86, 5)
    map.fill()
    map.fillStyle = '#ffffff0e'
    for (const dx of [13, 54]) for (const dz of [13, 54]) map.fillRect(x + dx, z + dz, 37, 37)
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
  map.strokeStyle = '#ffffffbd'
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

export function drawHud(car, traffic) {
  document.body.classList.toggle('moving', Math.abs(car.speed) > 2)
  radar(car, traffic)
  dial(car)
}
