import * as T from 'three'

const tau = Math.PI*2
const navy = 0x102742, mint = 0x1bd6af, white = 0xe2ebef
function randomSource() {
  let n=411
  return () => (n=Math.imul(n,1664525)+1013904223>>>0)/4294967296
}
function paint(w,h,draw,track) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d'),w,h,randomSource())
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  if(track)track.push(tex)
  return tex
}

function surface(material,texture) {
  material.color.set(0xffffff)
  material.map=texture
  material.needsUpdate=true
}

// World-to-canvas helpers matching Three.js PlaneGeometry / BoxGeometry top UVs.
const toGroundCanvas=(wx,wz,w,h)=>[(wx/200+.5)*w,(wz/200+.5)*h]
const toPitchCanvas=(wx,wz,w,h)=>[(wx/4+.5)*w,((wz+17.5)/25)*h]

function turf(c,w,h,r) {
  for(let i=0;i<40;i++) {
    c.fillStyle=i%2?'#4f8d42':'#619c4b'
    c.fillRect(0,i*h/40,w,h/40+1)
  }
  for(let i=0;i<12000;i++) {
    c.fillStyle=i%2?'#1638230b':'#e1da6e09'
    c.fillRect(r()*w,r()*h,r()*32+1,r()*14+1)
  }
  const img=c.getImageData(0,0,w,h)
  for(let i=0;i<img.data.length;i+=4) {
    const v=(r()-.5)*26
    for(let j=0;j<3;j++) img.data[i+j]+=v
  }
  c.putImageData(img,0,0)
  // Softly manicured mowing apron around the 4x25 pitch (world x[-3.4,3.4], z[-19,9]).
  const [ax0,ay0]=toGroundCanvas(-3.4,-19,w,h)
  const [ax1,ay1]=toGroundCanvas(3.4,9,w,h)
  c.fillStyle='#5c9a4968'
  c.fillRect(ax0,ay0,ax1-ax0,ay1-ay0)
  // Authentic cricket 30-yard style inner fielding oval aligned with stumps (z=-16 and z=+6).
  const [cx,cyTop]=toGroundCanvas(0,-16,w,h)
  const [,cyBot]=toGroundCanvas(0,6,w,h)
  const rx=13.5/200*w
  c.strokeStyle='#fffff490'
  c.lineWidth=1.5
  c.setLineDash([7,11])
  c.beginPath()
  c.arc(cx,cyTop,rx,Math.PI,0,false)
  c.lineTo(cx+rx,cyBot)
  c.arc(cx,cyBot,rx,0,Math.PI,false)
  c.closePath()
  c.stroke()
  c.setLineDash([])
  // Practice strips beside the main square aligned to z[-17.5, +7.5].
  for (const side of [-1,1]) {
    const [sx,sy]=toGroundCanvas(side*2.6,-17.5,w,h)
    const sh=25/200*h
    for(let i=0;i<1900;i++) {
      c.fillStyle='#b4a7663e'
      c.fillRect(sx+(r()-.5)*8,sy+r()*sh,3,2)
    }
  }
}

