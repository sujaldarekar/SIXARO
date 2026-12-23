import {teams} from './season.js'
import {validPair,remember,standings} from './duel.js'
import {Connection,endpoint} from './connection.js'
import './duel.css'

const key='sixaro.duels.1'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function history(){
 try{return JSON.parse(localStorage.getItem(key)||'[]').filter(r=>validPair(r.players)&&r.cards.length===2)}catch{return []}
}
const btn=(id,text)=>'<button id="mp-'+id+'">'+text+'</button>'
const team=(id,i)=>'<select id="'+id+'">'+teams.map((t,j)=>'<option '+(i===j?'selected':'')+'>'+t.id+'</option>').join('')+'</select>'
export function multiplayer(api){
 const dialog=document.createElement('dialog'),line=document.createElement('div')
 dialog.id='duel8';line.id='link8';line.hidden=true
 document.body.append(dialog,line)
 const q=id=>dialog.querySelector('#'+id)
 let net,playing=false,mode='local'
 function close(){
  net?.close();net=null;playing=false;line.hidden=true;dialog.close()
 }
 function quit(){
  const active=playing
  close()
  if(active)api.quit()
 }
 function confirmLeave(){
  if(confirm('Leave the private match for both players?'))quit()
 }
 dialog.oncancel=e=>{e.preventDefault();playing?confirmLeave():quit()}
 function modal(content){
  dialog.innerHTML='<small>SIXARO / PRIVATE PLAY</small><h2>Multiplayer</h2>'+content+'<p role="status" id="info8"></p>'+btn('leave',playing?'Leave match':'Back to menu')
  q('mp-leave').onclick=playing?confirmLeave:quit
  if(!dialog.open)dialog.showModal()
 }
 function stats(){
  const rows=history()
  modal('<h3>Competitive statistics · latest 200</h3>'+([...standings(rows)].map(([name,s])=>
   '<section><b>'+esc(name)+'</b> · '+s.matches+' played · '+s.wins+' W / '+s.losses+' L / '+s.ties+' T · '+Math.round(100*s.wins/s.matches)+'% wins<br>'+s.runs+' runs · '+s.wickets+' wickets · Best '+s.best+' and '+s.spell.w+'/'+s.spell.cost+'<br>'+[...s.versus].map(([n,h])=>'vs '+esc(n)+' '+h.wins+'–'+h.losses+'–'+h.ties).join(' · ')+'</section>').join('')||'No private matches yet.')+
   '<h3>Recent matches</h3>'+rows.slice(0,12).map(r=>r.players.map((p,i)=>esc(p.name)+' '+Number(r.cards.find(c=>c.batting===(i===0))?.runs)).join(' vs ')).join('<br>'))
 }
 function open(){
  close()
  modal(btn('local','Local multiplayer')+btn('lan','LAN multiplayer')+btn('online','Online multiplayer')+btn('stats','Statistics')+
   '<section><label>Player 1 / Your name<input id="p1" maxlength="20" value="Player 1"></label><label>Team '+team('a8',0)+'</label></section>'+
   '<section id="other8"><label>Player 2<input id="p2" maxlength="20" value="Player 2"></label><label>Team '+team('b8',1)+'</label></section>'+
   '<section><label>Overs<input type="number" id="overs8" min="1" max="50" value="1"></label><label>Running<select id="runs8"><option>Assisted</option><option>Manual</option></select></label></section>'+
   '<div id="net8"><label>Match server URL<input id="url8"></label>'+btn('create','Create room')+'<input id="code8" aria-label="Room code" placeholder="Room code" maxlength="8">'+btn('join','Join room')+'</div>'+btn('start','Toss for local match'))
  function choose(k){
   mode=k
   q('other8').hidden=q('mp-start').hidden=k!=='local';q('net8').hidden=k==='local'
   q('url8').value=k==='lan'?'ws://127.0.0.1:8770':'wss://'
   q('info8').textContent=k==='local'?'One camera. Share the display and swap roles at the break.':k==='lan'?'Host can use 127.0.0.1. On another PC enter the host’s LAN URL from Play SIXARO.cmd, then paste the room code.':'Requires your own deployed WSS service. No public server is provided.'
   for(const a of ['local','lan','online'])q('mp-'+a).setAttribute('aria-pressed',a===k)
  }
  for(const a of ['local','lan','online'])q('mp-'+a).onclick=()=>choose(a)
  choose(mode)
  const guestDefaults=()=>{
   if(!q('code8').value.trim())return
   if(!q('p1').dataset.edited&&q('p1').value==='Player 1')q('p1').value='Player 2'
   if(!q('a8').dataset.edited&&q('a8').selectedIndex===0)q('a8').selectedIndex=1
  }
  for(const id of ['p1','a8'])q(id).oninput=()=>q(id).dataset.edited='1'
  q('code8').oninput=guestDefaults
  q('mp-stats').onclick=stats
  for(const action of ['start','create','join'])q('mp-'+action).onclick=()=>{
   try{
    if(action==='join')guestDefaults()
    const players=[{name:q('p1').value.trim(),team:q('a8').value},{name:q('p2').value.trim(),team:q('b8').value}]
    const overs=Number(q('overs8').value),running=q('runs8').value
    if(!Number.isInteger(overs)||overs<1||overs>50)throw Error('Choose 1–50 overs.')
    if(action==='start'){
     if(!validPair(players))throw Error('Enter different names and teams. Use letters, digits, spaces, hyphens or underscores.')
     dialog.close()
     api.start({players,a:players[0].team,b:players[1].team,overs,running,matchId:crypto.randomUUID()})
     return
    }
    const url=endpoint(q('url8').value.trim(),mode==='online')
    const code=q('code8').value.trim().toUpperCase()
    if(action==='join'&&!/^[A-Z2-9]{8}$/.test(code))throw Error('Enter the eight-character room code.')
    net?.close()
    net=new Connection(url,notify)
    net.connect({type:action,...players[0],...(action==='create'?{overs,running}:{code})})
    q('info8').textContent='Connecting to '+new URL(url).host+'…'
   }catch(e){q('info8').textContent=e.message}
  }
 }
 function notify(m){
  if(!net)return
  if(m.type==='ended'){
   if(!playing&&q('code8')){
    const loopback=['127.0.0.1','localhost'].includes(new URL(net.url).hostname)
    net=null
    const message=q('info8')
    message.textContent=m.reason==='Invalid session, team, room or capacity'?
     'Choose a different name and team from the host, then try again.':m.reason
    if(loopback&&q('code8').value.trim())message.textContent+=' 127.0.0.1 connects to this PC. For another PC, enter the host’s LAN address.'
    message.setAttribute('role','alert')
    message.scrollIntoView({block:'nearest'})
    return
   }
   quit();open();q('info8').textContent=m.reason;return
  }
  if(m.type==='retry'||m.paused){
   modal('<h3>Reconnecting · match frozen</h3>Waiting up to 60 seconds for both players.')
   return
  }
  if(m.type==='pong'){
   const latency=net.latency+' ms RTT'
   if(playing)line.textContent='Room '+net.code+' · '+(net.batting?'Batting':'Bowling')+' · '+latency+' · Esc to leave'
   else if(q('info8'))q('info8').textContent='Connected · '+latency
  }
  if(m.type==='state'&&playing&&!net.paused)api.sync(m.state)
  if(m.type!=='room')return

  const {players,code,overs,running,stage}=m
  if(stage==='play'||stage==='finished'){
   dialog.close()
   if(!playing){
    playing=true;line.hidden=false;line.textContent='Room '+code+' · Connected · Esc to leave'
    api.start({players,a:players[0].team,b:players[1].team,overs,running,first:m.first,network:net,matchId:net.match})
   }
   return
  }
  const addresses=mode==='lan'&&net.seat===0&&Array.isArray(m.lan)?m.lan:[]
  const invite=addresses.length?'<section>Player 2 · Match server URL<br>'+addresses.map(esc).join('<br>')+'</section>':''
  modal('<h3>Room <b id="room8">'+esc(code)+'</b></h3>'+btn('copy','Copy code')+invite+'<p>'+Number(overs)+' overs · '+esc(running)+' running</p>'+
   players.map((p,i)=>'<section>'+esc(p.name)+' · '+esc(p.team)+(i===0?' · Host':'')+' · '+(p.ready?'Ready':'Waiting')+'</section>').join('')+
   (stage==='toss'?'<h3>'+esc(players[m.toss].name)+' won the toss</h3>'+(net.seat===m.toss?btn('bat','Bat')+btn('bowl','Bowl'):'Waiting for choice'):
    btn('ready',players[net.seat].ready?'Cancel ready':'Ready')+(net.seat===0?btn('begin','Start toss'):'')))
  q('info8').textContent='Connected'
  q('mp-copy').onclick=async()=>{try{await navigator.clipboard.writeText(code);q('info8').textContent='Copied'}catch{q('info8').textContent='Copy '+code}}
  if(q('mp-ready'))q('mp-ready').onclick=()=>net.send('ready')
  if(q('mp-begin')){
   q('mp-begin').disabled=players.length!==2||!players.every(p=>p.ready)
   q('mp-begin').onclick=()=>net.send('start')
  }
  for(const choice of ['Bat','Bowl'])if(q('mp-'+choice.toLowerCase()))q('mp-'+choice.toLowerCase()).onclick=()=>net.send('choose',{choice})
 }
 return {open,close,confirmLeave,finish(c,cards){
  try{localStorage.setItem(key,JSON.stringify(remember(history(),c.matchId,c.players,cards)))}catch{console.warn('Multiplayer history unavailable')}
  net?.close(false);net=null;line.hidden=true;playing=false
 }}
}
