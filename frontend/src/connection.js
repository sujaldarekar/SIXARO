import {role,validPair,validName} from './duel.js'

// Refuse malformed room and scorecard data before it can reach the presentation layer.
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<1000000
const numbers=(obj,keys)=>obj&&keys.split(' ').every(k=>count(obj[k]))
const vector=(v,size)=>Array.isArray(v)&&v.length===size&&v.every(Number.isFinite)
function validCard(c){
 return numbers(c,'runs balls wickets batRuns fours sixes catches runouts stand bowler target')&&
 typeof c.batting==='boolean'&&vector(c.pair,2)&&c.pair.every(count)&&
 Array.isArray(c.lineup)&&c.lineup.length===11&&c.lineup.every(b=>numbers(b,'balls runs')&&['','Caught','Bowled','Run out'].includes(b.out))&&
 Array.isArray(c.attack)&&c.attack.length===5&&c.attack.every(p=>numbers(p,'balls runs wickets'))
}
export function validPacket(m){
 if(m?.v!==1||!Number.isSafeInteger(m.seq)||typeof m.match!=='string')return false
 if(m.type==='room'){
  const p=m.players
  return Array.isArray(p)&&[1,2].includes(p.length)&&p.every(x=>validName(x?.name))&&
   (p.length===1||validPair(p))&&count(m.overs)&&m.overs>=1&&m.overs<=50&&
   ['Manual','Assisted'].includes(m.running)&&['lobby','toss','play','finished'].includes(m.stage)&&
   (m.stage==='lobby'||(p.length===2&&[0,1].includes(m.toss)))&&
   (!['play','finished'].includes(m.stage)||['Bat','Bowl'].includes(m.first))
 }
 if(m.type==='identity')return [0,1].includes(m.seat)&&typeof m.token==='string'&&typeof m.player==='string'
 if(m.type!=='state')return ['error','ended','pong'].includes(m.type)
 const s=m.state
 return count(s?.id)&&vector(s.ball,3)&&vector(s.bowler,3)&&Array.isArray(s.bones)&&s.bones.every(q=>vector(q,4))&&
  Array.isArray(s.cards)&&[1,2].includes(s.cards.length)&&s.cards.every(validCard)&&
  [null,'Tie','Victory','Defeat'].includes(s.doneMatch)&&(!s.doneMatch||s.cards.length===2&&/^(Level scores|[0-9]+ (runs?|wickets?))$/.test(s.margin))&&
  Array.isArray(s.field)&&s.field.length===10&&s.field.every(p=>Array.isArray(p)&&p.length===6)&&s.running?.players?.length===2&&
  typeof s.result==='string'&&!/[<>]/.test(s.result)&&s.choice&&s.delivery
}

export function endpoint(value,online){
 const u=new URL(value)
 const local=/^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(u.hostname)
 if((u.protocol!=='wss:'&&(online||!local||u.protocol!=='ws:'))||u.username||u.password||u.search||u.hash||['5173','8765'].includes(u.port))throw Error('Use a private ws:// address or a secure wss:// server.')
 u.pathname='/match'
 return u.href
}

export class Connection{
 constructor(url,notify){
  this.url=url;this.notify=notify;this.seq=0;this.received=0
 }
 connect(first){
  this.paused=true
  const ws=this.ws=new WebSocket(this.url)
  this.last=performance.now()
  ws.onopen=()=>this.write(first??{type:'restore',code:this.code,token:this.token})
  ws.onmessage=e=>{
   if(this.ws!==ws||this.closed)return
   let m
   try{
    if(typeof e.data!=='string'||e.data.length>65536)throw Error()
    m=JSON.parse(e.data)
    if(!validPacket(m))throw Error()
   }catch{this.close(false);this.notify({type:'ended',reason:'Unsupported server response'});return}
   if(m.v!==1||m.seq<=this.received||this.match&&m.match!==this.match)return
   this.received=m.seq;this.last=performance.now()
   if(m.type==='identity'){
    this.seat=m.seat;this.player=m.player;this.match=m.match;this.token=m.token;this.code=m.code
    this.seq=Math.max(this.seq,m.ack);this.retrySince=null
   }else if(m.type==='room'){
    this.paused=m.paused;this.room=m
   }else if(m.type==='state')this.state=m.state
   else if(m.type==='pong'&&m.ack===this.pingId)this.latency=Math.round(performance.now()-this.sent)
   else if(m.type==='ended')this.close(false)
   this.notify(m)
  }
  ws.onclose=e=>{
   if(this.closed||this.ws!==ws)return
   this.paused=true
   this.retrySince??=performance.now()
   if(!this.token||e.code===1008||performance.now()-this.retrySince>60000){
    const reason=e.reason||(this.token?'Reconnect timed out. Check the server and rejoin.':
     'Match server unavailable at '+new URL(this.url).host+'. Start Play SIXARO.cmd on the host and check the address and port.')
    this.close(false);this.notify({type:'ended',reason});return
   }
   this.notify({type:'retry'})
   this.retry=setTimeout(()=>this.connect(),1500)
  }
  this.timer??=setInterval(()=>{
   if(this.ws.readyState===WebSocket.OPEN&&this.player){
    this.sent=performance.now();this.send('ping');this.pingId=this.seq
   }
   if(performance.now()-this.last>12000)this.ws.close()
  },2500)
 }
 write(data){
  if(this.ws.readyState===WebSocket.OPEN&&this.ws.bufferedAmount<4096)
   this.ws.send(JSON.stringify({...data,v:1,seq:++this.seq}))
 }
 send(type,data={}){
  this.write({...data,type,player:this.player,match:this.match})
 }
 get batting(){return this.state&&role(this.state.cards.at(-1),this.seat)==='bat'}
 input(type,data={}){
  if(this.paused||!this.state||this.state.break||this.state.doneMatch)return
  if(this.batting!==['run','cancel','swing'].includes(type))return
  this.send(type,{...data,id:this.state.id})
 }
 swing(direction,speed){this.input('swing',{direction,speed:Math.min(400,Math.max(0,Number(speed)||0))})}
 close(leave=true){
  if(this.closed)return
  if(leave&&this.player)this.send('leave')
  this.closed=true;clearTimeout(this.retry);clearInterval(this.timer);this.ws.close()
 }
}

// Render between the last two authoritative snapshots. Never extrapolate a result.
export class Replica{
 push(s){
  this.previous=this.latest?.id===s.id&&this.latest.cards.length===s.cards.length?this.latest:s
  this.latest=s;this.stamp=performance.now()
 }
 apply(live,ball,bowler,rig){
  const s=this.latest,p=this.previous
  if(!s)return
  const f=Math.min(1,(performance.now()-this.stamp)/50)
  const mix=(x,y)=>x+(y-x)*f
  ball.position.fromArray(s.ball.map((v,i)=>mix(p.ball[i],v)))
  bowler.position.fromArray(s.bowler.map((v,i)=>mix(p.bowler[i],v)))
  rig.forEach((part,i)=>part.quaternion.fromArray(s.bones[i]))
  live.field=s.field.map(([name,x,z,yaw,state,speed],i)=>({name,x:mix(p.field[i][1],x),z:mix(p.field[i][2],z),yaw,state,speed,target:speed>0}))
  live.primary=s.primary?{p:live.field.find(a=>a.name===s.primary)}:null
  live.pos.owner=live.field.find(a=>a.name===s.owner)
  live.running={...s.running,players:s.running.players.map((a,i)=>({...a,z:mix(p.running.players[i].z,a.z)}))}
 }
}
