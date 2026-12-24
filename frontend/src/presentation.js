import * as T from 'three'
import {Soundtrack,audioDefaults} from './music.js'

export const presets={
  LOW:{crowd:'LOW',shadows:'LOW',resolution:.85,effects:false,trail:false},
  MEDIUM:{crowd:'MEDIUM',shadows:'MEDIUM',resolution:1.25,effects:true,trail:true},
  HIGH:{crowd:'HIGH',shadows:'HIGH',resolution:1.75,effects:true,trail:true}
}
export const options={
  quality:['LOW','MEDIUM','HIGH'], light:['DAY','EVENING','NIGHT'],
  shadows:['OFF','LOW','MEDIUM','HIGH'], crowd:['OFF','LOW','MEDIUM','HIGH'],
  resolution:[.75,.85,1,1.25,1.5,1.75,2],
  camera:['BATTING','CLOSE','BROADCAST','TRACKING','OVERVIEW']
}
export const defaults={quality:'MEDIUM',...presets.MEDIUM,light:'DAY',camera:'BATTING',
  cinematic:false,replay:true,...audioDefaults}
export const storageKey='sixaro.view.1'
export function preferences(storage) {
  const value={...defaults}
  try {
    const read=JSON.parse(storage.getItem(storageKey))
    for(const [key,fallback] of Object.entries(defaults)) {
      const v=read?.[key]
      if(options[key]?.includes(v) || (typeof fallback==='boolean' && typeof v==='boolean') ||
        (typeof audioDefaults[key]==='number'&&Number.isFinite(v)&&v>=0&&v<=100)) value[key]=v
    }
  } catch { /* Storage is optional. */ }
  return value
}

// Fixed-size, double-buffered local transforms. No inference or physics on playback.
export class Replay {
  constructor(nodes,capacity=450) {
    this.nodes=nodes
    this.stride=nodes.length*10+1
    this.capacity=capacity
    this.write=new Float32Array(this.stride*capacity)
    this.saved=new Float32Array(this.write.length)
    this.live=new Float64Array(this.stride)
    this.frames=this.count=0
    this.playing=false
    this.reset()
  }
  reset() { this.count=0; this.elapsed=0; this.next=0 }
  store(buffer,i) {
    buffer[i++]=this.elapsed
    for (const node of this.nodes) {
      node.position.toArray(buffer,i)
      node.quaternion.toArray(buffer,i+3)
      node.scale.toArray(buffer,i+7)
      i+=10
    }
  }
  record(dt,force=false) {
    if(this.playing || this.count>=this.capacity)return
    this.elapsed+=dt
    if(!force && this.elapsed<this.next)return
    this.store(this.write,this.count++*this.stride)
    this.next+=1/30
  }
  finish(result) {
    if(this.playing || !this.count)return
    this.record(0,true)
    const buffer=this.saved
    this.saved=this.write
    this.write=buffer
    this.frames=this.count
    this.result=result
    this.reset()
  }
  start() {
    if(this.playing || !this.frames)return false
    this.store(this.live,0)
    this.playing=true
    this.time=0
    this.index=0
    this.apply(this.saved,0)
    return true
  }
  apply(buffer,i){
    i++
    for(const node of this.nodes){
      node.position.fromArray(buffer,i)
      node.quaternion.fromArray(buffer,i+3)
      node.scale.fromArray(buffer,i+7)
      i+=10
    }
  }
  advance(dt){
    if(!this.playing)return
    this.time+=dt*.8
    while(this.index+1<this.frames && this.saved[(this.index+1)*this.stride]<=this.time)this.index++
    this.apply(this.saved,this.index*this.stride)
    if(this.time>this.saved[(this.frames-1)*this.stride]+.35)this.stop()
  }
  stop(){
    if(this.playing)this.apply(this.live,0)
    this.playing=false
  }
}