function wicket(c,w,h,r) {
  c.fillStyle='#c9a471'
  c.fillRect(0,0,w,h)
  for (let i=0;i<65000;i++) {
    c.fillStyle=i%3?'#eed99624':'#60422c30'
    c.fillRect(w*r(),h*r(),1+r()*2,1+r()*8)
  }
  // Surface wear in length bounce zones, batter footmarks (x=0, z=-15..-12), and bowler landing (x=0, z=5..7).
  const patches=[
    [0,-9.5,26,70,1100],[0,-4.5,24,65,900],
    [0,-13.5,22,72,1400],[-.4,-14.8,18,45,950],
    [0,5.8,24,68,1400],[-.9,5.8,18,50,800]
  ]
  for (const [wx,wz,sx,sy,count] of patches) {
    const [px,py]=toPitchCanvas(wx,wz,w,h)
    for(let i=0;i<count;i++) {
      c.fillStyle=i%2?'#462c161e':'#ecd6a02a'
      c.fillRect(px+(r()-r())*sx,py+(r()-r())*sy,1+r()*4,1+r()*6)
    }
  }
  // Crisp white bowling, popping, and return creases aligned to world Z coordinates.
  c.fillStyle='#fff9eb'
  for(const z of [-16,6]) {
    const [,y]=toPitchCanvas(0,z,w,h)
    c.fillRect(28,y-2,w-56,4)
  }
  for(const z of [-15,5]) {
    const [,y]=toPitchCanvas(0,z,w,h)
    c.fillRect(20,y-2,w-40,3)
  }
  const [rxL]=toPitchCanvas(-1.32,0,w,h)
  const [rxR]=toPitchCanvas(1.32,0,w,h)
  for(const [z0,z1] of [[-17.1,-14.1],[4.1,7.1]]) {
    const [,y0]=toPitchCanvas(0,z0,w,h)
    const [,y1]=toPitchCanvas(0,z1,w,h)
    for(const x of [rxL,rxR]) c.fillRect(x-1.5,y0,3,y1-y0)
  }
  // Grassy pitch edge transitions along x = +/-2.
  for (const x of [0,w-12]) {
    for(let i=0;i<3000;i++) {
      c.fillStyle='#677a3d62'
      c.fillRect(x+r()*10,h*r(),2,5)
    }
  }
}

function sky(c,w,h,r) {
  const grad=c.createLinearGradient(0,0,0,h)
  grad.addColorStop(0,'#5ca8ec')
  grad.addColorStop(.38,'#cfefff')
  grad.addColorStop(.78,'#f2f7e4')
  grad.addColorStop(1,'#fbf8cd')
  c.fillStyle=grad
  c.fillRect(0,0,w,h)
  for(let j=0;j<19;j++) {
    const x=r()*w,y=r()*h*.34
    for(let i=0;i<26;i++) {
      c.fillStyle='#ffffff0a'
      c.beginPath()
      c.ellipse(x+(r()-.5)*120,y+(r()-.5)*16,10+34*r(),2+9*r(),0,0,tau)
      c.fill()
    }
  }
}

function lettering(c,w,h,text,fg,bg) {
  c.fillStyle=bg
  c.fillRect(0,0,w,h)
  c.fillStyle=fg
  c.font='italic 900 '+Math.round(h*.66)+'px Arial'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillText(text,w*.5,h*.54,w*.91)
}

// Build one instanced draw per shared shape. Coordinates use local +Z toward the pitch.
function batch(root,geometry,material=new T.MeshStandardMaterial({roughness:.82}),track) {
  const matrices=[],colors=[],transform=new T.Object3D()
  function add(x,y,z,w,h,d,color,yaw=0,tilt=0,roll=0) {
    transform.position.set(x,y,z)
    transform.scale.set(w,h,d)
    transform.rotation.set(tilt,yaw,roll,'YXZ')
    transform.updateMatrix()
    matrices.push(transform.matrix.clone())
    colors.push(color)
  }
  function radial(angle,r,y,w,h,d,color,tilt=0) {
    add(Math.sin(angle)*r,y,-Math.cos(angle)*r,w,h,d,color,-angle,tilt)
  }
  function build() {
    const mesh=new T.InstancedMesh(geometry,material,matrices.length)
    const color=new T.Color()
    matrices.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color.set(colors[i]))})
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    root.add(mesh)
    if(track)track.push(geometry,material)
    return mesh
  }
  return {add,radial,build}
}

