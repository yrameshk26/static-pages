import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { trafficGeometry } from '../src/traffic-model.js'
import { createTraffic } from '../src/traffic.js'

test('street models have finite geometry, sensible proportions and bounded detail', () => {
  let hatch, sedan, van
  for(const model of ['sedan','hatch','taxi','van'])for(const near of [false,true]){
    const g=trafficGeometry(model,near)
    let triangles=0
    for(const x of ['body','trim','panes','lamps','wheel','brakes']){
      if(g[x]==null){assert.equal(near,false);continue}
      const geo=g[x]
      assert.ok(geo.attributes.position.array.every(Number.isFinite), model+' '+x)
      assert.ok(geo.attributes.normal.array.every(Number.isFinite), model+' '+x)
      assert.equal(geo.attributes.color.count,geo.attributes.position.count)
      triangles+=(geo.index?.count ?? geo.attributes.position.count)/3*(x==='wheel'?4:1)
    }
    assert.ok(triangles<(near?6400:1050),model+' triangle budget')
    g.body.computeBoundingBox()
    const b=g.body.boundingBox
    if(near){
      assert.equal(g.tires.length,4)
      assert.equal(g.tires.filter(p=>p.x<0).length,2)
      assert.equal(g.tires.filter(p=>p.z<0).length,2)
      assert.ok(g.tires.every(p=>p.y===.35 && Math.abs(p.z)<b.max.z))
      if(model==='hatch')hatch=b
      if(model==='sedan')sedan=b
      if(model==='van')van=b
    }
  }
  assert.ok(hatch.max.z<sedan.max.z && van.max.z>sedan.max.z)
  assert.ok(van.max.y>hatch.max.y && hatch.max.y>sedan.max.y)
})

test('both tracks keep traffic counts and update bounded wheel instance transforms', () => {
  for(const alpine of [false,true]){
    const scene=new T.Group()
    const flow=createTraffic(scene,alpine)
    assert.equal(flow.cars.length,alpine?96:252)
    const car=flow.cars[0]
    const player={x:car.x+1,z:car.z+1,vx:0,vz:0}
    flow.draw(player)
    const wheels=scene.children.filter(m=>m.instanceMatrix.count===252*4 && m.count>0)
    assert.ok(wheels.length>0)
    const before=new T.Matrix4()
    wheels[0].getMatrixAt(0,before)
    assert.ok(before.elements.every(Number.isFinite) && before.determinant()>.999)
    flow.step(1/120,6,{x:9999,z:9999,vx:0,vz:0})
    assert.ok(car.spin>0)
    flow.draw(player)
    const after=new T.Matrix4()
    wheels[0].getMatrixAt(0,after)
    assert.ok(!before.equals(after))
    assert.ok(after.determinant()>.999)
    assert.ok(scene.children.every(m=>m.count<=m.instanceMatrix.count))
  }
})
