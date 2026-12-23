import {dist} from './field.js'
export const ends=[{x:0,z:-16,crease:-15},{x:0,z:6,crease:5}]
export function launch(b,runners,skill,rng,receivers=[],speedBase=20){
 const speed=speedBase+6*skill
 const choices=ends.map((end,i)=>{
 const time=Math.max(.16,dist(b,end)/speed)
 const runner=runners.find(p=>p.to===i)
 const left=runner?Math.abs(end.crease-runner.z)/9:0
 const ready=receivers[i]&&dist(receivers[i],end)<1.6
 return {end,time,i,advantage:left-time+(ready?.12:0)}
 })
 const {end,time,i}=choices.sort((a,b)=>b.advantage-a.advantage)[0]
 const error=(rng()-.5)*(1.95-1.3*skill)*Math.min(1,time+.2)
 const start={...b},vy=(.74-b.y)/time+4.9*time
 return {i,time,error,sample(t){
 return {x:start.x+(error-start.x)*t/time,y:start.y+vy*t-4.9*t*t,z:start.z+(end.z-start.z)*t/time}
 }}
}
// On a deep return, cut off the long throw at an available teammate.
export function relay(b,a,field,thrower){
 const end=ends[a.i],length=dist(b,end)
 if(length<24)return null
 const mid=field.filter(p=>p!==thrower&&!p.target&&p.name!=='Keeper'&&dist(b,p)>6&&dist(p,end)>6&&dist(b,p)+dist(p,end)<length+2)
 .sort((p,q)=>Math.abs(dist(p,b)-length/2)-Math.abs(dist(q,b)-length/2))[0]
 if(!mid)return null
 const time=dist(b,mid)/22,start={...b}
 return {time,mid,sample(t){
 const u=t/time
 return {x:start.x+(mid.x-start.x)*u,z:start.z+(mid.z-start.z)*u,y:start.y+(1.36-start.y)*u+4.9*t*(time-t)}
 }}
}
export function broken(i,players,live,hit){
 return live&&hit&&players.some(p=>p.to===i&&(p.z-ends[i].crease)*(i?-1:1)>.45)
}