function stands(scene,center={x:0,z:-12.9},track=[]) {
  const group=new T.Group()
  group.name='SIXARO_STADIUM_BOWL'
  group.position.set(center.x,0,center.z)
  scene.add(group)
  const r=randomSource(), boxes=batch(group,new T.BoxGeometry(),undefined,track)
  const {radial:ring}=boxes
  const people=batch(group,new T.BoxGeometry(),new T.MeshLambertMaterial(),track)
  const heads=batch(group,new T.IcosahedronGeometry(.5,0),new T.MeshLambertMaterial(),track)
  const crowd=[],colors=[0x135a9b,0x45abb2,0xd55f36,white,0xf4bd3b,0x394479,0x32668e,0x911f44]
  const lights=batch(group,new T.BoxGeometry(),new T.MeshBasicMaterial(),track)
  const sections=64, step=tau/sections
  for(let i=0;i<sections;i++) {
    const a=step*i
    const pavilion=i>=5&&i<=9
    ring(a,39,.82,3.88,1.64,1,navy)
    ring(a,45,4.7,4.46,1.35,2,navy)
    ring(a,44.05,4.74,4.37,.21,.09,mint)
    ring(a,51,5,5.07,10,.8,0x273f57)
    if(pavilion) {
      for(const y of [2.7,6.7,9.35]) {
        ring(a,44,y,4.4,2.4,5,0x22405c)
        ring(a,41.45,y,4.13,1.5,.1,0x59879a)
        ring(a,41.18,y-1,4.15,.27,1,white)
        ring(a+.047,41.2,y,.13,2.5,.3,white)
        ring(a,41.3,y,.1,2.1,.15,navy)
      }
      continue
    }
    for(let tier=0;tier<2;tier++) {
      for(let row=0;row<7;row++) {
        const radius=39.9+tier*5.7+row*.73
        const y=1.25+tier*4.55+row*.49
        const stairs=i%6===0
        ring(a,radius,y,radius*step*1.01,.6,.86,stairs?0x94a5b4:row%2?0x155485:0x183b65)
        if(stairs) {
          for(const off of [-.024,.024])ring(a+off,radius,y+.52,.07,.58,.1,white)
          continue
        }
        for(let seat=0;seat<6;seat++)crowd.push({a:a+(seat-2.5)*step/6,radius,y})
      }
      for(const y of [.58,.94])ring(a,39.05+tier*5.4,1.28+tier*4.56+y,4.5,.055,.055,white)
    }
    if(i%6===0) {
      ring(a,38.48,.98,2.7,2,.2,0x081427)
      ring(a,38.42,2.05,3,.26,.3,white)
    }
  }
  // Cantilevered roof bays, with open corners for the light towers.
  for(let i=0;i<sections;i++) {
    if(i%16===8||i%16===9)continue
    const a=i*step
    ring(a,50.5,10,.24,5,.25,white)
    ring(a,46,12.48,4.98,.24,10,i%2?0xd7e4ef:0xbecfdf,.09)
    ring(a,41,11.95,4.12,.36,.27,navy)
    ring(a,41,12.16,4.12,.12,.27,white)
    ring(a,46,12.15,.14,.24,10,0x5b738a,.09)
    if(i%3===0) {
      ring(a,44,10.4,.18,3.4,.18,0x7891a1)
      ring(a,45.6,10.9,.16,4.1,.18,white,.94)
    }
    if(i%2===0)lights.radial(a,41.2,11.68,2.1,.09,.19,0xfff6c8)
  }
  for(let i=0;i<6;i++) {
    const a=.48+i*tau/6
    for(const side of [-.011,.011])ring(a+side,49,10,.27,20,.28,0x526078)
    for(let j=0;j<8;j++)ring(a,49,11+j,1.34,.11,.2,0xaec7ce)
    ring(a,48.9,19,5.5,3,.45,navy,-.26)
    for(let j=-4;j<=4;j++)for(let k=-2;k<=2;k++)
      lights.radial(a+j*.012,48.42-k*.14,19+k*.53,.47,.42,.18,0xfffbe5,-.26)
  }
  // Scoreboard housing & support struts mounted on the -X/-Z stadium rim (local angle -0.45 rad, r=38.8).
  const sbAngle=-.45
  ring(sbAngle,38.9,8.4,13.6,5.5,.5,navy)
  ring(sbAngle-.12,39.2,4.2,.35,7.2,.35,0x334b63)
  ring(sbAngle+.12,39.2,4.2,.35,7.2,.35,0x334b63)
  // Shuffle once so every density covers the full bowl.
  for(let i=crowd.length-1;i>0;i--){
    const j=Math.floor(r()*(i+1))
    ;[crowd[i],crowd[j]]=[crowd[j],crowd[i]]
  }
  for (const {a,radius,y} of crowd) {
    const h=.44+r()*.22
    people.radial(a,radius,y+.48,.415,h,.32,colors[Math.floor(r()*colors.length)])
    heads.radial(a,radius,y+.58+h*.5,.25,.28,.25,r()>.55?0xac704f:0x36283b)
  }
  boxes.build()
  lights.build()
  const bodies=people.build(), headsMesh=heads.build()
  const seats=bodies.count
  // Outfield perimeter apron outside the 30-unit boundary rope (purely visual).
  const apronGeo=new T.RingGeometry(34.6,36.4,128)
  const apronMat=new T.MeshStandardMaterial({color:0x3d4d5c,roughness:.92})
  const apron=new T.Mesh(apronGeo,apronMat)
  apron.rotation.x=-Math.PI/2
  apron.position.y=.015
  apron.receiveShadow=true
  group.add(apron)
  track.push(apronGeo,apronMat)

  const ad=paint(1024,64,(c,w,h)=>{
    lettering(c,w/2,h,'SIXARO   /   06','#09223c','#4af1bf')
    c.translate(w/2,0)
    lettering(c,w/2,h,'SIXARO   CRICKET','#f3f7ff','#163874')
  },track)
  ad.wrapS=T.RepeatWrapping
  ad.repeat.x=-14
  const boardsGeo=new T.CylinderGeometry(36,36,1.05,160,1,true)
  const boardsMat=new T.MeshBasicMaterial({map:ad,side:T.BackSide})
  const boards=new T.Mesh(boardsGeo,boardsMat)
  boards.position.y=.525
  group.add(boards)
  track.push(boardsGeo,boardsMat)

  const boardTexture=paint(512,192,()=>{},track)
  const boardGeo=new T.PlaneGeometry(13,4.9)
  const boardMat=new T.MeshBasicMaterial({map:boardTexture})
  const board=new T.Mesh(boardGeo,boardMat)
  board.position.set(Math.sin(sbAngle)*38.55,8.4,-Math.cos(sbAngle)*38.55)
  board.rotation.y=-sbAngle
  group.add(board)
  track.push(boardGeo,boardMat)
  return {
    group,
    board,
    boards,
    density(level) { bodies.count=headsMesh.count=Math.round(seats*({OFF:0,LOW:.22,MEDIUM:.55,HIGH:1}[level]??.55)) },
    score(runs,wickets,overs,result) {
      const c=boardTexture.image.getContext('2d')
      c.fillStyle='#071528'
      c.fillRect(0,0,512,192)
      c.fillStyle='#46e3b5'
      c.font='italic 900 34px Arial'
      c.fillText('SIXARO    /    LIVE',22,40)
      c.fillStyle='white'
      c.font='bold 80px Arial'
      c.fillText(runs+' / '+wickets,22,123)
      c.font='bold 30px Arial'
      c.fillText(overs+' OV',345,116)
      c.fillStyle='#ffd76a'
      c.fillText(result,24,172,470)
      boardTexture.needsUpdate=true
    }
  }
}

