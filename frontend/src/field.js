// Relative to the striker. Positive X is off, positive Z is down the track.
export const posts={
 Keeper:[0,-4.35],Slip:[3,-6],Second:[5,-5],Gully:[8,-4],Point:[13,0],Cover:[11,8],Extra:[7,12],MidOff:[5,17],MidOn:[-5,17],Midwicket:[-12,8],Square:[-14,0],Fine:[-12,-22],Third:[13,-23],DeepCover:[23,13],LongOff:[7,26],LongOn:[-7,26],DeepMid:[-22,14],DeepSquare:[-26,-2]}
export const plans={
 Balanced:'Slip Point Cover MidOff MidOn Midwicket Square Fine Third',
 Attacking:'Slip Second Gully Point Extra MidOff MidOn Square Fine',
 Defensive:'Point Cover MidOff MidOn Square Fine Third DeepMid DeepCover',
 Boundary:'Point Cover Midwicket Square LongOff LongOn DeepCover Fine Third',
 Fast:'Slip Second Point Cover MidOn MidOff Fine Third DeepSquare',
 Spin:'Slip Point Extra MidOn Square DeepMid LongOff DeepCover Fine',
 Powerplay:'Slip Gully Point Cover MidOn MidOff Square Fine Third'}
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const centre={x:0,z:-12.9}
export function formation(name='Balanced',power=false){
 const names=['Keeper',...plans[power?'Powerplay':name].split(' ')]
 return names.map(name=>{
  const [x,z]=posts[name],home={x,z:z+centre.z}
  return {name,home,...home,state:'READY',speed:0,yaw:Math.atan2(-x,-z)}
 })
}
export function assign(team,flight,skill){
 const delay=.43-.23*skill, pace=7+2*skill
 const candidates=team.map(p=>{
  let target,eta
  for(let t=delay;t<flight.duration+.1;t+=.1){
   target=flight.sample(Math.min(t,flight.duration),{})
   eta=delay+.19+dist(p,target)/pace
   if(eta<=t+.1*skill&&target.y<2.45)break
  }
  target??=flight.sample(flight.duration,{})
  return {p,target,eta:eta??delay+dist(p,target)/pace}
 }).sort((a,b)=>a.eta-b.eta)
 candidates.slice(0,2).forEach(({p,target},i)=>Object.assign(p,{target:i?{x:target.x+2.4,z:target.z+1}:target,delay,pace,state:i?'BACKING_UP':'REACTING'}))
 return candidates[0]
}
export function returnField(team,dt){
 for(const p of team){
  if(p.state==='READY')continue
  if(!p.returning){
   p.returning=true
   p.target=p.home;p.state='RETURNING';p.delay=0;p.pace=9
  }
  if(dist(p,p.home)<.04){p.target=null;p.state='READY';p.speed=0}
 }
 move(team,dt)
}
export function move(team,dt){
 for(const p of team){
  if((p.delay-=dt)>0||!p.target)continue
  if(p.state==='REACTING')p.state='CHASING'
  const d=dist(p,p.target),goal=Math.min(p.pace,Math.sqrt(36*d))
  p.speed+=Math.max(-24*dt,Math.min(23*dt,goal-p.speed))
  const angle=Math.atan2(p.target.x-p.x,p.target.z-p.z),a=angle-p.yaw
  p.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,12*dt)
  const step=Math.min(d,p.speed*dt),next={x:p.x+Math.sin(angle)*step,z:p.z+Math.cos(angle)*step}
  if(dist(next,centre)>=29.55)continue
  const obstacle=team.find(q=>q!==p&&dist(next,q)<.85)
  if(!obstacle)Object.assign(p,next)
  else{
   const side={x:p.x+Math.cos(angle)*step,z:p.z-Math.sin(angle)*step}
   if(dist(side,centre)<29.55&&!team.some(q=>q!==p&&dist(side,q)<.8))Object.assign(p,side)
  }
 }
}
export function random(seed){
 return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}
export class Possession{
 state='FREE'
 take(team,b,grounded,speed,skill,rng){
  if(this.state!=='FREE'||b.y<.2||dist(b,centre)>=30)return
  for(const p of team){
   const d=dist(b,p),dive=d>1
   if(p.delay>0||p.dropped&&!grounded||d>1.72||b.y>(dive?1.15:2.45)||dist(p,centre)>29.45)continue
   if(!grounded&&rng()>.86+.13*skill-.18*Number(dive)-.012*p.speed-.006*speed){
    p.dropped=true
    return 'Dropped catch'
   }
   this.owner=p
   this.state=p.name==='Keeper'?'WICKETKEEPER_POSSESSION':'FIELDER_POSSESSION'
   this.catch=!grounded
   p.target=null
   p.state=dive?'DIVING':grounded?'PICKING_UP':'CATCHING'
   this.wait=dive?.56:.32
   return dive?(grounded?'Diving stop':'Diving catch'):grounded?'Pickup':b.y>1.8?'High catch':b.y<.7?'Low catch':p.speed>1?'Running catch':'Standing catch'
  }
 }
 hold(b,dt){
  const p=this.owner
  if(!p)return false
  const t=Math.min(1,dt*16)
  b.x+=(p.x+.32*Math.cos(p.yaw)-b.x)*t
  b.y+=(1.36-b.y)*t
  b.z+=(p.z-.32*Math.sin(p.yaw)-b.z)*t
  return (this.wait-=dt)<=0
 }
}
