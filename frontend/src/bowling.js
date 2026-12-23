import {lines,lengths,physics} from './physics.js'
export const lanes=['OUTSIDE_LEG','LEG','LEG_STUMP','STUMPS','OFF','BATTING','OUTSIDE_OFF']
export const depths=['YORKER','FULL','GOOD','SHORT','BOUNCER','TOSS']
export function meter(time){
 const power=1-Math.abs(1-time%2)
 return {power,accuracy:Math.max(0,1-Math.abs(power-.85)*2)}
}
export function delivery(c,time){
 const {power,accuracy}=meter(time)
 const length=c.length==='BOUNCER'?'SHORT':c.length
 return {...c,length,speed:power<.35?'SLOW':power<.6&&c.speed==='FAST'?'MEDIUM':c.speed,
 strength:Math.min(1,Math.max(0,c.strength)),offset:(power-.85)*.6,
 high:length==='TOSS'&&accuracy<.4,bouncer:c.length==='BOUNCER',accuracy}
}
export function target(c){
 const p=lengths[c.length==='BOUNCER'?'SHORT':c.length]
 return {x:lines[c.line],z:physics.contactZ+(c.length==='BOUNCER'?11:p.ahead??0)}
}
export function decide(c,arrival,skill,need,left,wickets,rng){
 const x=arrival.x,pressure=need/Math.max(1,left)
 const risk=Math.min(.95,.24+pressure*.16+skill*.18-wickets*.026)
 const attack=rng()<risk,short=c.length==='SHORT'
 const shot=Math.abs(x)>1.05?'Leave':!attack?'Block':
 short?(arrival.y>1.25?'Hook':x>.18?'Cut':'Pull'):
 c.type.endsWith('SPIN')?'Sweep':rng()<risk*.48?'Lofted':
 x>.08?'Cover drive':x<-.08?'On drive':'Straight drive'
 const movement=c.type==='STRAIGHT'?0:Math.abs(c.strength||0)
 const error=(rng()-.5)*(1.15-skill)*(c.speed==='FAST'?.5:.34)*(1+movement*.5+Math.abs(x)*.2)
 return {shot,at:.52+error,direction:['Cut','Cover drive'].includes(shot)?'RIGHT':['Pull','Hook','Sweep','On drive'].includes(shot)?'LEFT':'STRAIGHT',
 power:attack?(shot==='Lofted'?290+50*rng():240+87*rng()):220}
}
export const shouldRun=(eta,range,skill)=>eta+.32+range/23>2.05+.25*skill