export function venue({scene,ground,pitch,stadium,sunlight,stumps,ball,boundaryLine,renderer}) {
  const track=[]
  const center={x:boundaryLine.position.x,z:boundaryLine.position.z}
  const bowl=stands(scene,center,track)
  stadium.visible=false
  surface(ground.material,paint(2048,2048,turf,track))
  surface(pitch.material,paint(256,1024,wicket,track))
  ground.material.roughness=pitch.material.roughness=1
  pitch.receiveShadow=true
  const ropeTex=paint(128,32,(c,w,h)=>{
    c.fillStyle='#f7e6b8'
    c.fillRect(0,0,w,h)
    c.fillStyle='#102742'
    c.fillRect(0,0,28,h)
    c.fillStyle='#1bd6af'
    c.fillRect(28,0,8,h)
    for(let x=0;x<w;x+=8) {
      c.fillStyle='#00000014'
      c.fillRect(x,0,2,h)
    }
  },track)
  ropeTex.wrapS=ropeTex.wrapT=T.RepeatWrapping
  ropeTex.repeat.set(42,1)
  const ropeGeo=new T.TorusGeometry(
    (boundaryLine.geometry.parameters.innerRadius+boundaryLine.geometry.parameters.outerRadius)/2,.065,8,240)
  const ropeMat=new T.MeshStandardMaterial({map:ropeTex,roughness:.75})
  const rope=new T.Mesh(ropeGeo,ropeMat)
  rope.position.copy(boundaryLine.position)
  rope.position.y=.04
  rope.rotation.copy(boundaryLine.rotation)
  rope.castShadow=true
  scene.add(rope)
  track.push(ropeGeo,ropeMat)

  const stripeGeo=new T.CylinderGeometry(.061,.061,.058,12)
  const stripeMat=new T.MeshStandardMaterial({color:navy,roughness:.45})
  track.push(stripeGeo,stripeMat)
  for(const stump of stumps) {
    stump.material.color.setHex(0xd89b54)
    stump.material.roughness=.52
    stump.castShadow=true
    for(const y of [.3,.41]) {
      const stripe=new T.Mesh(stripeGeo,stripeMat)
      stripe.position.y=y
      stump.add(stripe)
    }
  }
  const bails=[]
  const bailGeo=new T.CylinderGeometry(.028,.028,.26,8)
  track.push(bailGeo)
  for(const x of [-.125,.125]) {
    const bail=new T.Mesh(bailGeo,stumps[0].material)
    bail.position.set(x,1.228,-16)
    bail.rotation.z=Math.PI/2
    bail.castShadow=true
    scene.add(bail)
    bails.push(bail)
  }
  surface(ball.material,paint(256,128,(c,w,h,r)=>{
    c.fillStyle='#b10d21';c.fillRect(0,0,w,h)
    for(let i=0;i<6500;i++){c.fillStyle='#ffffff16';c.fillRect(w*r(),h*r(),1,1)}
    c.fillStyle='#7e0817';c.fillRect(0,56,w,16)
    c.fillStyle='#ffdfbe'
    for(let i=0;i<w;i+=6)for(const y of [59,63,67])c.fillRect(i,y,3,1)
  },track))
  ball.material.roughness=.36
  const hemi=scene.children.find(o=>o.isHemisphereLight)
  if(hemi)hemi.groundColor.setHex(0x4b7042)
  const skyMap=paint(1024,512,sky,track)
  scene.background=skyMap
  const fog=new T.Fog(0xc3e0f2,55,195)
  scene.fog=fog
  const flood=new T.DirectionalLight(0xc9e5ff,0)
  flood.position.set(26,35,-28)
  scene.add(flood)
  Object.assign(sunlight.shadow.camera,{left:-23,right:23,bottom:-23,top:23,near:.5,far:115})
  sunlight.shadow.camera.updateProjectionMatrix()
  sunlight.shadow.normalBias=.022
  sunlight.shadow.bias=-.0002
  sunlight.shadow.radius=2
  function apply(o) {
    bowl.density(o.crowd)
    const night=o.light==='NIGHT',warm=o.light==='EVENING'
    const c=skyMap.image.getContext('2d')
    sky(c,1024,512,randomSource())
    c.fillStyle=night?'#04102af4':warm?'#ff965886':'#ffffff00'
    c.fillRect(0,0,1024,512)
    skyMap.needsUpdate=true
    fog.color.setHex(night?0x102142:warm?0xffcd9b:0xc3e0f2)
    fog.near=night?44:55
    fog.far=night?148:195
    hemi.color.setHex(night?0xabcaff:warm?0xffe2cd:0xebf5ff)
    hemi.intensity=night?1.3:1.75
    sunlight.color.setHex(night?0xd4eaff:warm?0xffc28a:0xfff4df)
    sunlight.position.set(-24,warm?16:39,22)
    sunlight.intensity=night?2.05:warm?2.8:2.45
    flood.intensity=night?1.6:.25
    const size={LOW:512,MEDIUM:1024,HIGH:2048}[o.shadows]??512
    renderer.shadowMap.enabled=o.shadows!=='OFF'
    if(sunlight.shadow.mapSize.x!==size){
      sunlight.shadow.map?.dispose()
      sunlight.shadow.map=null
      sunlight.shadow.mapSize.set(size,size)
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, o.resolution))
  }
  function dispose() {
    for(const item of track) item?.dispose?.()
    track.length=0
    sunlight.shadow.map?.dispose?.()
  }
  return { ...bowl, rope, apply, bails, dispose }
}

