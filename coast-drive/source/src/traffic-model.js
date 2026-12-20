import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const sides = [-1, 1]
const mix = T.MathUtils.lerp
const curve = T.MathUtils.smoothstep
const v = (x,y,z) => new T.Vector3(x,y,z)
const paint = null
const rubber = 0x19191b, gap = 0x1a1d22, silver = 0xa8afb5, deck = 0x39444c
const lightCase = 0x343e48, brightLamp = 0xe9f2f5, redLens = 0x740f20
const bodyTypes = {
  // Bumper, half width, sill/hood, roof, cabin feet, roof tips, rake width.
  sedan: [2.25,.94,.88,1.43,-1.04,1.55,-.33,.67,.73],
  hatch: [1.98,.94,.91,1.54,-1.19,1.84,-.48,1.49,.77],
  taxi:  [2.25,.94,.92,1.50,-1.11,1.66,-.39,.73,.76],
  van:   [2.58,1.01,1.07,2.12,-1.97,2.47,-1.08,2.36,.85],
}

function colorGeometry(g, color) {
  const c = new T.Color(color ?? 0xffffff)
  const colors = new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<colors.length;i+=3) {colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b}
  g.setAttribute('color', new T.BufferAttribute(colors,3))
  return g.index ? g.toNonIndexed() : g
}

