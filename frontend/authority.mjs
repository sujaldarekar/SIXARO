// Only trusted game code is compiled. Network values enter through typed commands.
import fs from 'node:fs'
import vm from 'node:vm'
import readline from 'node:readline'
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as Bowl from './src/physics.js'
import * as Motion from './src/animation.js'
import * as Shot from './src/shot.js'
import {AssetManager} from './src/asset-manager.js'
import {ASSET_MANIFEST} from './src/asset-manifest.js'
import {Live} from './src/live.js'
import {Match} from './src/match.js'
import {plans} from './src/field.js'
import {lanes,depths} from './src/bowling.js'
import {choices,base} from './src/season.js'
import {role} from './src/duel.js'
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1})
const bytes=fs.readFileSync(new URL('./public/models/batter.glb',import.meta.url))
const model=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const element=()=>({style:{setProperty(){}},querySelector:element,appendChild(){},addEventListener(){},animate:()=>({cancel(){}})})
const env=vm.createContext({Bowl,Motion,Shot,AssetManager,ASSET_MANIFEST,Live,performance,
 THREE:{...THREE,WebGLRenderer:class{shadowMap={};setSize(){}setPixelRatio(){}render(){}}},
 GLTFLoader:class{async loadAsync(){return model}},
 window:{innerWidth:1280,innerHeight:720,devicePixelRatio:1,addEventListener(){}},
 document:{createElement:element,querySelector:element},requestAnimationFrame(){},WebSocket:class{}})
const source=fs.readFileSync(new URL('./src/main.js',import.meta.url),'utf8').replace(/^import .*$/gm,'')
vm.runInContext(source,env)
await new Promise(r=>setImmediate(r))
const game=vm.runInContext(`({
 start(m){
  if(!batter||!swingAction)throw Error('Model unavailable')
  shell={flow:{accepts:()=>true},ball(o,s){m.record(o,s);return m.break||m.done}}
  live=new Live(m);webcamCalibration.adaptive=true
  newMatch();deliveryId=m.last;configureBowling(m.c);startBowling()
 },
 get l(){return live},
 get id(){return deliveryId},
 get moving(){return ballMoving&&!ballWasHit&&!deliveryCompleted&&!attempted},
 tick(dt){stepGame(dt)},
 release(){if(live.release())beginBowlerDelivery()},
 swing(a){playSwing('WEBCAM',a.direction,{swing_speed:a.speed,power_speed:a.speed,recognition_ms:0,capture_ms:Date.now()-a.lag})},
 snapshot(){
 const pos=ball.position
 return {id:deliveryId,waiting:live.waiting,power:live.power,choice:live.choice,plan:live.plan,pp:live.powerplay,
  ball:pos.toArray(),velocity:ballWasHit?[outgoing.vx,outgoing.vy,outgoing.vz]:[incoming?.vx,incoming?.vy,incoming?.vz],
  delivery,contact:!!impact,shot:shotResult?.finalPower??0,spin:incoming?.spin??0,moving:ballMoving,hit:ballWasHit,
  field:live.field.map(p=>[p.name,p.x,p.z,p.yaw,p.state,p.speed]),running:live.running,
  owner:live.pos.owner?.name,phase:live.pos.state,primary:live.primary?.p.name,throwing:!!live.returning,
  message:live.message,result:lastResult,done:deliveryCompleted,batTime:swingAction.isRunning()?swingAction.time:null,
  bowler:bowler.position.toArray(),bones:rig.map(p=>p.quaternion.toArray()),status:bowlerState}
 }
})`,env)
env.rig=vm.runInContext('(()=>{const a=[];bowler.traverse(p=>{if(p.isGroup)a.push(p)});return a})()',env)
let m,breakTime=0
function command(a){
 const l=game.l
 if(m.break||m.done||a.id!==game.id)return false
 const bat=role(m.current,a.seat)==='bat'
 if(bat){
  if(a.type==='swing'&&game.moving&&['LEFT','RIGHT','STRAIGHT'].includes(a.direction)&&Number.isFinite(a.speed)&&a.speed>=0&&a.speed<=400){
   game.swing(a);return true
  }
  if(l.primary&&!l.finish&&!l.auto&&['run','cancel'].includes(a.type)){
   l.running[a.type==='run'?'request':'cancel']();return true
  }
 }else if(l.waiting){
  if(a.type==='meter'){
   if(l.power!=null)l.power=Math.max(0,l.power-a.lag/1000)
   game.release();return true
  }
  if(a.type==='aim'){
   const options={plan:Object.keys(plans),line:lanes,length:depths,type:choices.type,speed:choices.speed}
   if(a.key==='strength'?Number.isFinite(a.value)&&a.value>=0&&a.value<=1:Object.hasOwn(options,a.key)&&options[a.key].includes(a.value)){
    if(a.key==='plan'){l.plan=a.value;l.arrange()}else l.choice[a.key]=a.value
    return true
   }
  }
 }
 return false
}
for await(const line of readline.createInterface({input:process.stdin})){
 const msg=JSON.parse(line)
 if(msg.init){
  m=new Match({...base,...msg.init,seq:1,duel:true,play:'Full',difficulty:'NORMAL'})
  game.start(m)
 }
 const accepted=msg.inputs.map(command)
 if(m.break){
  breakTime+=msg.dt
  if(breakTime>=3){m.resume();game.start(m)}
 }else if(!m.done)game.tick(msg.dt)
 const state={...game.snapshot(),cards:m.cards,doneMatch:m.done||null,margin:m.margin,break:!!m.break,accepted}
 process.stdout.write(JSON.stringify(state,(k,v)=>typeof v==='number'?Math.round(v*10000)/10000:v)+'\n')
}
