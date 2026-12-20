import {villageTraffic,advanceVillage} from './alpine/traffic.js'
import {roadHeight as alpineHeight} from './alpine/route.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roadHeight } from './terrain.js';

const block = 104, edge = 3 * block, halfCycle = 16;
const phase = (time, ns) => (time + (ns ? 0 : halfCycle)) % (2 * halfCycle);

export function signal(elapsed, northSouth) {
  const t = phase(elapsed, northSouth);
  // Leave both directions red for 1.5 seconds to clear the intersection.
  return t < 12 ? 'green' : t < 14.5 ? 'yellow' : 'red';
}

// Merge paint separately so every instance can have its own colour without tinting trim.
function vehicle(type, batch, glow, close=false) {
  const van = type === 'van', hatch = type === 'hatch', taxi = type === 'taxi';
  const l = van ? 2.58 : hatch ? 1.98 : 2.25, w = van ? 1.01 : .94;
  const belt = van ? 1.04 : .91, roof = van ? 2.12 : hatch ? 1.57 : 1.46;
  const paint = [], trim = [], panes = [], black = 0x101217, glass = 0x172331;
  function add(g, color, x, y, z) {
    if(close&&g.index)g=g.toNonIndexed();
    g.translate(x, y, z);
    const rgb = new T.Color(color ?? 0xffffff);
    const attr = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b);
    g.setAttribute('color', attr);
    (color == null ? paint : close && color===glass ? panes : trim).push(g);
  }
  // Taper each panel towards the roof and rake the windshield more than the rear.
  function box(color, x, y, z, width, height, depth, taper = 1, front = 0, back = 0) {
    const round=close&&Math.min(width,height,depth)>.09
    const g = round?new RoundedBoxGeometry(width,height,depth,1,Math.min(.135,height*.35)):new T.BoxGeometry(width, height, depth), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (close || p.getY(i) > 0) {
        const k=close?p.getY(i)/height+.5:1;
        p.setX(i, p.getX(i) * (1+(taper-1)*k));
        p.setZ(i, p.getZ(i) + k*(p.getZ(i) < 0 ? front : -back));
      }
    }
    if(!round)g.computeVertexNormals();
    add(g, color, x, y, z);
  }
  box(black, 0, .25, 0, 1.78, .17, 2*l - .06);
  box(null, 0, .51, 0, 2*w, .46, 2*l);
  box(null, 0, (.73 + belt)/2, 0, 2*w, belt - .73, 2*l, .94, .2, .09);
  const nose = van ? -1.92 : -1.13, tail = van || hatch ? l - .12 : 1.66;
  const rake = van ? .45 : .78, slope = van || hatch ? .13 : .62;
  const height = roof - belt, center = (nose + tail)/2;
  box(glass, 0, belt + height/2, center, 1.83*w, height, tail - nose, .84, rake, slope);
  box(null, 0, roof, center + (rake - slope)/2, 1.6*w, .1, tail - nose - rake - slope + .1, .93, .08, .08);
  box(black, 0, .49, -l, .96, .23, .04);
  box(0xfff5de, 0, .51, l, .49, .18, .04);
  if(close){
    box(black,0,.255,l,.98,.112,.069)
    box(black,0,.577,-l,1.02,.181,.055)
    for(let j=0;j<4;j++)box(0x59616a,0,.509+j*.042,-l-.031,.85,.012,.015)
    box(black,0,.328,-l,1.45,.132,.066)
    box(0x8592a2,0,.752,l-.035,w*1.71,.025,.126)
    for(const s of [-1,1]){
      // Sloped pillars follow the cabin taper, with a break between side windows.
      for (const [z, lean] of [[nose + .056, rake], [tail - .056, -slope], [van ? -.46 : .26, 0]]) {
        const lower = new T.Vector3(s * .91 * w, belt, z)
        const upper = new T.Vector3(s * .77 * w, roof, z + lean)
        const axis = upper.clone().sub(lower)
        const pillar = new T.BoxGeometry(.082, axis.length(), .092)
        pillar.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), axis.normalize()))
        add(pillar, lean ? null : black, ...lower.lerp(upper,.5).toArray())
      }
      box(black,s*w,.218,0,.05,.096,2*l-2.23)
      box(0x9ba5aa,s*w*.91,belt+.012,0,.048,.024,2.5)
      box(black,s*.74,.44,-l,.35,.066,.036)
      box(0x69030a,s*.62,.62,l-.006,.56,.179,.052)
      box(0xdf2817,s*.65,.599,l+.024,.41,.028,.014)
      for(const z of [-.14,.91])box(0x292f32,s*w*.983,belt-.11,z,.053,.034,.179)
      box(black,s*w*.96,.511,.11,.083,.435,.012)
      add(new T.CylinderGeometry(.048,.048,.09,12).rotateX(Math.PI/2),0x494847,s*.615,.255,l)
    }
  }
  if (taxi) {
    box(black, 0, roof + .14, .2, .68, .2, .29, .8);
    box(0xfff0ab, 0, roof + .15, .2, .48, .12, .31);
  }
  for (const side of [-1, 1]) {
    box(null, side*w, belt + .065, nose + .24, .25, .12, .16);
    if (!close) box(black, side*w*.84, belt + height/2, van ? -.46 : .26, .17, height, .105);
    box(0xfff6ce, side*.64, .64, -l, .47, .14, .045);
    box(0xff1024, side*.64, .64, l, .5, .16, .045);
    if (van) box(null, side*w*.84, belt + height/2, .94, .18, height, 2.58);
    if (taxi) for (let i = -4; i <= 4; i++) {
      box(black, side*w, .65 + (i % 2 ? .045 : -.045), i*.14, .016, .09, .14);
    }
    for (const axle of [-1, 1]) {
      const z = axle * (l - .79);
      add(new T.CylinderGeometry(.35, .35, .25, 14).rotateZ(Math.PI/2),
        0x10111a, side*(w - .075), .35, z);
      add(new T.CylinderGeometry(.215, .215, .025, 10).rotateZ(Math.PI/2),
        close?0x36383c:0xb3bfcb, side*(w + .05), .35, z);
      if(close){
        add(new T.TorusGeometry(.218,.013,5,24).rotateY(Math.PI/2),0x8c9298,side*(w+.069),.35,z)
        for(let j=0;j<5;j++)add(new T.BoxGeometry(.018,.412,.023).rotateX(j*Math.PI/5),0x8a9093,side*(w+.071),.35,z)
        add(new T.CylinderGeometry(.057,.057,.033,10).rotateZ(Math.PI/2),black,side*(w+.08),.35,z)
      }
    }
  }
  // Facing quads keep the red glow behind each vehicle and the white
  // cones facing oncoming drivers, including in the pavement reflection.
  const lamps = [];
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    const quad = new T.PlaneGeometry(2.8, 1.55);
    if (end < 0) quad.rotateY(Math.PI);
    quad.translate(side * .64, .64, end * (l + .032));
    const rgb = end < 0 ? [.85, .94, 1] : [1, .027, .02];
    quad.setAttribute('color', new T.Float32BufferAttribute([...rgb, ...rgb, ...rgb, ...rgb], 3));
    lamps.push(quad);
  }
  const body=batch(mergeGeometries(paint),close?new T.MeshStandardMaterial({vertexColors:true,metalness:.47,roughness:.25}):undefined)
  const windows=close?batch(mergeGeometries(panes),new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.19,envMapIntensity:1.35})):null
  if(close)body.castShadow=body.receiveShadow=windows.castShadow=true
  return { body,windows,trim: batch(mergeGeometries(trim)), lamps: batch(mergeGeometries(lamps), glow) };
}