function surface(rows) {
  const width=rows[0].length, p=[],uv=[],index=[]
  rows.forEach((row,k)=>row.forEach((x,i)=>{
    p.push(x.x,x.y,x.z); uv.push(i/(width-1),k/(rows.length-1))
    const a=k*width+i
    if(k&&i)index.push(a-width-1,a-1,a,a,a-width,a-width-1)
  }))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function cap(ring,z){
  const p=ring.map(o=>o.clone())
  const centre=v(0,.42,z)
  const pos=[],uv=[],idx=[]
  for(const t of [...p,centre]){pos.push(t.x,t.y,t.z);uv.push(t.x*.5+.5,t.y)}
  for(let i=0;i<p.length;i++){
    const a=i,b=(i+1)%p.length
    if(z<0)idx.push(p.length,a,b)
    else idx.push(p.length,b,a)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function trafficGeometry(type, near=false) {
  const [L,W,belt,roof,nose,tail,A,C,TW]=bodyTypes[type]
  const van=type==='van', hatch=type==='hatch', taxi=type==='taxi'
  const axle=L-.79, tires=[], body=[], trim=[], panes=[], lamps=[], brakes=[], wheel=[]
  function add(target,g,color,x=0,y=0,z=0) {
    target.push(colorGeometry(g.translate(x,y,z),color))
  }
  function box(target,color,x,y,z,w,h,d,r=0) {
    const g=r&&near ? new RoundedBoxGeometry(w,h,d,1,Math.min(r,Math.min(w,h,d)*.48)) : new T.BoxGeometry(w,h,d)
    add(target,g,color,x,y,z)
  }
  function strip(target,color,rad,points) {
    const path=new T.CatmullRomCurve3(points)
    add(target,new T.TubeGeometry(path,near ? Math.max(4,points.length*2) : Math.max(2,points.length),rad,near?5:3,false),color)
  }
  const waist=z=>W-(van?.018:.052)*Math.exp(-((z/.78)**2))
  function ring(z) {
    const end=curve(Math.abs(z),L-.50,L), front=z<0
    const w=waist(z)-end*(front?(van?.105:.13):.083)
    const y=belt-.027+(z/L)*.026-end*(front?(van?.135:.098):.043)
    const a=Math.abs(z)-axle
    const opening=.392
    const flare=Math.abs(a)<opening
    const bottom=flare ? .35+Math.sqrt(opening**2-a**2) : .184+end*.043
    const ledge=(z<0?1:.94)*.047
    const full=[
      v(w*.35,y+.018,z),v(w*.70,y+.014,z),v(w*.90,y+.003,z),
      v(w*.975,y-ledge,z),v(w,y-.11,z),
      v(w-.012,mix(y-.11,bottom,.58),z),v(w-.036,bottom,z),
      v(w-.151,bottom-.017,z),
    ]
    const right=(near?[0,2,3,5,6,7]:[1,3,6]).map(i=>full[i]);
    return [...right.map(p=>v(-p.x,p.y,p.z)).reverse(),v(0,y+.026,z),...right]
  }
  const sections=new Set([-L,L])
  for(let i=1;i<(near?16:7);i++){
    const z=mix(-L,L,i/(near?16:7))
    if(Math.abs(Math.abs(z)-axle)>.393)sections.add(z)
  }
  for(const a of sides){
    sections.add(a*axle-.398);sections.add(a*axle+.398)
    const steps=near?8:4
    for(let j=0;j<=steps;j++)sections.add(a*axle+.392*Math.cos(j*Math.PI/steps))
  }
  const rings=[...sections].sort((a,b)=>a-b).map(ring)
  add(body,surface(rings),paint)
  add(body,cap(rings[0],-L),paint);add(body,cap(rings.at(-1),L),paint)
  box(trim,rubber,0,.235,0,W*1.64,.11,L*1.88)
  const cabinFoot=W*(van?.952:.882), cabinRoof=W*TW
  function glassBand(z0,z1,foot,top,back,{t0=0,t1=1,u0=-1,u1=1,skin=0}={}) {
    const rows=[],count=near?5:2
    for(let k=0;k<=count;k++){
      const t=mix(t0,t1,k/count)
      const slice=[]
      const steps=near?8:4
      for(let j=0;j<=steps;j++){
        const u=mix(u0,u1,j/steps)
        const w=mix(cabinFoot,cabinRoof,t)
        slice.push(v(u*w,mix(foot,top,t)+(.031*(1-u*u)),
          mix(z0,z1,t)+Math.sin(t*Math.PI)*.05*(back?1:-1)*(1-u*u)+skin*(back?1:-1)))
      }
      rows.push(slice)
    }
    return surface(rows)
  }
  if(van){
    // A high-roof delivery van is sheet metal around narrow windscreen
    // borders, with two small barn-door windows rather than a black cube.
    add(body,glassBand(nose,A,belt,roof,false),paint)
    add(body,glassBand(tail,C,belt,roof,true),paint)
    add(panes,glassBand(nose,A,belt,roof,false,{t0:.08,t1:.85,u0:-.90,u1:.90,skin:.012}),0x3c4f60)
    for(const sign of sides) {
      const lo=sign<0?-.84:.055,hi=sign<0?-.055:.84
      add(panes,glassBand(tail,C,belt,roof,true,{t0:.17,t1:.63,u0:lo,u1:hi,skin:.011}),0x384a57)
    }
  }else{
    add(panes,glassBand(nose,A,belt,roof,false),0x344653)
    add(panes,glassBand(tail,C,belt,roof,true),0x354653)
  }
  const roofRows=[]
  for(let j=0;j<=6;j++){
    const z=mix(A,C,j/6)
    roofRows.push([-1,-.66,0,.66,1].map(u=>v(u*(cabinRoof+.014*Math.sin(j*Math.PI/6)),roof+.039*(1-u*u)+.026*Math.sin(j*Math.PI/6),z)))
  }
  add(body,surface(roofRows),paint)
  for(const sign of sides){
    const corners=[
      [v(sign*cabinFoot,belt,nose),v(sign*cabinRoof,roof,A)],
      [v(sign*cabinFoot,belt,van?-.32:hatch?-.02:.12),v(sign*cabinRoof,roof+.018,van?-.32:hatch?-.07:.055)],
      [v(sign*cabinFoot,belt,tail),v(sign*cabinRoof,roof,C)],
    ]
    if(van) {
      add(body,surface(corners),paint)
      const frontDoor=(t,u)=>corners[0][0].clone().lerp(corners[0][1],t)
        .lerp(corners[1][0].clone().lerp(corners[1][1],t),u).add(v(sign*.011,0,0))
      add(panes,surface([
        [frontDoor(.13,.076),frontDoor(.78,.083)],
        [frontDoor(.128,.93),frontDoor(.81,.925)],
      ]),0x354957)
      if(near){
        const cargoY=belt+.43, cargoZ=.97
        box(body,paint,sign*(cabinFoot-.103),cargoY,cargoZ,.029,.47,1.90,.013)
        strip(trim,deck,.005,[v(sign*(cabinFoot-.113),belt+.72,1.93),
          v(sign*(cabinFoot-.035),belt+.24,1.95),v(sign*(W-.052),.32,1.91)])
        strip(trim,deck,.005,[v(sign*(W-.051),.31,-.27),v(sign*(cabinFoot-.061),belt+.3,-.28)])
      }
    }else add(panes,surface(corners),0x304350)
    for(const [j,[bottom,top]] of corners.entries())strip(j===1?trim:body,j===1?gap:paint,
      near?.031:.041,[bottom,top])
    strip(trim,near ? silver : gap,near?.012:.018,corners.map(row=>row[0]))
    strip(body,paint,.028,corners.map(row=>row[1]))
    // Triangular, body-colour mirror caps sit on black mounts.
    box(trim,gap,sign*(W+.014),belt+.054,nose+.31,.108,.066,.13)
    box(body,paint,sign*(W+.11),belt+.092,nose+.32,.23,.121,.188,.055)
    if(near){
      box(trim,silver,sign*(W+.112),belt+.093,nose+.410,.149,.073,.010)
      for(const z of [van?-.15:-.18,van?1.30:.76])
        box(trim,deck,sign*(waist(z)-.001),belt-.112,z,.037,.026,.136)
      const slit=van?.56:.35
      strip(trim,gap,.0038,[v(sign*(waist(slit)-.006),belt-.039,slit),
        v(sign*(waist(slit)-.006),.53,slit+.015),
        v(sign*(waist(slit)-.016),.246,slit+.032)])
      strip(body,paint,.022,[v(sign*(W-.036),.242,-axle+.42),
        v(sign*(W-.029),.224,0),v(sign*(W-.036),.242,axle-.42)])
      if(!van)box(trim,gap,sign*.54,.265,L-.015,.18,.037,.094,.008)
    }
    for(const end of sides){
      const z=end*axle
      if(near){
        // Near wheels are instanced separately, so their spokes visibly roll.
        tires.push(v(sign*(W-.087),.35,z))
      }else{
        add(trim, new T.CylinderGeometry(.35,.35,.248,10).rotateZ(Math.PI/2),rubber,sign*(W-.087),.35,z)
        add(trim, new T.CircleGeometry(.212,10).rotateY(sign*Math.PI/2),silver,sign*(W+.040),.35,z)
      }
    }
    const fx=sign*(van?.65:.637), fy=van?.826:.675, fz=-L+.052
    box(trim,lightCase,fx,fy,fz,van?.387:.496,van?.212:.111,.12,.055)
    const head=van ? [v(fx-sign*.147,fy-.05,fz-.055),v(fx+sign*.128,fy-.05,fz-.062),v(fx+sign*.163,fy+.068,fz-.044)]
      : [v(fx-sign*.211,fy-.025,fz-.060),v(fx+sign*.113,fy+.012,fz-.055),v(fx+sign*.228,fy+.044,fz+.039)]
    strip(trim,brightLamp,van?.024:.016,head)
    if(near){
      box(trim,silver,fx-sign*.050,fy+.024,fz-.055,.082,.034,.022,.009)
      box(trim,0xdb9c42,fx+sign*.14,fy-.034,fz+.004,.12,.023,.046,.009)
    }
    const tx=sign*(van?.805:.65), ty=van?1.03:.685, tz=L+.009
    box(trim,redLens,tx,ty,tz,van?.203:.522,van?.62:.138,.067,.04)
    const sig=van ? [v(tx-sign*.04,ty-.242,tz+.033),v(tx-sign*.03,ty+.22,tz+.033),v(tx+sign*.05,ty+.251,tz+.029)]
        : hatch ? [v(tx-sign*.214,ty+.026,tz+.035),v(tx+sign*.117,ty+.029,tz+.035),v(tx+sign*.216,ty+.09,tz-.008)]
          : [v(tx-sign*.209,ty+.015,tz+.035),v(tx+sign*.12,ty+.017,tz+.030),v(tx+sign*.24,ty+.066,tz-.019)]
    if(near) strip(brakes,0xffffff,van?.025:.018,sig)
    else strip(trim,0xea2534,van?.023:.017,sig)
    if(near&&!van)box(trim,0xc5ccd2,tx-sign*.141,ty-.039,tz+.034,.083,.020,.012,.005)
  }
  // The grille, bumper and plate are distinct layered pieces.
  box(trim,gap,0,van?.626:.503,-L-.011,van?1.04:.94,van?.232:.190,.075,.031)
  box(trim,gap,0,.329,-L-.016,van?1.51:1.40,.125,.058,.025)
  if(near)for(let j=0;j<3;j++)
    box(trim,deck,0,(van?.535:.45)+j*.043,-L-.052,van?.965:.82,.012,.012)
  box(trim,gap,0,.263,L+.014,W*1.79,.09,.069,.02)
  box(trim,gap,0,.462,L+.028,.482,.193,.038,.017)
  box(trim,0xdde1d9,0,.463,L+.054,.427,.112,.014,.006)
  box(trim,deck,0,.463,L+.063,.22,.018,.008)
  if(hatch)box(body,paint,0,roof-.015,C+.10,cabinRoof*1.97,.063,.223,.024)
  if(van&&near){
    strip(trim,gap,.009,[v(0,1.08,L+.018),v(0,.76,L+.023),v(0,.33,L+.03)])
    box(trim,deck,0,.93,L+.026,.252,.057,.036,.012)
  }
  if(taxi){
    box(trim,gap,0,roof+.087,.23,.67,.114,.322,.042)
    box(trim,0xe9d7a3,0,roof+.149,.23,.53,.111,.274,.027)
    if(near)box(trim,0x252525,0,roof+.14,.374,.25,.037,.013)
  }
  if(near){
    const tireProfile=[[.195,-.104],[.297,-.139],[.337,-.110],[.35,-.069],[.35,.069],
      [.337,.110],[.297,.139],[.206,.129]]
    const rubberShape=new T.LatheGeometry(tireProfile.map(([r,x])=>new T.Vector2(r,x)),16).rotateZ(-Math.PI/2)
    add(wheel,rubberShape,rubber)
    add(wheel,new T.CircleGeometry(.207,16).rotateY(Math.PI/2),0x555b64,.129)
    add(wheel,new T.TorusGeometry(.207,.008,3,16).rotateY(Math.PI/2),silver,.140)
    add(wheel,new T.CircleGeometry(.041,10).rotateY(Math.PI/2),deck,.154)
    for(let j=0;j<5;j++)
      add(wheel,new T.BoxGeometry(.012,.394,.027).rotateX(j*Math.PI/5+(hatch?.13:0)),silver,.143)
  }
  for(const sign of sides)for(const end of sides){
    const q=new T.PlaneGeometry(near?2.48:2.65,near?1.27:1.40)
    if(end<0)q.rotateY(Math.PI)
    const z=end*(L+.077)
    q.translate(sign*(van?(end<0?.66:.805):.64),van?(end<0?.826:1.03):.675,z)
    const rgb=end<0?[.81,.90,1]:[1,.028,.022]
    q.setAttribute('color',new T.Float32BufferAttribute([...rgb,...rgb,...rgb,...rgb],3))
    lamps.push(q.toNonIndexed())
  }
  return {body:mergeGeometries(body),trim:mergeGeometries(trim),panes:mergeGeometries(panes),
    lamps:mergeGeometries(lamps),brakes:near?mergeGeometries(brakes):null,
    wheel:near?mergeGeometries(wheel):null,tires}
}
