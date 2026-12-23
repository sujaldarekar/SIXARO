import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../src/field.js'
test('all fields leave space for one live bowler and restrict deep positions',()=>{
 for(const key in F.plans)for(const power of [false,true]){
 const team=F.formation(key,power)
 assert.equal(team.length+1,11)
 assert.ok(team.filter(p=>F.dist(p,F.centre)>18).length<=(power?2:5))
 for(const p of team){
 assert.ok(F.dist(p,F.centre)<29)
 assert.ok(Math.abs(p.x)>2||p.z<-17)
 assert.ok(team.every(q=>q===p||F.dist(p,q)>2))
 }
 }
})
const ground={duration:3,sample:t=>({x:t*5,y:.3,z:-12})}
test('delayed pursuit, bounded movement and one backup',()=>{
 const team=F.formation(),{p}=F.assign(team,ground,.6)
 const before={...p}
 F.move(team,.05)
 assert.equal(F.dist(before,p),0)
 assert.equal(team.filter(q=>q.target).length,2)
 for(let i=0;i<300;i++){const b={...p};F.move(team,1/120);assert.ok(F.dist(b,p)<=9/120+1e-6)}
 assert.ok(F.dist(before,p)>0&&F.dist(p,F.centre)<30)
})
test('seeded drops, low catch confirmation and exclusive grounded pickup',()=>{
 const a=F.random(4),b=F.random(4);assert.equal(a(),b())
 for(const grounded of [true,false]){
 const team=F.formation(),ball={...team[1],y:.45},pos=new F.Possession()
 if(!grounded){assert.equal(pos.take(team,ball,false,20,0,()=>1),'Dropped catch');team[1].dropped=false}
 pos.take(team,ball,grounded,10,1,a)
 assert.equal(pos.catch,!grounded)
 assert.equal(pos.take(team,ball,false,1,1,a),undefined)
 assert.equal(pos.hold(ball,.02),false)
 assert.equal(pos.hold(ball,.6),true)
 }
})
import {launch,broken} from '../src/returns.js'
test('return selects exposed end and requires a live break outside safety',()=>{
 const p=[{to:0,z:3},{to:1,z:5}]
 const a=launch({x:4,y:1,z:-4},p,1,()=>.5)
 assert.equal(a.i,0);assert.equal(a.sample(a.time).z,-16)
 assert.ok(a.sample(a.time/2).y>1)
 assert.ok(broken(0,p,true,true));assert.ok(!broken(0,p,true,false))
 assert.ok(!broken(0,p,false,true));p[0].z=-14.7;assert.ok(!broken(0,p,true,true))
})
import {Running} from '../src/running.js'
test('return cancels early, a pair and a third count only once',()=>{
 const r=new Running(),step=()=>{for(let i=0;i<300;i++)r.step(.01)}
 r.request();r.step(.1);r.cancel();step();assert.equal(r.runs,0)
 r.request();r.request();step();assert.equal(r.runs,1);step();assert.equal(r.runs,2)
 r.request();step();step();assert.equal(r.runs,3)
})
import {delivery,meter,target} from '../src/bowling.js'
import * as Bowl from '../src/physics.js'
test('timed release centres all stump lines, poor release reduces power',()=>{
 for(const line of ['STUMPS','OFF','LEG_STUMP']){
 const c={...Bowl.defaults,line,speed:'FAST'}
 const aim=target(c)
 assert.ok(Math.abs(aim.z+4.9)<1e-6)
 assert.equal(delivery(c,.85).offset,0)
 assert.equal(delivery(c,.1).speed,'SLOW')
 assert.equal(meter(.85).accuracy,1)
 }
})
import {decide,shouldRun} from '../src/bowling.js'
test('pressure, line, difficulty and return time change decisions',()=>{
 const choose=(x,s,n)=>decide(Bowl.defaults,{x},s,n,6,2,()=>.57)
 assert.equal(choose(2,1,8).shot,'Leave')
 assert.equal(choose(0,0,1).shot,'Block')
 assert.notEqual(choose(0,1,20).shot,'Block')
 assert.ok(choose(0,1,10).at<choose(0,0,10).at)
 assert.ok(shouldRun(2,15,1)&&!shouldRun(.5,4,1))
})
import {Match,toss} from '../src/match.js'
const event=(deliveryId,totalRuns=0,wicket=false)=>({deliveryId,totalRuns,battingRuns:totalRuns,legal:true,wicket})
test('toss, strike rotation, break guard, target, defensive victory and duplicates',()=>{
 const m=new Match({play:'Full',first:toss(false,'Bowl'),overs:1})
 m.record(event(1,1));assert.equal(m.current.pair[0],1)
 assert.equal(m.record(event(1,4)),false)
 for(let i=2;i<=6;i++)m.record(event(i))
 assert.equal(m.current.pair[0],0);assert.ok(m.break)
 assert.ok(m.resume());assert.ok(!m.resume());assert.equal(m.current.target,2)
 for(let i=7;i<=12;i++)m.record(event(i))
 assert.equal(m.done,'Victory');assert.equal(m.margin,'1 run')
})
test('all out, tie, successful chase and defending loss',()=>{
 for(const [play,n,result] of [['Bat',0,'Tie'],['Bat',1,'Victory'],['Bowl',1,'Defeat']]){
 const m=new Match({play,target:1,overs:5})
 for(let i=1;i<=10;i++)m.record(event(i,n,!n))
 assert.equal(m.done,result);assert.equal(m.current.balls,n?1:10)
 }
})
import * as G from '../src/season.js'
import {Live} from '../src/live.js'
import {stats7} from '../src/scorebook.js'
import {trajectory,launch as shot} from '../src/shot.js'
test('real contact trajectory, boundary override, single resolution and dead ball',()=>{
 const l=new Live(new Match({...G.base,play:'Bat',seq:2,running:'Manual'}))
 const flight=trajectory({...F.centre,y:.94},shot('STRAIGHT',1))
 assert.equal(flight.runs,6)
 l.hit(flight)
 l.running.runs=2
 const end=l.step(.01,flight.sample(flight.duration),flight,flight.duration,false)
 assert.deepEqual([end.runs,end.boundary],[6,true])
 assert.equal(l.end(1),undefined)
})
test('bouncer is shorter than short and release affects high full toss legality',()=>{
 const hand={x:0,y:2.51,z:8.67}
 const cfg={...Bowl.defaults,line:'STUMPS'}
 const predict=(length,t)=>Bowl.predict(Bowl.release(hand,delivery({...cfg,length},t)))
 assert.ok(predict('BOUNCER',.85).bounce.z>predict('SHORT',.85).bounce.z)
 const o=Bowl.outcome(1,cfg,false,0,true,predict('TOSS',0).arrival,0,0)
 assert.ok(o.noBall&&!o.wicket&&!o.legal)
})
test('bowling, fielding achievements and career survive old saves with no duplicate rewards',()=>{
 const old=G.fresh()
 old.career=G.career(old.profile)
 const d=G.decode(JSON.stringify(old))
 const c={...G.base,play:'Full',first:'Bowl',overs:1,seq:1,target:7,mode:'Career',opposition:0,againstBalls:6}
 const m=new Match(c)
 for(let i=1;i<=6;i++)m.record({...event(i,0,i<3),dismissal:i===1?'Caught':'Run out'})
 m.resume();m.record(event(7,1))
 assert.equal(m.done,'Victory')
 assert.equal(G.finish(d,c,m.current,m.cards[0]).result,'Victory')
 assert.equal(G.finish(d,c,m.current,m.cards[0]),null)
 assert.deepEqual(G.decode(JSON.stringify(d)),d)
 assert.equal(d.field.wickets,1);assert.equal(d.field.catches,1);assert.equal(d.field.runouts,1)
 assert.equal(d.field.dots,6);assert.equal(d.career.played,1)
 assert.equal(d.history.length,1);assert.ok(d.awards[12]&&d.awards[13]&&d.awards[14])
 assert.ok(!/NaN|Infinity/.test(stats7(G.figures())))
})
test('a defended total advances a real tournament fixture and restores its deterministic bracket',()=>{
 const d=G.fresh()
 d.cup=G.cup('IND',4,'Knockout',19)
 const g=G.pending(d.cup)
 const c={...G.base,seq:1,a:g.a,b:g.b,mode:'Tournament',fixture:g.id,overs:2,target:g.first+1,play:'Full',first:'Bat',opposition:2,againstBalls:12}
 const m=new Match(c)
 for(let i=1;i<=24;i++)m.record(event(i,i===1?4:i===13?2:0)),m.resume()
 G.finish(d,c,m.cards[0],m.current)
 assert.equal(d.cup.games[g.id-1].winner,c.a)
 assert.deepEqual(G.decode(JSON.stringify(d)),d)
})
test('keeper takes a ground ball and live return cannot dismiss a grounded runner',()=>{
 const team=F.formation(),p=new F.Possession()
 p.take(team,{...team[0],y:.3},true,5,1,()=>0)
 assert.equal(p.state,'WICKETKEEPER_POSSESSION')
 assert.ok(!broken(1,[{z:5,to:1}],true,true))
})
test('manual run out at throw arrival and safe overthrow',()=>{
 for(const error of [0,1.3]){
 const l=new Live(new Match({...G.base,play:'Bat',seq:1}))
 l.running.request()
 l.returning={time:.4,error,i:0,sample:()=>({x:error,y:.7,z:-16})}
 l.returnAge=.39
 const res=l.step(.02,{},ground,1,false)
 if(!error)assert.equal(res.kind,'Run out')
 else{assert.equal(res,undefined);assert.equal(l.step(.7,{},ground,1,false).kind,'')}
 }
})
test('AI takes only one swing inside the timed window and leaves wide balls',()=>{
 const l=new Live(new Match({...G.base,play:'Bowl',seq:1}))
 assert.equal(l.prepare(),false);l.release();l.power=.85;assert.ok(l.release())
 let count=0
 for(const x of [0,3]){
 l.track(Bowl.defaults,{x,y:.8})
 for(const t of [2,.25,.1,0])l.swing(t,()=>count++)
 }
 assert.equal(count,1)
})