export const positions = {
  keeper:[.1,-19], slip:[4.5,-20], point:[14,-14], cover:[10,-5],
  midOff:[7,4], midOn:[-7,4], midwicket:[-10,-5], squareLeg:[-14,-14],
  fineLeg:[-13,-29], thirdMan:[13,-29]
}

export function fielders(scene,layout=positions) {
  const team=new T.Group()
  team.name='Visual XI'
  const sphere=batch(team,new T.SphereGeometry(.5,10,7))
  const limb=batch(team,new T.CylinderGeometry(.45,.5,1,9))
  const skin=0xad6941, kit=0x163988, trim=0x28d5da
  for(const [name,[x,z]] of Object.entries(layout)) {
    const yaw=Math.atan2(-x,-12-z)
    const low=name==='keeper'||name==='slip'
    const h=low?1.04:1.29
    function part(shape,u,y,v,w,height,d,color,tilt=0,roll=0) {
      shape.add(x+u*Math.cos(yaw)+v*Math.sin(yaw),y,z+v*Math.cos(yaw)-u*Math.sin(yaw),
        w,height,d,color,yaw,tilt,roll)
    }
    part(limb,0,h,.06,.63,.82,.47,kit,low?.44:.17)
    part(limb,0,h+.21,.12,.66,.09,.48,trim)
    part(sphere,0,h+.57,.2,.397,.486,.42,skin)
    part(sphere,0,h+.75,.21,.46,.23,.49,kit)
    part(sphere,0,h+.7,.42,.38,.05,.34,trim)
    for(const side of [-1,1]) {
      part(limb,side*.2,h*.55,.07,.277,.55,.28,kit,low?-.89:-.28,side*.12)
      part(limb,side*.27,h*.23,.09,.211,h*.42,.214,kit,low?.49:.2,side*.13)
      part(sphere,side*.285,.073,.16,.235,.16,.43,white)
      part(limb,side*.345,h+.095,.13,.19,.38,.215,kit,-.3,side*.15)
      part(limb,side*.32,h-.195,.31,.145,.42,.155,skin,-.74,-side*.36)
      part(sphere,side*.22,h-.37,.45,.18,.205,.195,low?white:skin)
    }
  }
  limb.build().castShadow=true
  sphere.build().castShadow=true
  scene.add(team)
  return team
}

