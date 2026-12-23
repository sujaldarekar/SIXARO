import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {role,standings,remember,validPair} from '../src/duel.js'
import {Connection,endpoint,Replica,validPacket} from '../src/connection.js'
import {Match} from '../src/match.js'
import {Live} from '../src/live.js'
import {base} from '../src/season.js'
import {Object3D} from 'three'

const players=[{name:'A',team:'IND'},{name:'B',team:'AUS'}]
test('private identities must be distinct and use separate teams',()=>{
 assert.ok(validPair(players))
 for(const p of [{team:'AUS',name:'a'}, {team:'IND',name:'Bob'}, {team:'AUS',name:'<button>'}])
  assert.ok(!validPair([players[0],p]))
})
test('local mode has a human meter on both sides, never an AI swing',()=>{
 for(const first of ['Bat','Bowl']){
  const m=new Match({...base,play:'Full',first,duel:true})
  const l=new Live(m)
  assert.equal(l.prepare(),false)
  assert.equal(l.waiting,true)
  l.release();l.power=.85
  assert.ok(l.release())
  l.track(l.selected,{x:0,y:1})
  assert.equal(l.intent,null)
  assert.equal(role(m.current,0),first.toLowerCase())
 }
})
test('only role inputs leave the client, stale or paused interactions do not',()=>{
 const net=new Connection('',()=>{}),sent=[]
 net.send=(type,data)=>sent.push({type,data})
 net.state={id:5,cards:[{batting:true}]};net.seat=0
 net.input('meter');net.swing('LEFT',800)
 assert.deepEqual(sent,[{type:'swing',data:{id:5,speed:400,direction:'LEFT'}}])
 net.paused=true;net.input('run');net.paused=false;net.state.break=true;net.input('run')
 assert.equal(sent.length,1)
})
test('only private LAN permits plain WebSocket, camera endpoint is isolated',()=>{
 assert.equal(endpoint('ws://192.168.1.20:8770',false),'ws://192.168.1.20:8770/match')
 assert.equal(endpoint('wss://example.org',true),'wss://example.org/match')
 for(const [u,publicMode] of [['ws://example.org',false],['ws://127.0.0.1:8765',false],['ws://localhost:8770',true]])assert.throws(()=>endpoint(u,publicMode))
})
test('private history records scores and figures once and swaps the first innings correctly',()=>{
 const cards=[{batting:false,runs:10,wickets:3,runouts:1},{batting:true,runs:11,wickets:1,runouts:0}]
 let rows=remember([],'one',players,cards)
 rows=remember(rows,'one',players,cards)
 const s=standings(rows)
 assert.equal(s.get('A').wins,1);assert.equal(s.get('B').losses,1)
 assert.deepEqual(s.get('A').spell,{w:2,cost:10})
 assert.equal(s.get('A').versus.get('B').wins,1)
 assert.equal(s.get('B').best,10)
})
test('server uses GLB contact, correct roles, frozen result and two complete innings',()=>{
 const cmds=[]
 for(let step=0;step<1250;step++){
  const i=Math.floor(step/100),n=step%100,seat=i<6?1:0
  const inputs=[]
  if(n===0)inputs.push({id:i,type:'aim',key:'type',value:'STRAIGHT',seat})
  if(n===1||n===10)inputs.push({id:i,seat,type:'meter',lag:0})
  if(i===0&&n===14)inputs.push({id:1,seat,type:'swing',speed:300,direction:'STRAIGHT'})
  cmds.push({dt:.1,inputs,init:step?null:{first:'Bat',overs:1}})
 }
 const run=()=>spawnSync(process.execPath,[fileURLToPath(new URL('../authority.mjs',import.meta.url))],{
 input:cmds.map(c=>JSON.stringify(c)).join('\n')+'\n',maxBuffer:20000000,encoding:'utf8'})
 let out=run()
 assert.equal(out.status,0,out.stderr)
 const states=out.stdout.trim().split('\n').map(l=>JSON.parse(l))
 assert.ok(states.some(s=>s.break))
 const packet=state=>({type:'state',v:1,match:'test',seq:1,state})
 assert.ok(states.every(s=>validPacket(packet(s))))
 assert.ok(!validPacket(packet({...states.at(-1),margin:'invalid'})))
 assert.deepEqual(states.at(-1).cards.map(c=>c.balls),[6,6])
 assert.equal(states.at(-1).doneMatch,'Tie')
 assert.equal(states[14].accepted[0],false)
 const index=states.findIndex(s=>s.moving&&s.ball[2]<-7)
 assert.ok(index>0)
 const action={id:1,seat:0,type:'swing',speed:285,direction:'STRAIGHT',lag:0}
 cmds[index+1].inputs=[action,action]
 cmds.length=100
 out=run();assert.equal(out.status,0,out.stderr)
 const shot=out.stdout.trim().split('\n').map(l=>JSON.parse(l))
 assert.deepEqual(shot[index+1].accepted,[true,false])
 assert.ok(shot.some(s=>s.contact&&s.shot>0&&s.primary&&s.field.length===10))
 const s=shot.find(s=>s.hit)
 const replica=new Replica(),b=new Object3D(),bowler=new Object3D(),live={pos:{}}
 replica.push(s);replica.apply(live,b,bowler,s.bones.map(()=>new Object3D()))
 assert.deepEqual(b.position.toArray(),s.ball)
 assert.equal(live.primary.p.name,s.primary)
 assert.equal(live.running.players.length,2)
})
