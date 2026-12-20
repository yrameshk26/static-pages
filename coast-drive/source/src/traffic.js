import {villageTraffic,advanceVillage} from './alpine/traffic.js'
import {roadHeight as alpineHeight} from './alpine/route.js'
import * as T from 'three';
import { trafficGeometry } from './traffic-model.js';
import { roadHeight } from './terrain.js';

const block = 104, edge = 3 * block, halfCycle = 16;
const phase = (time, ns) => (time + (ns ? 0 : halfCycle)) % (2 * halfCycle);

export function signal(elapsed, northSouth) {
  const t = phase(elapsed, northSouth);
  // Leave both directions red for 1.5 seconds to clear the intersection.
  return t < 12 ? 'green' : t < 14.5 ? 'yellow' : 'red';
}

// Near and far vehicles share the same body proportions. Preserve
// instancing for each material so a busy road does not need per-car draw calls.
function vehicle(type, batch, glow, near) {
  const g = trafficGeometry(type,near)
  const body = batch(g.body,near ? new T.MeshStandardMaterial({
    vertexColors:true,metalness:.32,roughness:.32,side:T.DoubleSide,
  }) : new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  const windows = batch(g.panes,near ? new T.MeshStandardMaterial({
    vertexColors:true,metalness:.27,roughness:.17,envMapIntensity:.95,side:T.DoubleSide,
  }) : new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  const trim = batch(g.trim)
  const wheels = near ? batch(g.wheel,new T.MeshStandardMaterial({
    vertexColors:true,metalness:.26,roughness:.57,side:T.DoubleSide,
  }),252*4) : null
  const brakes = near ? batch(g.brakes,new T.MeshBasicMaterial({
    vertexColors:true,toneMapped:false
  })) : null
  const lamps = batch(g.lamps,glow)
  if(near){
    body.castShadow=true
    body.receiveShadow=true
    trim.receiveShadow=true
  }
  return {body,windows,trim,wheels,brakes,lamps,tires:g.tires}
}

function lampGlow() {
  const pixels = new Uint8Array(64 * 32 * 4);
  for (let i = 0; i < 64 * 32; i++) {
    const x = (i % 64 - 31.5) / 32, y = ((i >> 6) - 15.5) / 16;
    const core = Math.abs(x) < .17 && Math.abs(y) < .1;
    const falloff = Math.max(0, 1 - Math.hypot(x, y));
    pixels.set([255, 255, 255, core ? 112 : 82 * falloff ** 3], i * 4);
  }
  const map = new T.DataTexture(pixels, 64, 32);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({ map, vertexColors: true, blending: T.AdditiveBlending,
    transparent: true, depthWrite: false });
}

function contactShadow() {
  const pixels = new Uint8Array(32 * 64 * 4);
  for (let i = 0; i < 32 * 64; i++) {
    const x = Math.abs(i % 32 - 15.5), z = Math.abs((i >> 5) - 31.5);
    const edge = Math.hypot(Math.max(0, x - 7), Math.max(0, z - 22));
    pixels[i*4 + 3] = 132 * Math.max(0, 1 - edge/9);
  }
  const map = new T.DataTexture(pixels, 32, 64);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

// Each lane and its return lane form a racetrack with concentric semicircles at the coast.
function place(c) {
  const turn = Math.max(0, c.q - edge) / c.offset;
  const along = c.dir * (Math.min(c.q, edge) + c.offset * Math.sin(turn));
  const across = c.road + c.offset * (c.ns ? -c.dir : c.dir) * Math.cos(turn);
  c.x = c.ns ? across : along;
  c.z = c.ns ? along : across;
  c.y = roadHeight(c.x, c.z);
  c.heading = (c.ns ? (c.dir === -1 ? 0 : Math.PI) : c.dir * Math.PI/2) - turn;
  c.vx = c.speed * Math.sin(c.heading);
  c.vz = -c.speed * Math.cos(c.heading);
}

function advance(c, leader, dt, time, player) {
  const stop = Math.ceil((c.q + 15)/block) * block - 15;
  const line = stop - c.q + (stop > edge ? Math.PI * c.offset : 0);
  let gap = leader.q - c.q + (leader.dir !== c.dir ? c.span : 0);
  if (gap < 0) gap += 2 * c.span;
  gap -= 6.5;
  let aheadSpeed = leader.speed;
  const dx = player.x - c.x, dz = player.z - c.z;
  const sin = Math.sin(c.heading), cos = Math.cos(c.heading);
  const lateral = dx * cos + dz * sin, along = dx * sin - dz * cos;
  if (Math.abs(lateral) < 2.65 && along > 0 && along - 7 < gap) {
    gap = along - 7;
    aheadSpeed = Math.max(0, player.vx * sin - player.vz * cos);
  }
  // On yellow, only proceed if already too close to brake and able to clear the line.
  const t = phase(time, c.ns);
  const committed = stop < edge - 15 && line < c.speed ** 2 / 10 && line < c.speed * (14.5 - t - .1);
  if ((t >= 12 && !committed) || (aheadSpeed < 2 && gap < line + 28)) {
    if (line < gap) {
      gap = line;
      aheadSpeed = 0;
    }
  }
  const room = Math.max(0, gap);
  const safeSpeed = Math.sqrt(aheadSpeed ** 2 + 9 * room);
  const cornerSpeed = Math.sqrt(10 * c.offset + 9 * Math.max(0, edge - c.q));
  c.speed = Math.min(c.cruise, c.speed + 3.4 * dt, safeSpeed, cornerSpeed, room / dt);
  c.q += c.speed * dt;
  if (c.q >= c.span - edge) {
    c.q -= c.span;
    c.dir *= -1;
  }
  place(c);
}

export function createTraffic(scene, alpine=false) {
  const cars = [], batches = [];
  const material = new T.MeshLambertMaterial({ vertexColors: true,side:T.DoubleSide });
  function batch(geometry, mat = material, capacity=252) {
    const mesh = new T.InstancedMesh(geometry, mat, capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    batches.push(mesh);
    scene.add(mesh);
    return mesh;
  }
  const glow = lampGlow();
  const models = ['sedan', 'hatch', 'taxi', 'van'].map(type => vehicle(type, batch, glow));
  const nearby = ['sedan','hatch','taxi','van'].map(type=>vehicle(type,batch,glow,true))
  const shadows = batch(new T.PlaneGeometry(3.25, 5.95).rotateX(-Math.PI/2).translate(0, .045, 0), contactShadow());
  const palette = [0x963636, 0x45628b, 0xe1e0d9, 0x243649, 0x45685c, 0x90969b, 0x593b49, 0x373a40, 0x95928b];
  let seed = 473;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  if(alpine) {
    for(const c of villageTraffic()){
      c.model=[0,1,3,0,1,2,0][Math.floor(random()*7)]
      c.color=new T.Color(c.model===2 ? 0xffb400 : palette[Math.floor(random()*palette.length)])
      cars.push(c)
    }
  } else for (let road = -3; road <= 3; road++) for (const ns of [true, false]) {
    for (const offset of [2.35, 6.85]) {
      const row = [];
      const span = 2 * edge + Math.PI * offset;
      const inner = offset === 2.35;
      for (const dir of [-1, 1]) {
        const intro = ns && road === 0;
        const slots = intro ? [-3, -2, 1, 2] : [-3, -2, -1, 0, 1, 2];
        for (let i = 0; i < (inner ? 5 : 4); i++) {
          let q, model;
          if (intro && i === 0) {
            q = dir === -1 ? (inner ? 35 : -30) : (inner ? 22 : 0);
            model = dir === -1 ? (inner ? 1 : 2) : (inner ? 0 : 3);
          } else {
            const slot = slots.splice(Math.floor(random() * slots.length), 1)[0];
            q = slot * block + 24 + random() * 56;
            model = [0, 0, 0, 1, 1, 2, 3][Math.floor(random() * 7)];
          }
          const cruise = 10 + random() * 5;
          const color = new T.Color(model === 2 ? 0xffb400 : palette[Math.floor(random() * palette.length)]);
          row.push({ ns, dir, road: road * block, offset, span, q, cruise, speed: cruise, model, color });
        }
      }
      row.sort((a, b) => a.dir - b.dir || a.q - b.q);
      const first = cars.length;
      for (const [i, car] of row.entries()) {
        car.next = first + (i + 1) % row.length;
        place(car);
        cars.push(car);
      }
    }
  }

  const matrix = new T.Matrix4(), rotation = new T.Euler(0, 0, 0, 'YXZ');
  const localWheel = new T.Matrix4(), wheelMatrix = new T.Matrix4(), mirror = new T.Matrix4().makeRotationY(Math.PI);
  const tail = new T.Color(0xa11b25), stop = new T.Color(0xff423d), brakeColor = new T.Color();
  const tau = 2*Math.PI;
  function roll(c,dt){
    c.spin = ((c.spin ?? 0) + c.speed*dt/.35) % tau
    const slowing = (c.lastVisualSpeed ?? c.speed) - c.speed > 1.2*dt
    c.braking = Math.max(slowing ? 1 : 0,(c.braking ?? 0) - dt*3)
    c.lastVisualSpeed = c.speed
  }
  function step(dt, elapsed, player) {
    if(alpine) advanceVillage(cars,dt,player)
    else for (const car of cars) advance(car, cars[car.next], dt, elapsed, player)
    for (const car of cars) roll(car,dt)

  }
  function draw(player) {
    for (const mesh of batches) mesh.count = 0;
    for (const car of cars) {
      const distance = (car.x-player.x)**2+(car.z-player.z)**2
      if (distance > 190 ** 2) continue;
      const near=distance<48**2
      const {body,trim,lamps,windows,wheels,brakes,tires}=(near?nearby:models)[car.model];
      const dx = Math.sin(car.heading), dz = -Math.cos(car.heading);
      const height = (u, v) => (alpine?alpineHeight:roadHeight)(car.x + u * dx - v * dz, car.z + u * dz + v * dx);
      rotation.set(Math.atan2(height(1.4, 0) - height(-1.4, 0), 2.8), -car.heading,
        Math.atan2(height(0, .8) - height(0, -.8), 1.6));
      matrix.makeRotationFromEuler(rotation).setPosition(car.x, car.y, car.z);
      body.setColorAt(body.count, car.color);
      body.setMatrixAt(body.count++, matrix);
      windows.setMatrixAt(windows.count++,matrix)
      trim.setMatrixAt(trim.count++, matrix);
      if(wheels){
        for(const p of tires){
          localWheel.makeRotationX(-(car.spin ?? 0))
          if(p.x<0)localWheel.multiply(mirror)
          localWheel.setPosition(p)
          wheelMatrix.multiplyMatrices(matrix,localWheel)
          wheels.setMatrixAt(wheels.count++,wheelMatrix)
        }
        brakeColor.copy(tail).lerp(stop,car.braking ?? 0)
        brakes.setColorAt(brakes.count,brakeColor)
        brakes.setMatrixAt(brakes.count++,matrix)
      }
      if(!alpine) lamps.setMatrixAt(lamps.count++, matrix);
      shadows.setMatrixAt(shadows.count++, matrix);
    }
    for (const mesh of batches) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  function reset(){
    if(!alpine)return
    villageTraffic().forEach((c,i)=>Object.assign(cars[i],c,{spin:0,braking:0,lastVisualSpeed:c.speed}))
  }
  return { step, draw, cars, reset };
}
