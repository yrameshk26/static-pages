import assert from 'node:assert/strict'
import test from 'node:test'
import { Car } from '../src/physics.js'
import { resolveContacts } from '../src/collisions.js'
import { veloce } from '../src/alpine/veloce.js'
import * as T from 'three'

test('real collision records front or rear contact rather than a global dent', () => {
  for (const [z, v, zone] of [[-2, -27, 'front'], [2, 27, 'rear']]) {
    const car = new Car()
    car.vz = v
    const force = resolveContacts(car, [{ x: 0, z, w: 4, d: .15 }], [], false)
    assert.ok(force > 20)
    assert.equal(car.damageMarks[zone].filter(Boolean).length, 1)
    const other = zone === 'front' ? 'rear' : 'front'
    assert.equal(car.damageMarks[other].filter(Boolean).length, 0)
    assert.equal(car.damage.left + car.damage.right, 0)
  }
})

test('two hits on one side retain both contact locations before the next frame', () => {
  const car = new Car()
  car.hit(1,-1.64,28)
  car.hit(1,1.65,29)
  assert.equal(car.damageMarks.right.filter(Boolean).length,2)
  assert.equal(car.damageMarks.left.length,0)
  assert.ok(car.damageMarks.right[0].at < -1)
  assert.ok(car.damageMarks.right[2].at > 1)
  assert.ok(car.damageRevision >= 2)
  const before = car.damageMarks
  car.repair()
  assert.notEqual(car.damageMarks,before)
  assert.equal(car.damage.total,0)
})

test('Glacier Valley Veloce deforms and cracks only on hard impact, then fully repairs', () => {
  const previous = globalThis.document
  const context = new Proxy({}, {get(obj,key){return obj[key] ?? (()=>{})}})
  globalThis.document = {createElement:()=>({getContext:()=>context})}
  try {
    const model = veloce()
    const car = new Car()
    const mesh = model.root.children.find(obj=>obj.isMesh && obj.material===model.paint)
    const glass = model.root.children.find(obj=>obj.isMesh && obj.material.isMeshPhysicalMaterial && obj.material.transparent)
    assert.ok(mesh && glass)
    const pos = mesh.geometry.attributes.position.array
    const pristine = pos.slice()
    model.update(car,false)
    car.hit(0,-2.24,1)
    model.update(car,false)
    assert.deepEqual(pos,pristine)
    car.hit(-.68,-2.23,32)
    model.update(car,false)
    assert.ok(glass.material.emissiveMap instanceof T.CanvasTexture)
    let damagedFront = 0, changedRear = 0
    for(let i=0;i<pos.length;i+=3){
      const displacement = Math.hypot(pos[i]-pristine[i],pos[i+1]-pristine[i+1],pos[i+2]-pristine[i+2])
      if(pristine[i+2] < -1.8) damagedFront=Math.max(displacement,damagedFront)
      if(pristine[i+2] > 1.8 && pristine[i] > .2 && displacement > .00001) changedRear++
    }
    assert.ok(damagedFront > .2)
    assert.equal(changedRear,0)
    model.update(new Car(),false)
    assert.deepEqual(pos,pristine)
    model.update(car,false)
    assert.notDeepEqual(pos,pristine)
    car.repair()
    model.update(car,false)
    assert.deepEqual(pos,pristine)
    assert.equal(glass.material.emissive.getHex(),0)
  } finally {
    if(previous===undefined) delete globalThis.document
    else globalThis.document=previous
  }
})

test('alpine buildings block cars at ground height but not an overflight', () => {
  const building={x:0,z:-2,w:3.5,d:.36,heading:.35,y:-.3,top:5}
  const ground=new Car(), above=new Car()
  ground.vz=above.vz=-18
  above.y=7
  assert.ok(resolveContacts(ground,[building],[],false)>10)
  assert.ok(ground.damage.total>.1)
  assert.equal(resolveContacts(above,[building],[],false),0)
  assert.equal(above.damage.total,0)
})