function lampGlow() {
  const pixels = new Uint8Array(64 * 32 * 4);
  for (let i = 0; i < 64 * 32; i++) {
    const x = (i % 64 - 31.5) / 32, y = ((i >> 6) - 15.5) / 16;
    const core = Math.abs(x) < .17 && Math.abs(y) < .1;
    const falloff = Math.max(0, 1 - Math.hypot(x, y));
    pixels.set([255, 255, 255, core ? 255 : 124 * falloff ** 3], i * 4);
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
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  function batch(geometry, mat = material) {
    const mesh = new T.InstancedMesh(geometry, mat, 252);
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
  const palette = [0xe83734, 0x2d79db, 0xf3f2ea, 0x18344c, 0x1dbbaa, 0x909ead, 0x933a58, 0x393c48];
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
  function step(dt, elapsed, player) {
    if(alpine) return advanceVillage(cars,dt,player)
    for (const car of cars) advance(car, cars[car.next], dt, elapsed, player);
  }
  function draw(player) {
    for (const mesh of batches) mesh.count = 0;
    for (const car of cars) {
      if ((car.x - player.x) ** 2 + (car.z - player.z) ** 2 > 190 ** 2) continue;
      const near=(car.x-player.x)**2+(car.z-player.z)**2<48**2
      const {body,trim,lamps,windows}=(near?nearby:models)[car.model];
      const dx = Math.sin(car.heading), dz = -Math.cos(car.heading);
      const height = (u, v) => (alpine?alpineHeight:roadHeight)(car.x + u * dx - v * dz, car.z + u * dz + v * dx);
      rotation.set(Math.atan2(height(1.4, 0) - height(-1.4, 0), 2.8), -car.heading,
        Math.atan2(height(0, .8) - height(0, -.8), 1.6));
      matrix.makeRotationFromEuler(rotation).setPosition(car.x, car.y, car.z);
      body.setColorAt(body.count, car.color);
      body.setMatrixAt(body.count++, matrix);
      if(windows)windows.setMatrixAt(windows.count++,matrix)
      trim.setMatrixAt(trim.count++, matrix);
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
    villageTraffic().forEach((c,i)=>Object.assign(cars[i],c))
  }
  return { step, draw, cars, reset };
}
