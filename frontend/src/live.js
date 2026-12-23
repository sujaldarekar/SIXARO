import {formation,assign,move,returnField,Possession,random,dist,centre} from './field.js'
import {Running} from './running.js'
import {launch,broken,ends,relay} from './returns.js'
import {decide,shouldRun,delivery} from './bowling.js'

export class Live{
 constructor(match){
 this.m=match
 const c=match.c
 this.skill=[.2,.45,.7,.95][['EASY','NORMAL','HARD','EXPERT'].indexOf(c.difficulty)]
 this.rng=random(c.seq*113+Math.floor(Math.random()*65536))
 this.choice={line:'STUMPS',length:c.length,type:c.type,speed:c.speed,strength:.5}
 this.plan='Balanced'
 this.reset()
 }
 get bowling(){return !this.m.current.batting}
 reset(){
 this.running=new Running()
 this.pos=new Possession()
 this.relayed=false;this.collection=null;this.recalled=false;this.age=0;this.returning=null;this.primary=null;this.intent=null
 this.field=this.form()

 this.finish=null;this.message='';this.power=null;this.waiting=false
 }
 form(){
 const s=this.m.current
 this.powerplay=this.m.c.overs>=5&&s.balls<6*Math.ceil(this.m.c.overs*.3)
 const team=formation(this.plan,this.powerplay)
 return team
 }
 recover(dt){
  returnField(this.field,dt)
 }
 arrange(){
  const desired=this.form()
  const keep=new Set(desired.map(p=>p.name))
  const free=this.field.filter(p=>!keep.has(p.name))
  this.field=desired.map(q=>{
   const same=this.field.find(p=>p.name===q.name)
   if(same)return same
   free.sort((a,b)=>dist(a,q)-dist(b,q))
   return Object.assign(free.shift(),{name:q.name,home:q.home,target:q.home,state:'RETURNING',pace:9,delay:0,returning:true})
  })
 }
 prepare(){
 if(this.waiting)return false
 const previous=this.field
 this.reset()
 if(previous){
  this.field=previous;this.arrange()
  const ordered=this.field
  this.field=this.form()
  this.field.forEach((p,i)=>{
   const q=ordered[i]
   if(dist(p,q)>.05)Object.assign(p,{x:q.x,z:q.z,yaw:q.yaw,target:p.home,delay:0,pace:9,state:'RETURNING',returning:true})
  })
 }
 this.waiting=this.bowling||!!this.m.c.duel
 return !this.waiting
 }
 release(){
 if(!this.waiting)return false
 if(this.power==null){this.power=0;return false}
 this.selected=delivery(this.choice,this.power)
 this.message='Accuracy '+Math.round(100*this.selected.accuracy)+'%'
 this.waiting=false
 return true
 }
 track(c,arrival){
 if(this.m.c.duel||!this.bowling||!arrival)return
 const s=this.m.current
 this.intent=decide(c,arrival,this.skill,s.target?s.target-s.runs:6,Math.max(1,this.m.c.overs*6-s.balls),s.wickets,this.rng)
 }
 swing(eta,play){
 const a=this.intent
 if(!a||a.sent||eta==null||eta>a.at)return
 a.sent=true
 this.message=a.shot
 if(a.shot!=='Leave')play('AI',a.direction,{swing_speed:a.power})
 }
 hit(flight){
 for(const p of this.field){
  p.target=null;p.returning=false;p.state='READY'
 }
 this.primary=assign(this.field,flight,this.skill)
 this.auto=(!this.m.c.duel&&this.bowling)||this.m.c.running!=='Manual'
 for(const p of this.field)if(!p.target)p.delay=.4-.2*this.skill
 this.message=this.primary.p.name+' chasing'
 if(this.auto&&shouldRun(this.primary.eta,dist(this.primary.target,centre),this.skill))this.running.request()
 }
 end(runs,kind='',boundary=false,slot=0){
 if(this.finish)return
 this.pos.state='DEAD_BALL';this.pos.owner=null
 return this.finish={runs,kind,boundary,slot}
 }
 step(dt,b,flight,time,noBall){
 const pos=this.pos,r=this.running
 this.age+=dt
 r.step(dt)
 move(this.field,dt)
 if(r.runs&&flight.firstGround&&time>=flight.firstGround.time&&this.m.current.target&&this.m.current.runs+r.runs>=this.m.current.target)return this.end(r.runs)
 if(this.auto&&!r.active&&r.runs>0&&this.primary.eta-this.age>1.8&&pos.state==='FREE')r.request()
 if(pos.owner){
 if(!pos.hold(b,dt))return
 if(pos.catch&&!noBall)return this.end(0,'Caught')
 if(!r.active&&!r.next)return this.end(r.runs)
 const direct=launch(b,r.players,this.skill,this.rng,[this.field[0],this.bowler])
 this.returning=(!this.relayed&&relay(b,direct,this.field,pos.owner))||direct
 pos.owner.state='THROWING'
 this.message=this.returning.mid?'Relay to '+this.returning.mid.name:'Throw to '+(this.returning.i?'bowler':'keeper')
 pos.owner=null;pos.state='THROW_IN_FLIGHT'
 this.returnAge=0
 return
 }
 if(this.returning){
 const a=this.returning
 this.returnAge+=dt
 Object.assign(b,a.sample(Math.min(this.returnAge,a.time)))
 if(this.returnAge<a.time)return
 if(a.mid){
  this.relayed=true
  pos.state='FIELDER_POSSESSION';pos.owner=a.mid;pos.wait=.22;pos.catch=false
  a.mid.state='CATCHING';this.returning=null
  return
 }
 const direct=Math.abs(a.error)<.31
 const receiver=a.i?this.bowler:this.field[0]
 const collected=receiver&&dist(receiver,ends[a.i])<1.55&&Math.abs(a.error)<.8
 if(collected&&!direct&&!this.collection){
  this.collection={i:a.i,delay:.12}
  pos.state=a.i?'FIELDER_POSSESSION':'WICKETKEEPER_POSSESSION'
  this.message=a.i?'Bowler collects':'Keeper collects'
 }
 if(this.collection){
  this.collection.delay-=dt
  b.x=a.error*Math.max(0,this.collection.delay/.12)
  if(this.collection.delay>0)return
 }
 if(!direct&&!collected&&!this.collection){
 this.message='Overthrow'
 if(this.returnAge<a.time+.65){
 Object.assign(b,a.sample(this.returnAge));b.y=Math.max(.28,b.y)
 if(dist(b,centre)>=30)return this.end(r.runs+4,'',true)
 return
 }
 }else{
 this.message=direct?'Direct hit':a.i?'Bowler collects':'Keeper collects'
 if(broken(a.i,r.players,true,true)){
 const index=r.players.findIndex(p=>p.to===a.i)
 return this.end(r.runs,'Run out',false,index^(r.runs%2))
 }
 }
 return this.end(r.runs)
 }
 const p=flight.sample(time,{})
 if(time>=flight.duration&&!flight.crossed&&!this.recalled){
  this.recalled=true
  const a=this.primary?.p
  if(a)a.target=p
 }
 if(flight.crossed&&time>=flight.duration)return this.end(flight.runs,'',true)
 const grounded=!!flight.firstGround&&time>=flight.firstGround.time
 const note=pos.take(this.field,b,grounded,Math.hypot(p.vx,p.vy,p.vz),this.skill,this.rng)
 if(note){
 this.message=note
 if(note==='Dropped catch'){
  const q=this.field.find(p=>p.state==='BACKING_UP')
  if(q)q.target=flight.sample(flight.duration,{})
 }
}
 if(this.age>flight.duration+5&&!pos.owner)return this.end(r.runs)
 }
}