export class Sound {
  constructor(config) { this.config=config;this.last=new Map() }
  wake() {
    this.music?.wake()
    if(this.config.muted || !window.AudioContext)return
    if(!this.ctx){
      const ctx=this.ctx=new window.AudioContext()
      this.master=ctx.createGain()
      this.master.connect(ctx.destination)
      this.crowd=ctx.createGain()
      this.crowd.connect(this.master)
      this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
      const data=this.noise.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
      const bed=ctx.createBufferSource(), filter=ctx.createBiquadFilter()
      bed.buffer=this.noise
      bed.loop=true
      filter.type='bandpass'
      filter.frequency.value=490
      filter.Q.value=.8
      bed.connect(filter).connect(this.crowd)
      this.sync()
      bed.start()
    }
    if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
  }
  sync(){
    this.music?.sync()
    if(!this.ctx)return
    const smooth=(gain,value)=>{
      if(gain.setTargetAtTime)gain.setTargetAtTime(value,this.ctx.currentTime,.03)
      else gain.value=value
    }
    smooth(this.master.gain,this.config.muted?0:this.config.volume/100*(this.config.masterVolume/100))
    smooth(this.crowd.gain,this.config.crowdVolume/100*.24)
  }
  play(name,stamp) {
    if(!this.ctx || this.config.muted || (stamp!=null && this.last.get(name)===stamp))return
    this.last.set(name,stamp)
    const notes={
      drop:[185,.25,.22],direct:[750,.11,.4],catch:[880,.35,.35],runout:[590,.4,.38],dot:[250,.08,.13],over:[420,.28,.21],
      kickoff:[330,.4,.25],victory:[620,.8,.32],level:[850,.45,.23],unlock:[1100,.27,.14],champion:[740,1.4,.36],
      hit:[540,.12,.58], pitch:[128,.11,.32], turf:[88,.12,.22],
      wicket:[940,.19,.48], ui:[720,.05,.10], finish:[660,.8,.24],
      boundary:[494,.44,.21], reaction:[950,1.6,1], appeal:[650,.9,1]
    }
    const [freq,length,level]=notes[name]
    const ctx=this.ctx, now=ctx.currentTime
    const crowd=name==='reaction'||name==='appeal'
    const gain=ctx.createGain(),filter=ctx.createBiquadFilter()
    const noise=ctx.createBufferSource()
    noise.buffer=this.noise
    filter.type='bandpass'
    filter.frequency.value=freq*(crowd?1:2.2)
    noise.connect(filter).connect(gain)
    gain.connect(crowd?this.crowd:this.master)
    gain.gain.setValueAtTime(.0001,now)
    gain.gain.linearRampToValueAtTime(level,now+(crowd?.18:.004))
    gain.gain.exponentialRampToValueAtTime(.0001,now+length)
    noise.start(now)
    noise.stop(now+length)
    if(!crowd) {
      const tone=ctx.createOscillator()
      tone.frequency.setValueAtTime(freq,now)
      tone.frequency.exponentialRampToValueAtTime(freq*(length>.3?1.5:.4),now+length)
      tone.connect(gain)
      tone.start(now)
      tone.stop(now+length)
    }
  }
}

export class Cameras {
  constructor(camera) {
    this.camera=camera
    this.origin=camera.position.clone()
    this.rotation=camera.quaternion.clone()
    this.baseRotation=this.rotation.clone()
    // Cameras look down local -Z, unlike a generic Object3D.
    this.goal=new T.PerspectiveCamera()
    this.aim=new T.Vector3()
    this.mode='BATTING'
  }
  reset() {
    this.mode='BATTING'
    this.camera.position.copy(this.origin)
    this.camera.quaternion.copy(this.rotation)
  }
  update(dt,mode,ball,live,hit,remaining,celebrate) {
    const target=this.goal
    if(live && !hit)return
    if(remaining>0) mode=celebrate && remaining>1.55 ? 'OVERVIEW':'BATTING'
    if(mode==='TRACKING' && !hit)mode='BATTING'
    this.mode=mode
    if(mode==='BATTING'){
      target.position.copy(this.origin)
      target.quaternion.copy(this.rotation)
    }else{
      this.aim.set(0,1,-7)
      if(mode==='CLOSE') { target.position.set(-2,4.2,-1);this.aim.set(1,1.4,-12) }
      if(mode==='BROADCAST')target.position.set(-17,7,-6)
      if(mode==='OVERVIEW'){target.position.set(19,23,28);this.aim.set(0,2,-4)}
      if(mode==='TRACKING'){target.position.set(8,9,-20);this.aim.copy(ball)}
      target.lookAt(this.aim)
    }
    const mix=1-Math.exp(-dt*5)
    this.camera.position.lerp(target.position,mix)
    this.camera.quaternion.slerp(target.quaternion,mix)
    if(remaining>0&&remaining<.2)this.reset()
  }
}