function logo() {
  return new T.MeshBasicMaterial({map:paint(256,64,(c,w,h)=>lettering(c,w,h,'SIXARO','#efffff','#092343'))})
}

export function dressBowler(body,materials) {
  materials.shirt.color.setHex(0x163988)
  materials.trousers.color.setHex(0x152d64)
  materials.shirtDetail.color.setHex(0x44fcda)
  materials.shoes.color.setHex(0xf4f6fa)
  const band=new T.Mesh(new T.CylinderGeometry(.342,.35,.082,18),materials.shirtDetail)
  band.position.y=1.44
  body.add(band)
  const badge=new T.Mesh(new T.PlaneGeometry(.395,.104),logo())
  badge.position.set(0,1.54,.346)
  body.add(badge)
  const number=new T.Mesh(new T.PlaneGeometry(.32,.32),new T.MeshBasicMaterial({
    map:paint(128,128,(c,w,h)=>lettering(c,w,h,'06','#ffffff','#163988'))
  }))
  number.position.set(0,1.225,.378)
  body.add(number)
}

export function equipment(bat,root) {
  const [,grip,blade,leftEdge,rightEdge]=bat.children
  surface(blade.material,paint(128,512,(c,w,h,r)=>{
    c.fillStyle='#edc78d'
    c.fillRect(0,0,w,h)
    for(let i=0;i<220;i++){
      c.fillStyle=i%3?'#8844181a':'#fff2bb44'
      c.fillRect(w*r(),h*r(),.8,h*r())
    }
  }))
  blade.material.map.wrapS=blade.material.map.wrapT=T.RepeatWrapping
  if(leftEdge?.material) {
    surface(leftEdge.material,paint(32,256,(c,w,h,r)=>{
      c.fillStyle='#8c5628'
      c.fillRect(0,0,w,h)
      for(let i=0;i<70;i++){
        c.fillStyle=i%2?'#5a311330':'#c78f5426'
        c.fillRect(w*r(),h*r(),1,h*r())
      }
    }))
    if(rightEdge?.material && rightEdge.material !== leftEdge.material) {
      rightEdge.material.map=leftEdge.material.map
      rightEdge.material.color.set(0xffffff)
      rightEdge.material.needsUpdate=true
    }
  }
  surface(grip.material,paint(32,256,(c,w,h)=>{
    c.fillStyle='#10273c';c.fillRect(0,0,w,h)
    c.fillStyle='#38cbb2'
    for(let y=0;y<h;y+=14)c.fillRect(0,y,w,4)
  }))
  const decal=new T.Mesh(new T.PlaneGeometry(.64,.17),logo())
  decal.position.set(0,-.82,.046)
  decal.rotation.z=Math.PI/2
  bat.add(decal)
  const back=decal.clone()
  back.position.z=-.046
  back.rotation.y=Math.PI
  bat.add(back)
  const player=root.getObjectByProperty('isSkinnedMesh',true)
  if(!player) return
  const bones=player.skeleton.bones
  // Tint clothing using the dominant skin joint. Keep the source textures and rig.
  const geo=player.geometry
  const zones=new Float32Array(geo.attributes.position.count)
  for(let i=0;i<zones.length;i++) {
    const name=bones[geo.attributes.skinIndex.getX(i)]?.name??''
    zones[i]=/Spine|Shoulder|LeftArm|RightArm/.test(name)?1:/Leg|Hips/.test(name)?2:0
  }
  geo.setAttribute('kitZone',new T.BufferAttribute(zones,1))
  const jerseyTint=root.userData.jerseyTint=new T.Color(mint)
  player.material.onBeforeCompile=shader=>{
    shader.uniforms.jerseyTint={value:jerseyTint}
    shader.vertexShader='attribute float kitZone; varying float vKit;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvKit=kitZone;')
    shader.fragmentShader='uniform vec3 jerseyTint; varying float vKit;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>
      if(vKit>.48) {
        float lightness=dot(diffuseColor.rgb,vec3(.25,.55,.20));
        diffuseColor.rgb=(vKit>1.5 ? vec3(.024,.094,.155) : jerseyTint)*(.52+lightness);
      }`)
  }
  player.material.needsUpdate=true
  const shell=new T.MeshStandardMaterial({color:navy,roughness:.34})
  const foam=new T.MeshStandardMaterial({color:0xf3f4ea})
  const accent=new T.MeshStandardMaterial({color:mint})
  function mount(name,geometry,material,x,y,z,sx,sy,sz){
    const bone=bones.find(b=>b.name==='mixamorig'+name)
    if(!bone)return
    const piece=new T.Mesh(geometry,material)
    piece.castShadow=true
    piece.position.set(x,y,z)
    piece.scale.set(sx,sy,sz)
    bone.add(piece)
  }
  const oval=new T.SphereGeometry(1,16,10),box=new T.BoxGeometry()
  mount('Head',new T.SphereGeometry(1,20,12,0,tau,0,1.86),shell,0,13,1,12,13,13)
  mount('Head',oval,shell,0,12,12,11,1,8)
  mount('Head',box,accent,0,15,13.6,5,3,.55)
  for(const y of [2,5,8])
    mount('Head',new T.CylinderGeometry(14,14,.65,14,1,true,-1,2),shell,0,y,1,.9,1,1)
  for(const side of ['Left','Right']) {
    mount(side+'Hand',oval,foam,0,4,0,4.4,5.7,4.4)
    mount(side+'Hand',oval,accent,0,-.4,0,4.6,1.9,4.6)
    mount(side+'Leg',oval,foam,0,14,4.5,7.3,18,4.2)
    mount(side+'Leg',oval,accent,0,6,6,7,1.3,2.9)
    mount(side+'Foot',oval,foam,0,6,-1,5.5,10,4.7)
  }
}
