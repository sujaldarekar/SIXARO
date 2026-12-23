import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Cameras, Effects, Matchday, Replay, Sound, defaults, options, preferences, presets} from '../src/presentation.js'

test('five camera presets aim forward, lock before contact and reset after celebration',()=>{
  const camera=new T.PerspectiveCamera()
  camera.position.set(0,9,17)
  camera.lookAt(0,2,-6)
  const view=new Cameras(camera), ball=new T.Vector3(1,2,3)
  for(const mode of options.camera){
    view.update(5,mode,ball,false,true,0,false)
    assert.equal(view.mode,mode)
    const target=mode==='BATTING'?new T.Vector3(0,2,-6):view.aim.clone()
    assert.ok(camera.getWorldDirection(new T.Vector3()).dot(target.sub(camera.position).normalize())>.999)
    const frozen=camera.clone()
    view.update(.1,'CLOSE',ball,true,false,0,false)
    assert.ok(camera.position.equals(frozen.position) && camera.quaternion.equals(frozen.quaternion))
  }
  view.update(.1,'TRACKING',ball,false,false,2,false)
  assert.equal(view.mode,'BATTING')
  view.update(.1,'TRACKING',ball,false,false,2,true)
  assert.equal(view.mode,'OVERVIEW')
  view.update(.1,'TRACKING',ball,false,false,.1,true)
  assert.ok(camera.position.equals(view.origin) && camera.quaternion.equals(view.rotation))
})

test('bounded replay restores exact pose including rotation and scale on overflow',()=>{
  const obj=new T.Object3D(), tape=new Replay([obj])
  for(let i=0;i<900;i++){
    obj.rotation.x=i/100
    obj.scale.x=1+i
    tape.record(.05)
  }
  tape.finish('DOT')
  assert.equal(tape.frames,450)
  const live=obj.clone()
  assert.ok(tape.start())
  assert.equal(obj.scale.x,1)
  tape.advance(60)
  assert.ok(!tape.playing && obj.scale.equals(live.scale) && obj.quaternion.equals(live.quaternion))
})

test('graphics storage validates preset fields and survives corrupt or denied storage',()=>{
  for(const quality of options.quality){
    const data={...defaults,quality,...presets[quality]}
    assert.deepEqual(preferences({getItem:()=>JSON.stringify(data)}),data)
  }
  for(const raw of ['{','null','{"resolution":90,"camera":"bad","effects":1,"volume":120}'])
    assert.deepEqual(preferences({getItem:()=>raw}),defaults)
  assert.deepEqual(preferences({getItem(){throw Error()}}),defaults)
})

test('effects expire, trail stays bounded and disabling replay restores controls',()=>{
  const fx=new Effects(new T.Scene()),p=new T.Vector3()
  for(const name of ['pitch','hit','boundary']){
    fx.burst(p,name,'HIGH')
    assert.ok(fx.particles.visible)
    for(let i=0;i<20;i++)fx.update(.1,p,true)
    assert.equal(fx.samples,10)
    assert.ok(!fx.particles.visible && fx.trail.visible)
    fx.clear()
    assert.ok(!fx.trail.visible)
  }
  const m=Object.assign(Object.create(Matchday.prototype),{
    fx,config:{effects:false,replay:false},warn(){},controls:{inert:true},
    tape:new Replay([new T.Object3D()]),scorePopup:{style:{}},badge:{},playButton:{},app:{classList:{remove(){}}}
  })
  m.tape.frames=3
  m.apply('replay')
  assert.ok(!m.controls.inert && !m.tape.frames)
})

test('boundary and wicket feedback follows outcomes and clears before next delivery',()=>{
  const events=[], ball=new T.Object3D(), bail=new T.Object3D()
  const m=Object.assign(Object.create(Matchday.prototype),{
    config:{...defaults,cinematic:true},ball,arena:{bails:[bail]},menu:{},playButton:{},
    cameras:new Cameras(new T.PerspectiveCamera()),fx:new Effects(new T.Scene()),
    audio:{play:(name,id)=>events.push([name,id])},warn:(_,fn)=>fn()
  })
  m.begin()
  m.finish({deliveryId:1,boundary:true},false)
  m.frame(.1,false,false,3,true)
  assert.equal(m.cameras.mode,'OVERVIEW')
  assert.ok(m.fx.particles.visible)
  m.begin()
  assert.equal(m.cameras.mode,'BATTING')
  assert.ok(!m.fx.particles.visible)
  m.finish({deliveryId:2,wicket:true},false)
  m.frame(.1,false,false,3,true)
  assert.ok(bail.position.y>1.23)
  m.begin()
  assert.equal(bail.position.y,1.23)
  assert.deepEqual(events,[['boundary',1],['reaction',1],['wicket',2],['appeal',2]])
})

test('suspended audio resumes on interaction, respects gains and deduplicates per event',t=>{
  let starts=0,resumes=0
  const param=()=>({setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}})
  const node=()=>({connect:n=>n,start(){starts++},stop(){},frequency:param(),gain:param(),Q:{}})
  globalThis.window={AudioContext:class {
    state='suspended'; sampleRate=16; currentTime=0
    resume(){resumes++;return Promise.resolve()}
    createGain=node; createBufferSource=node; createBiquadFilter=node; createOscillator=node
    createBuffer(){return {getChannelData:()=>new Float32Array(32)}}
  }}
  t.after(()=>{delete globalThis.window})
  const sound=new Sound({...defaults,muted:true})
  sound.wake()
  assert.equal(starts,0)
  sound.config.muted=false
  sound.wake()
  assert.equal(resumes,1)
  assert.equal(starts,1)
  assert.equal(sound.master.gain.value,.35)
  assert.equal(sound.crowd.gain.value,.048)
  for(const name of ['pitch','hit','turf','wicket','boundary','reaction','appeal']){
    const before=starts
    sound.play(name,1)
    const after=starts
    assert.ok(after>before)
    sound.play(name,1)
    assert.equal(starts,after)
  }
  sound.config.muted=true
  sound.sync()
  assert.equal(sound.master.gain.value,0)
  const before=starts
  sound.play('hit',2)
  assert.equal(starts,before)
})