export class Effects {
  constructor(scene) {
    const geo=new T.BufferGeometry()
    this.positions=new T.BufferAttribute(new Float32Array(72*3),3)
    this.colors=new T.BufferAttribute(new Float32Array(72*3),3)
    geo.setAttribute('position',this.positions)
    geo.setAttribute('color',this.colors)
    this.particles=new T.Points(geo,new T.PointsMaterial({size:.115,vertexColors:true,
      transparent:true,opacity:.85,depthWrite:false}))
    this.particles.frustumCulled=false
    this.velocity=new Float32Array(72*3)
    this.history=new T.BufferAttribute(new Float32Array(10*3),3)
    const line=new T.BufferGeometry()
    line.setAttribute('position',this.history)
    this.trail=new T.Line(line,new T.LineBasicMaterial({color:0xffecd2,transparent:true,opacity:.48,depthWrite:false}))
    this.trail.frustumCulled=false
    scene.add(this.particles,this.trail)
    this.clear()
  }
  clear(){
    this.particles.visible=this.trail.visible=false
    this.life=this.samples=0
  }
  burst(p,kind,quality) {
    const large=kind==='boundary'||kind==='finish'
    this.life=this.span=large?1.45:.38
    this.count=large?(quality==='HIGH'?72:40):quality==='LOW'?6:14
    const color=new T.Color()
    for(let i=0;i<this.count;i++){
      this.positions.setXYZ(i,p.x,p.y,p.z)
      color.set(large?[0x43ffd4,0xffd555,0xffffff][i%3]:kind==='hit'?0xffef9d:0xc49860)
      this.colors.setXYZ(i,color.r,color.g,color.b)
      this.velocity[i*3]=(Math.random()-.5)*(large?16:3)
      this.velocity[i*3+1]=Math.random()*(large?9:2)
      this.velocity[i*3+2]=(Math.random()-.5)*(large?10:3)
    }
    this.colors.needsUpdate=true
    this.particles.geometry.setDrawRange(0,this.count)
    this.particles.visible=true
  }
  update(dt,p,trail){
    if(trail){
      const a=this.history.array
      a.copyWithin(3,0,a.length-3)
      this.history.setXYZ(0,p.x,p.y,p.z)
      this.history.needsUpdate=true
      this.samples=Math.min(10,this.samples+1)
      this.trail.geometry.setDrawRange(0,this.samples)
    }else this.samples=0
    this.trail.visible=this.samples>1
    this.life=Math.max(0,this.life-dt)
    this.particles.visible=this.life>0
    if(!this.life)return
    for(let i=0;i<this.count;i++){
      this.velocity[3*i+1]-=dt*8
      for(let j=i*3;j<i*3+3;j++)this.positions.array[j]+=this.velocity[j]*dt
    }
    this.positions.needsUpdate=true
    this.particles.material.opacity=this.life/this.span
  }
}