import {relay} from '../src/returns.js'
test('a long return uses an available cutoff while a short return goes directly',()=>{
 const mid={x:10,z:-16,name:'Point'}
 const a=relay({x:26,z:-16,y:1},{i:0},[mid])
 assert.equal(a.mid,mid)
 assert.equal(a.sample(a.time).x,10)
 assert.equal(relay({x:9,z:-16},{i:0},[mid]),null)
})
test('formation transition preserves players, limits movement and respects powerplay',()=>{
 const l=new Live(new Match({...G.base,seq:1,overs:1,play:'Bowl'}))
 const initial=new Map(l.field.map(p=>[p,{...p}]))
 l.plan='Spin';l.arrange();l.recover(.01)
 assert.ok(l.field.every(p=>initial.has(p)&&F.dist(p,initial.get(p))<.1))
 assert.equal(l.field.length,10)
 assert.ok(new Live(new Match({...G.base,seq:2,overs:10,play:'Full'})).powerplay)
})
test('ground collection delays a break and gives the runner time to ground',()=>{
 const l=new Live(new Match({...G.base,seq:2,play:'Bat'}))
 l.running.request()
 l.running.players[1].z=-14.4;l.running.speed=10
 l.returning={time:.4,error:.5,i:0,sample:()=>({x:.5,y:.7,z:-16})}
 l.returnAge=.4
 assert.equal(l.step(.01,{},ground,2,false),undefined)
 assert.equal(l.pos.state,'WICKETKEEPER_POSSESSION')
 assert.equal(l.step(.14,{},ground,2,false).kind,'')
})
test('completed no-ball runs do not advance the legal count or trigger a catch',()=>{
 const m=new Match({...G.base,target:15,play:'Bat'})
 const o=Bowl.outcome(1,Bowl.defaults,true,2,true,{bounced:false,y:2},0,0)
 m.record(o,{direction:'LEFT',power:.3})
 assert.deepEqual([m.current.runs,m.current.balls,m.current.wickets],[3,0,0])
})
test('diving catch stays live before confirmation and airborne drop is not a wicket',()=>{
 const l=new Live(new Match({...G.base,seq:1,play:'Bat'}))
 const b={x:l.field[2].x+1.25,z:l.field[2].z,y:.6}
 l.rng=()=>0
 const f={...ground,sample:()=>({...b,vx:1,vy:1,vz:2})}
 l.step(.01,b,f,1,false)
 assert.equal(l.pos.owner.state,'DIVING')
 assert.equal(l.step(.1,b,f,1,false),undefined)
 assert.equal(l.step(.5,b,f,1,false).kind,'Caught')
 assert.equal(l.pos.state,'DEAD_BALL')
})