export class Matchday {
  constructor({app,scene,arena,camera,ball,bowler,controls,scorePopup,warn}) {
    Object.assign(this,{app,arena,camera,ball,bowler,controls,scorePopup,warn})
    this.config=preferences({getItem:key=>localStorage.getItem(key)})
    this.cameras=new Cameras(camera)
    this.fx=new Effects(scene)
    this.audio=new Sound(this.config)
    warn('Music',()=>{this.audio.music=new Soundtrack(this.config)})
    this.matchCamera=this.config.camera
    this.history=[]
    this.setup()
    this.apply()
    const wake=()=>warn('Audio',()=>this.audio.wake())
    document.addEventListener('pointerdown',wake)
    document.addEventListener('keydown',wake)
    document.addEventListener('pointerup',wake)
    window.addEventListener('pagehide',e=>{if(!e.persisted)this.audio.music?.dispose()})
    app.addEventListener('click',e=>{
      if(e.target.closest('button,summary'))warn('Audio',()=>this.audio.play('ui'))
    })
  }
  setup() {
    const add=(parent,type,cls,text)=>{
      const node=document.createElement(type)
      node.className=cls
      node.textContent=text
      parent.appendChild(node)
      return node
    }
    const tools=add(this.app,'div','view-tools','')
    const menu=add(tools,'details','view-options','')
    add(menu,'summary','','Settings')
    const form=add(menu,'div','view-form','')
    const inputs={}
    const c=this.config
    function refresh(){
      for(const [key,input] of Object.entries(inputs)) {
        if(input.type==='checkbox')input.checked=c[key]
        else input.value=c[key]
      }
    }
    for(const [key,label] of Object.entries({quality:'Graphics',light:'Light',crowd:'Crowd',
      shadows:'Shadows',resolution:'Resolution',camera:'Camera',cinematic:'Boundary camera',
      effects:'Effects',trail:'Ball trail',replay:'Instant replay',muted:'Mute',volume:'Sound effects',crowdVolume:'Crowd volume',
      musicEnabled:'Background music',masterVolume:'Master',musicVolume:'Menu music',gameplayVolume:'Gameplay music'})) {
      const row=add(form,'label','',label)
      const input=inputs[key]=add(row,options[key]?'select':'input','','')
      input.name=key
      if(options[key]){
        for(const value of options[key])add(input,'option','',key==='resolution'?value+'×':value).value=value
      }else input.type=typeof c[key]==='boolean'?'checkbox':'range'
      if(input.type==='range')input.oninput=()=>input.onchange()
      input.onchange=()=>{
        c[key]=input.type==='checkbox'?input.checked:typeof c[key]==='number'?Number(input.value):input.value
        if(key==='quality')Object.assign(c,presets[c.quality])
        if(key==='muted' && !c.muted)this.warn('Audio',()=>this.audio.wake())
        refresh()
        this.apply(key)
        try { localStorage.setItem(storageKey,JSON.stringify(c)) } catch { /* Session-only. */ }
      }
    }
    refresh()
    this.playButton=add(tools,'button','replay-control','Replay')
    this.playButton.disabled=true
    this.playButton.onclick=()=>this.replaying?this.skip():this.start()
    this.badge=add(this.app,'div','replay-tag','')
    this.badge.hidden=true
    this.hint=add(form,'small','','Camera changes during a ball apply next delivery.  D · Diagnostics')
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){menu.open=false;this.skip()}
    })
    this.menu=menu
  }
  apply(key) {
    if(!key || ['light','shadows','crowd','resolution','quality'].includes(key))
      this.warn('Visual settings',()=>this.arena?.apply(this.config))
    this.warn('Audio',()=>this.audio.sync())
    if(!this.config.effects)this.fx.clear()
    if(!this.config.replay) {
      this.skip()
      if(this.tape){this.tape.reset();this.tape.frames=0}
    }
  }
  ready(root,bat,field=[]) {
    const nodes=[this.ball,this.camera,bat,root,...field,...(this.arena?.bails??[])]
    root.traverse(node=>{if(node.isBone)nodes.push(node)})
    this.bowler.traverse(node=>{if(node.isGroup)nodes.push(node)})
    this.tape=new Replay(nodes)
  }
  get replaying(){return !!this.tape?.playing}
  start(){
    if(this.active || !this.config.replay || !this.tape?.start())return
    this.fx.clear()
    this.menu.open=false
    this.scorePopup.style.visibility='hidden'
    this.controls.inert=true
    this.badge.textContent='REPLAY   /   '+this.tape.result
    this.badge.hidden=false
    this.playButton.textContent='Skip'
    this.app.classList.add('replaying')
  }
  skip(){
    this.tape?.stop()
    this.scorePopup.style.visibility=''
    this.controls.inert=false
    this.badge.hidden=true
    this.playButton.textContent='Replay'
    this.app.classList.remove('replaying')
  }
  begin(laneX, slope=0) {
    // Rotate only the batting view, once, before run-up. Never track the
    // incoming ball or hide the intentional movement of a breaking delivery.
    if(Number.isFinite(laneX)){
      this.cameras.origin.x=laneX
      this.cameras.rotation.setFromAxisAngle(new T.Vector3(0,1,0),Math.atan(slope))
        .multiply(this.cameras.baseRotation)
    }
    this.cameras.reset()
    this.active=true
    this.matchCamera=this.config.camera
    this.tape?.reset()
    this.fx.clear()
    this.playButton.disabled=true
    this.menu.open=false
    this.wicket=false
    this.resetBails()
  }
  resetBails(){
    this.arena?.bails.forEach((b,i)=>{
      b.position.set(i?.125:-.125,1.23,-16)
      b.rotation.z=Math.PI/2
    })
  }
  stop(clear=false){
    if(clear)this.audio.last.clear()
    this.skip()
    this.active=false
    this.wicket=false
    this.tape?.reset()
    if(clear && this.tape)this.tape.frames=0
    this.fx.clear()
    this.resetBails()
    this.cameras.reset()
  }
  event(name,id) {
    this.warn('Audio',()=>this.audio.play(name,id))
    if(this.config.effects && (name==='pitch'||name==='hit'))
      this.fx.burst(this.ball.position,name,this.config.quality)
  }
  finish(result,over){
    this.active=false
    if(this.config.replay)this.tape?.finish(result.result)
    this.wicket=result.wicket
    this.sinceResult=0
    this.celebrate=result.boundary
    if(result.wicket)this.event('wicket',result.deliveryId)
    if(result.boundary)this.event('boundary',result.deliveryId)
    if(result.boundary||result.wicket)this.event(result.wicket?'appeal':'reaction',result.deliveryId)
    if(over)this.event('finish',result.deliveryId)
    if(this.config.effects && (over||result.boundary))
      this.fx.burst(over?{x:0,y:4,z:-10}:this.ball.position,over?'finish':'boundary',this.config.quality)
  }
  frame(dt,moving,hit,cooldown,finished){
    if(this.replaying){
      this.tape.advance(dt)
      if(!this.replaying)this.skip()
      return
    }
    const disabled=Boolean(this.active||!this.config.replay||!this.tape?.frames)
    if(this.playButton.disabled!==disabled)this.playButton.disabled=disabled
    if(finished)this.sinceResult+=dt
    const remaining=finished?Math.max(0,Math.min(cooldown,3-this.sinceResult)):cooldown
    const mode=finished?'BATTING':this.active?this.matchCamera:this.config.camera
    this.cameras.update(dt,mode,this.ball.position,moving,hit,remaining,
      this.config.cinematic && this.celebrate)
    if(this.config.replay && this.active)this.tape?.record(dt)
    this.fx.update(dt,this.ball.position,this.config.trail&&(moving||hit))
    if(this.wicket && this.config.effects && finished) {
      const t=Math.min(1,this.sinceResult*1.75)
      this.arena?.bails.forEach((b,i)=>{
        b.position.set((i?1:-1)*(.125+t*.65),1.23+1.7*t-2.78*t*t,-16-t*.8)
        b.rotation.z=Math.PI/2+6*t
      })
    }else if(this.wicket)this.resetBails()
  }
}
