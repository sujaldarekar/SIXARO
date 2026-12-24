import * as G from './season.js'
import {version} from '../package.json'
import {audioDefaults} from './music.js'
import {duelKey,portableDuels,mergeDuels} from './transfer.js'
import {multiplayer} from './multiplayer.js'
import './arena.css'
import {Match,toss} from './match.js'
import {options7,card7,stats7} from './scorebook.js'
import {options as viewOptions,defaults as viewDefaults,preferences} from './presentation.js'
const brand='<span class="brand6"><img src="/sixaro.svg" alt="">SIXARO</span>'
const labels={MAIN_MENU:'Home',TEAM_SELECTION:'Quick Match',PRACTICE_SETUP:'Training Academy',TOURNAMENT:'Tournament',CAREER:'Career Mode',PLAYER_PROFILE:'Player Profile',STATISTICS:'Statistics',ACHIEVEMENTS:'Achievements',MATCH_HISTORY:'Match History',SETTINGS:'Settings',CREDITS:'Credits',MATCH_SETUP:'Match setup',PAUSED:'Time out',MATCH_RESULT:'Scorecard'}
const button=(a,t,c='')=>`<button type="button" data-action="${a}" class="${c}">${t}</button>`
const nav=k=>button(k,labels[k])
const icon=(i=0)=>`<svg viewBox="0 0 48 48" class="glyph" aria-hidden="true"><path d="${['M8 38L32 5L42 13L18 41Z M15 34L6 45 M34 30a6 6 0 1 0 1 0','M24 3a21 21 0 1 0 .1 0M24 12a12 12 0 1 0 .1 0M24 21v6M21 24h6','M12 6H36V17Q36 28 24 32Q12 28 12 17ZM12 11H4Q4 24 14 24M36 11H44Q44 24 34 24M24 32V41M13 42H35','M4 38L18 23L25 30L43 8M28 8H43V23M5 44H44'][i%4]}"/></svg>`
const bar=(n,max=100)=>`<progress value="${Math.max(0,n)}" max="${max||1}"></progress>`
const pane=(t,s)=>`<section class="pane"><h3>${t}</h3>${s}</section>`
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
export function mount(engine){
 if(document.getElementById('arena'))throw Error('Application already active')
 const root=document.createElement('main')
 root.id='arena'
 document.body.append(root)
 const pop=document.createElement('dialog')
 document.body.append(pop)
 const toast=document.createElement('output')
 toast.className='notice'
 document.body.append(toast)
 const store=G.storage({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)})
 let timer,ready=false,paused=false,game=null,save=store.load(),tab='',back='MAIN_MENU',session=null
 function note(s){toast.textContent=s;clearTimeout(timer);timer=setTimeout(()=>toast.textContent='',4000)}
 function ask(s,fn){
  pop.innerHTML=`<h2>${esc(s)}</h2><form method="dialog"><button value="cancel">Cancel</button><button class="primary" value="yes">Confirm</button></form>`
  pop.returnValue=''
  pop.onclose=()=>{if(pop.returnValue==='yes')fn()}
  pop.showModal()
 }
 const flow=G.lifecycle((next,old)=>{
  if(old==='PRACTICE_SETUP'){engine.app.append(engine.preview);drill=-1}
  document.body.dataset.screen=next
  engine.musicScreen?.(next)
  engine.app.inert=next!=='GAMEPLAY'
  if(next==='GAMEPLAY'){paused=false;engine.resume();root.innerHTML='';return}
  if(next==='MAIN_MENU'){lobby?.close();engine.leave();paused=false;game=null}
  if(next==='MATCH_RESULT')engine.leave()
  if(next==='TOURNAMENT'&&save.cup?.winner)engine.sound('champion')
  tab=''
  draw()
 })
 const go=k=>flow.go(k)
 let lobby
 function openDuel(){
  lobby??=multiplayer({start:c=>start({...defaults(),...c,duel:true,play:'Full'}),quit(){
   if(flow.state==='GAMEPLAY'){go('PAUSED');go('MAIN_MENU')}
  },sync(s){
   if(!game?.network||flow.state!=='GAMEPLAY')return
   const redraw=series.cards.length!==s.cards.length||session.last!==s.cards.at(-1).last||session.batting!==s.cards.at(-1).batting
   series.cards=s.cards;series.current=session=s.cards.at(-1);series.break=s.break
   engine.sync(s)
   if(redraw)paint()
   if(s.doneMatch){
    series.margin=s.margin
    result=s.doneMatch
    if(game.network.seat===1&&result!=='Tie')result=result==='Victory'?'Defeat':'Victory'
    settleResult();complete()
   }
  }})
  lobby.open()
 }
 let series=null,play='Classic',running='Assisted'
 function start(c={}){
  const format=c.play??play
  if(format==='Full'&&!c.first&&c.mode!=='Practice'){
   const won=Math.random()<.5
   const pick=Math.random()<.5?'Bat':'Bowl'
   if(c.duel){
    const seat=won?0:1
    pop.innerHTML='<h2>'+esc(c.players[seat].name)+' won the toss</h2><form method="dialog"><button value="Bat">Bat</button><button value="Bowl">Bowl</button></form>'
    pop.returnValue=''
    pop.onclose=()=>{if(pop.returnValue)start({...c,first:toss(won,pop.returnValue)})}
    pop.showModal()
    return
   }
   pop.innerHTML='<h2>Coin toss</h2><p>'+ (won?'You won the toss': 'Opponent chose to '+pick.toLowerCase())+'</p><p>XI 01-02 open · 03-06 middle order · 07-11 attack</p><form method="dialog">'+(won?'<button value="Bat">Bat</button><button value="Bowl">Bowl</button>':'<button value="'+pick+'">Continue</button>')+'</form>'
   pop.returnValue=''
   pop.onclose=()=>{if(['Bat','Bowl'].includes(pop.returnValue))start({...c,first:toss(won,pop.returnValue),play:format})}
   pop.showModal()
   return
  }
  if(flow.state==='GAMEPLAY')return
  if(!ready)return note('Batter not ready. Check loading status or reload to retry.')
  game=G.config({...defaults(),...c,seq:save.sequence+1});result=null;session=G.innings();paused=false
  game.play=c.mode==='Practice'?(c.play??'Classic'):format
  game.running=c.running??running
  delete game.opposition
  delete game.againstBalls
  series=game.play==='Classic'?null:new Match(game)
  if(series)session=series.current
  paint()
  engine.app.classList.toggle('training6',game.mode==='Practice')
  try{engine.start(game,G.team(series&&!session.batting?game.b:game.a).color,series)}
  catch(error){
   console.error('Match startup',error)
   engine.leave()
   go('MAIN_MENU')
   note('Match could not start. Reload to retry.')
   return
  }
  engine.sound('kickoff')
  go('GAMEPLAY')
 }
 function home(){
  return `<div class="player">${badge()}${save.career?button("CAREER","Continue Career"):""}</div><div class="hero"><small>01 / THE CREASE &nbsp; • &nbsp; SINGLE PLAYER</small><h1>YOUR SWING.<br><em>YOUR GAME.</em></h1>
  ${button('play','PLAY NOW &nbsp; ↗','primary big')} <span class="sub">Batting chase</span>
  ${!save.sequence?button('CREDITS','First swing guide'):''}</div>
  ${save.cup&&!save.cup.winner?button("TOURNAMENT","Continue Tournament →"):""}<div class="modes">${['TEAM_SELECTION','PRACTICE_SETUP','TOURNAMENT','CAREER'].map((k,i)=>button(k,icon(i)+'<small>0'+(i+1)+'</small><strong>'+labels[k]+'</strong><span>'+['Set up a chase','Master your stroke','SIXARO Championship','Build your legacy'][i]+'</span>','mode')).join('')}</div>
  <nav>${['STATISTICS','ACHIEVEMENTS','MATCH_HISTORY','SETTINGS','CREDITS'].map(nav).join('')}</nav>`
 }
 const pages={MAIN_MENU:home,PAUSED:()=>pane('Match paused',button('resume','Resume Game','primary')+button('restart',game?.mode==='Practice'?'Reset practice':'Restart Match')+(game?.mode==='Practice'?button('endTraining','End session'):'')+nav('SETTINGS')+button('quit','Return to Main Menu')),
 CREDITS:()=>pane('SIXARO • '+version,`<p>Cricket beyond the keyboard.</p>
 <p>Local evaluation only. Public distribution pending rights review.</p>`)+
 pane('Your first over',`<ol class="first-over">
 <li><strong>Set up.</strong> Face the webcam in even light. Use a contrasting pen with a clear background. Keep the full stroke in frame and allow space around you.</li>
 <li><strong>Calibrate.</strong> Open Settings → Webcam, then calibrate in the Academy. Press R to reset tracking.</li>
 <li><strong>Bat.</strong> Start still. Swing left, straight or right as the ball reaches the bat. Use timing feedback to adjust. Press N to run and X to cancel a queued run.</li>
 <li><strong>Bowl.</strong> Aim with the arrow keys. Press Space to start and again near 85% power. Move focus off menu fields first.</li>
 <li><strong>Play together.</strong> Share a screen locally or create a private LAN room. Give the guest your displayed address and code.</li>
 <li><strong>Adjust.</strong> Escape pauses offline play. Desktop F10 opens display controls and F11 toggles fullscreen. Settings → Audio adjusts music and effects.</li>
 </ol>`)+pane('Acknowledgments','Three.js, Vite, Python, Node.js, OpenCV, ONNX Runtime, WebView2, websockets and Mixamo. OpenCV includes FFmpeg under LGPL 2.1. See runtime/cv2/LICENSE-3RD-PARTY.txt. Music from Pixabay, track 400862. See THIRD_PARTY_NOTICES.md. Team ratings are fictional.')}
 const field=(id,label,v,type='text',attrs='')=>`<label>${label}<input id="${id}" type="${type}" value="${esc(v)}" ${attrs}></label>`
 const select=(id,label,values,v)=>`<label>${label}<select id="${id}">${values.map(x=>`<option ${String(x)===String(v)?'selected':''}>${x}</option>`).join('')}</select></label>`
 const val=id=>root.querySelector('#'+id).value
 const emblem=id=>{
  const t=G.team(id)
  return `<svg class="crest" viewBox="0 0 100 110" aria-label="${t.name}"><path fill="${t.color}" d="M50 2L96 15V60L80 88L50 108L20 88L4 60V15Z"/><path fill="${t.accent}" d="M10 22L50 10L90 22V35L10 72Z"/><path fill="#071328" d="M9 40H91V66L50 96L9 66Z"/><text x="50" y="64" text-anchor="middle" font-size="22" font-weight="900" fill="white">${id}</text></svg>`
 }
 let sides=[save.profile.team,G.opponent(save.profile.team)],pick=0
 const versus=([a,b])=>`<div class="versus">${emblem(a)}<strong>${G.team(a).name}</strong><em>VS</em><strong>${G.team(b).name}</strong>${emblem(b)}</div>`
 pages.TEAM_SELECTION=()=>versus(sides)+button('side0','Your team',!pick?'selected':'')+button('side1','Opponent',pick?'selected':'')+button('random','Random opponent')+button('confirmTeams','Confirm teams →','primary')+
 '<div class="grid">'+G.teams.map(t=>button('team'+t.id,`${emblem(t.id)}<h3>${t.name}</h3>OVR ${t.rating} · ${sides.indexOf(t.id)===0?'PLAYER':sides[1]===t.id?'OPPONENT':'SELECT'}<br>Bat ${t.bat}${bar(t.bat)}Bowl ${t.bowl}${bar(t.bowl)}`,'team '+(sides.includes(t.id)?'picked':''))).join('')+'</div><p>Fictional ratings for game balance</p>'
 const profileForm=()=>{const p=save.profile;return `<div class="grid">${field('player','Player name',p.name,'text','maxlength="24"') }${field('jersey','Jersey number',p.jersey,'number','min="0" max="99"')}${select('team','Preferred team',G.teams.map(t=>t.id),p.team)}${select('style','Batting style',['Right hand'],p.style)}</div>`}
 pages.PLAYER_PROFILE=()=>pane(save.profile.name+' • #'+save.profile.jersey,emblem(save.profile.team)+badge()+profileForm()+button('savePlayer','Save profile','primary')+nav('CAREER')+nav('ACHIEVEMENTS'))
 function editPlayer(){
  try{
   G.check(val('jersey')!=='')
   save.profile=G.profile({...save.profile,name:val('player'),jersey:+val('jersey'),team:val('team'),style:val('style')})
   sides=[save.profile.team,G.opponent(save.profile.team)]
   persist();return true
  }catch{note('Use a name of 1–24 letters or numbers and jersey 0–99.')}
 }

 function persist(force=false){if(!store.put(save,force)){document.body.classList.add('unsaved');note('Save unavailable, damaged or changed. Export your session in Settings.')}else document.body.classList.remove('unsaved')}
 if(store.blocked){document.body.classList.add('unsaved');note('Save recovery mode • Export before importing or resetting.')}
 const opts=(c,keys)=>keys.map(k=>select(k,k.toUpperCase(),G.choices[k],c[k])).join('')
 const defaults=()=>({...G.base,...engine.view(),...save.settings,a:sides[0],b:sides[1]})
 const getOpts=c=>Object.fromEntries(Object.keys(G.choices).map(k=>[k,root.querySelector('#'+k)?.value??c[k]]))
 pages.MATCH_SETUP=()=>{
  const c=defaults()
  return versus(sides)+button('TEAM_SELECTION','Change teams')+pane('Match conditions',`<p>Classic and Batting chase the target. Bowling defends target minus one. Full match uses a toss. Easy uses your settings. Normal, Hard and Expert rotate deliveries after your opening ball. Expert adds pace and movement.</p><div class="grid">${select('format','Match overs',[1,2,5,10,20,'Custom'],[1,2,5,10,20].includes(c.overs)?c.overs:'Custom')}${field('custom','Custom overs (1–50)',c.overs,'number')}${field('target','Target • 0 for simulated score',0,'number')}${select('ground','Stadium',[c.stadium],c.stadium)}${opts(c,Object.keys(G.choices))}</div>${button('chase','START MATCH →','primary big')}`)
 }
 function chase(){
  try{
   const c=G.config({...defaults(),...getOpts(defaults()),overs:+(val('format')==='Custom'?val('custom'):val('format')),target:+val('target')})
   intro(c)
  }catch{note('Choose 1–50 overs and a whole target from 0 to 9999.')}
 }
 function intro(c){
  pop.innerHTML=versus([c.a,c.b])+`<h2>${play==='Full'?'Full match':play==='Bowl'?'Defend '+(c.target-1):'Chase '+c.target}</h2><p>${c.overs} overs • ${c.stadium} • ${c.difficulty}</p><form method="dialog"><button value="cancel">Back</button><button class="primary" value="play">Skip & play</button></form>`
  pop.returnValue=''
  const id=setTimeout(()=>pop.close('play'),2800)
  pop.onclose=()=>{clearTimeout(id);if(pop.returnValue==='play')start(c)}
  pop.showModal()
 }
 const lens=document.createElement('button')
 lens.className='lens'
 lens.onclick=()=>{
  save.settings.preview=engine.preview.classList.contains('collapsed')
  applyUI();persist()
 }
 engine.preview.prepend(lens)
 const hud=document.createElement('div')
 hud.className='broadcast'
 engine.app.append(hud)
 const paint=()=>{
  const s=session,c=game,r=G.rates(c,s.runs,s.balls,s.wickets)
  if(series){
   const team=s.batting?c.a:c.b
   const who=c.duel?'<br>'+esc(c.players[+!s.batting].name)+' batting · '+esc(c.players[+s.batting].name)+' bowling':''
   if(c.mode==='Practice'){
    hud.textContent=['Accuracy · Aim for middle','Timing · Release at 85%','Pace · Fast','Spin · Read the break','Swing · Shape away','Running · N and X'][c.lesson]+' | '+s.runs+'/'+s.wickets+' · '+s.balls+' balls'
    return
   }
   const need=Math.max(0,s.target-s.runs)
   hud.innerHTML='<b>'+team+' '+s.runs+'/'+s.wickets+'</b> '+G.overs(s.balls)+' / '+c.overs+' OV<br>'+(s.target?'Target '+s.target+' · Need '+need+' off '+r.left+' · RRR '+(6*need/Math.max(1,r.left)).toFixed(1):'First innings')+'<br>CRR '+r.crr.toFixed(1)+' · Stand '+s.stand+' · '+(10-s.wickets)+' wkts<br>Bat '+s.pair.map(n=>n+1).join(' / ')+' · Bowler '+(7+s.bowler)+who
   return
  }
  if(c.mode==='Practice'){
   const goal=c.drill===2?'Straight hits '+s.STRAIGHT:c.drill===3?'Left '+s.LEFT+' / Right '+s.RIGHT:G.drills[c.drill][1]
   hud.innerHTML=G.drills[c.drill][0]+' • '+goal+trainingStats(s)
   return
  }
  hud.innerHTML=`<b style="border-color:${G.team(c.a).color}">${c.a} ${s.runs}/${s.wickets}</b><b style="border-color:${G.team(c.b).color}">v ${c.b}</b> ${G.overs(s.balls)} / ${c.overs} OV &nbsp; TARGET ${c.target}<br>Need ${r.need} • ${r.left} balls • ${10-s.wickets} wkts<br>CRR ${r.crr.toFixed(2)} &nbsp; RRR ${r.rrr.toFixed(2)}`
 }
 let result
 const scoreCard=s=>`<h3>${s.runs}/${s.wickets} • ${G.overs(s.balls)} OV</h3><p>${s.batRuns} batting + ${s.runs-s.batRuns} extras • ${s.balls} legal balls • ${s.fours} fours • ${s.sixes} sixes • SR ${G.pct(s.batRuns,s.balls)} • ${G.pct(s.hits,s.hits+s.misses)}% contact • best shot ${s.best} runs</p>`
 pages.MATCH_RESULT=()=>game.mode==='Practice'?pane(result,trainingStats(session)+button("again","Restart practice")+nav("MAIN_MENU")):versus([game.a,game.b])+pane(result,scoreCard(session)+badge()+`<h3>+${earned?.xp||0} XP ${G.level(save.xp)>G.level(save.xp-(earned?.xp||0))?"• LEVEL UP":""}</h3><p>${earned?.unlocks.map(i=>G.badges[i][0]).join(" • ")}</p>`+`<p>${game.b} scored ${game.target-1}. ${result==='Defeat'?(session.misses?'Review the timing cues in Training Academy.':'Look for higher power on clean contacts.'):''}</p>`+(game.mode==='Career'?button('CAREER','Continue Career'):game.mode==='Tournament'?button('TOURNAMENT','Continue tournament','primary'):button('again','Play Again','primary'))+nav('STATISTICS')+nav('MAIN_MENU'))
 function complete(){
  if(flow.state!=='GAMEPLAY'||!result)return
  root.dataset.result=result
  go('MATCH_RESULT')
 }
 function settleResult(){
  if(game.duel){
   earned={xp:0,unlocks:[]}
   lobby.finish(game,series.cards)
   if(!game.network&&result!=='Tie')result=game.players[result==='Victory'?0:1].name+' wins'
   return
  }
  const defence=series?.cards.find(s=>!s.batting)
  if(defence){
   game.opposition=defence.runs
   game.againstBalls=defence.wickets===10?game.overs*6:defence.balls
   session=series.cards.find(s=>s.batting)??{...G.innings(),runs:game.target-1}
  }
  earned=G.finish(save,game,session,defence)
  if(earned){
   persist()
   engine.sound(earned.champion?'champion':G.level(save.xp)>G.level(save.xp-earned.xp)?'level':result==='Victory'?'victory':'finish')
   if(earned.unlocks.length)engine.sound('unlock')
   if(earned.unlocks.length)note('Unlocked • '+earned.unlocks.map(i=>G.badges[i][0]).join(' / '))
  }
 }

 let lastRead=0,drill=-1,guide=0
 const guideSteps=['LEFT','RIGHT','STRAIGHT']
 const trainingStats=s=>{
  const m=G.practice(s)
  return `<p>${s.hits} contacts • ${s.misses} misses</p>Accuracy ${m.accuracy}% ${bar(m.accuracy)}Perfect ${m.perfect}% ${bar(m.perfect)}Power avg ${m.average}% • peak ${m.peak}% ${bar(m.average)}`
 }
 function calibrationScreen(){
  return pane('Tracking lab',`<div class="grid"><div id="feed"></div><div><h3 id="guide">Swing LEFT</h3><p id="telemetry">Waiting for telemetry</p><p>Light the pen evenly. Keep a plain background. Hold still between strokes and move in the mirrored direction. Use a vertical stroke for straight. Tracking sensitivity is fixed.</p>${field('offset','Timing offset in ms',engine.offset(),'range','min="-150" max="150" step="5"')}<output id="ms">${engine.offset()} ms</output><br>${button('resetTrack','Reset tracking')+button('academy','Done','primary')}</div></div>`)
 }
 pages.PRACTICE_SETUP=()=>{
  if(drill===9)return calibrationScreen()
  if(drill>=0){
   const [title,tip,,changes]=G.drills[drill]
   return pane(title,`<p>${tip} • Unlimited deliveries. Practice never grants competitive XP.</p><div class="grid">${opts({...G.base,...changes},['speed','type','line','length'])}</div>`+button('academy','All drills')+button('train','Start training','primary'))
  }
  return '<div class="grid">'+[...G.drills,['Webcam Calibration','Test three directions','Guided']].map(([t,d,l],i)=>button('drill'+i,icon(i)+`<h3>${t}</h3>${l} • ${d}<br>${save.practice[t]!=null?'Best accuracy '+save.practice[t]+'%':'Start →'}`,'mode')).join('')+'</div>'
 }
 root.addEventListener('input',e=>{
  if(e.target.id==='offset'){
   engine.offset(+e.target.value)
   save.settings.offset=+e.target.value;persist()
   root.querySelector('#ms').textContent=e.target.value+' ms'
  }
 })
 function telemetry(data){
  const el=root.querySelector('#telemetry')
  if(!el||!data.swing_detected&&performance.now()-lastRead<100)return
  lastRead=performance.now()
  el.textContent=(data.selected?'Pen detected':'Find pen')+' • '+Math.round(data.swing_speed||data.speed||0)+' px/s • '+(data.swing_direction||data.direction||'—')
  if(data.swing_detected&&data.swing_direction===guideSteps[guide]){
   guide++
   root.querySelector('#guide').textContent=guideSteps[guide]?'Recognized • now '+guideSteps[guide]:'All three recognized'
  }
 }
 function endTraining(){
  if(game?.mode!=='Practice'||flow.state!=='PAUSED')return
  const title=G.drills[game.drill][0]
  if(series){root.dataset.result='Practice';result='Session complete';paused=false;go('MATCH_RESULT');return}
  if(session.hits+session.misses)save.practice[title]=Math.max(save.practice[title]||0,G.practice(session).accuracy)
  if(session.last)G.aggregate(save.stats.Practice??=G.totals(),session)
  root.dataset.result='Practice'
  result='Session complete';paused=false;persist();go('MATCH_RESULT')
 }

 const trophy='<svg class="trophy" viewBox="0 0 100 100" aria-label="Championship cup"><path fill="none" stroke="#ffd700" stroke-width="6" d="M28 21H6Q6 55 37 54M72 21H94Q94 55 63 54"/><path fill="#ffd700" d="M20 8H80L71 50L55 65V79L76 86V94H24V86L45 79V65L29 50Z"/><path fill="#aa6800" d="M50 14H71L65 49L50 60Z"/></svg>'
 const standings=(t,ids)=>pane('Standings • top '+(t.groups.length===1?'1':'2'),`<div class="scroll"><table><thead><tr>${['Team','P','W','L','T','Pts','Runs','Against','Balls','NRR'].map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>${G.table(t,ids).map((x,i)=>'<tr><td>'+x.id+(t.games.every(g=>g.round||g.score)&&i<(t.groups.length===1?1:2)?' ✓':'')+'</td>'+[x.p,x.w,x.l,x.tie,x.pts,x.for,x.against,x.balls,x.nrr?.toFixed(3)??'—'].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`)
 const bracket=t=>'<div class="grid">'+t.games.map(g=>`<details class="pane"><summary>${g.label} • #${g.id}<br>${g.a} vs ${g.b} • ${g.score?g.winner?g.winner+' won':'Tie':'Upcoming'}</summary>${g.b} ${g.first} / 12 balls<br>${g.a} ${g.score?g.score.runs+'/'+g.score.wickets+' in '+G.overs(g.score.balls):'to chase '+(g.first+1)} ${g.round&&g.score?.runs===g.first?'• rating tiebreak':''}</details>`).join('')+'</div>'
 pages.TOURNAMENT=()=>{
  const t=save.cup,g=t&&G.pending(t)
  const archive=save.cups.map(h=>'<details><summary>'+h.format+' • '+h.winner+'</summary>'+bracket(h)+'</details>').join('')
  const setup=pane('New championship','<div class="grid">'+select('side','Your side',G.teams.map(x=>x.id),save.profile.team)+select('count','Teams',[4,8,10],8)+select('format','Format',G.formats,'Knockout')+'</div>'+button('createCup','Create championship','primary'))
  if(!t)return trophy+setup+archive
  const final=t.games.at(-1)
  return (t.winner?`<div class="gold">${trophy}<h2>${G.team(t.winner).name} • Champions</h2><p>${final.label} • ${final.a} ${final.score.runs}/${final.score.wickets} vs ${final.b} ${final.first} • Your wins ${t.games.filter(x=>x.winner===t.player).length}</p></div>`:
   versus([g.a,g.b])+button('fixture',g.label+' • Play chase '+(g.first+1),'primary'))+
   `<h3>SIXARO Championship • ${t.format}</h3>${bar(t.games.filter(g=>g.score).length,t.games.length)}
   <div class="row">${t.ids.map(id=>'<span>'+emblem(id)+(id===t.winner?'Champion':t.games.some(m=>m.label==='Final'&&[m.a,m.b].includes(id))?'Finalist':t.winner||t.round&&!t.byes.includes(id)&&!t.games.some(m=>m.round===t.round&&[m.a,m.b].includes(id))?'Eliminated':t.byes.includes(id)?'Bye':'Active')+'</span>').join('')}</div>`+
   t.groups.map(ids=>standings(t,ids)).join('')+bracket(t)+setup+archive
 }
 function createCup(){
  const run=()=>{
   if(save.cup?.winner)save.cups=[save.cup,...save.cups].slice(0,5)
   save.cup=G.cup(val('side'),+val('count'),val('format'),Date.now()%1000000000)
   persist();draw()
  }
  if(save.cup&&!save.cup.winner)ask('Replace your active championship?',run);else run()
 }
 function fixture(){
  const g=G.pending(save.cup)
  intro(G.config({...defaults(),a:g.a,b:g.b,mode:'Tournament',fixture:g.id,target:g.first+1,overs:2,difficulty:'NORMAL'}))
 }

 let earned=null
 const badge=()=>`<span class="badge">${G.tier(save.xp)+1}</span> ${G.tiers[G.tier(save.xp)]} • LV ${G.level(save.xp)} • ${save.xp} XP ${bar(save.xp%100)} <small>${100-save.xp%100} XP to next level</small>`
 pages.CAREER=()=>{
  const c=save.career
  if(!c)return pane('Create career',profileForm()+button('careerStart','Begin career','primary'))
  return pane(save.profile.name+' • #'+save.profile.jersey,emblem(c.team)+badge()+`<p>${c.played} matches • ${c.wins} victories • ${c.runs} batting runs</p>`+button('careerPlay','Next chase • '+(c.played+1),'primary')+nav('ACHIEVEMENTS'))+
  '<div class="grid">'+pane('Milestones',G.tiers.map((t,i)=>`<p>${save.xp>=G.thresholds[i]?'✓':'○'} ${t} • ${G.thresholds[i]} XP</p>`).join(''))+
  pane('Challenges • +50 XP',G.goals.map(([g],i)=>'<p>'+(save.challenges.includes(i)?'✓ ':'○ ')+g+'</p>').join(''))+
  pane('Career form',save.history.filter(h=>h.config.mode==='Career').slice(0,5).map(h=>'<p>'+h.result+' • '+h.score.runs+' runs +'+h.xp+' XP</p>').join('')||'Play your first match.')+'</div>'
 }
 function careerStart(){
  if(editPlayer()){save.career=G.career(save.profile);persist();draw()}
 }
 function careerPlay(){
  const c=save.career,a=c.team,stage=Math.min(3,Math.floor(c.played/3))
  intro(G.config({...defaults(),mode:'Career',a,b:G.opponent(a,(c.played%9)/9),difficulty:G.choices.difficulty[stage],overs:[2,5,10,20][stage],target:0}))
 }

 const modes=['Overall','Quick','Tournament','Career','Practice']
 const tabs=items=>'<nav>'+items.map(x=>button('tab'+x,x,(tab||items[0])===x?'selected':'')).join('')+'</nav>'
 const chart=(list,k)=>{
  if(!list.length)return '<p>No completed matches yet.</p>'
  const values=list.slice(0,12).reverse().map(k)
  const max=Math.max(...values,1)
  return `<svg viewBox="0 0 300 85" role="img" aria-label="Recent values ${values.join(', ')}"><polyline stroke="#00e5ff" fill="none" stroke-width="2" points="${values.map((v,i)=>[6+i*26,80-74*v/max].join(',')).join(' ')}"/>${values.map((v,i)=>`<circle cx="${6+i*26}" cy="${80-74*v/max}" r="3" fill="gold"/>`).join('')}</svg>`
 }
 const detail=e=>`<details class="pane"><summary>${new Date(e.date).toLocaleDateString()} • ${e.config.mode} • ${e.config.a} v ${e.config.b} • ${e.result} • ${e.score.runs}/${e.score.wickets}</summary>${scoreCard(e.score)}${e.defence?'<p>Opposition '+e.defence.runs+'/'+e.defence.wickets+' in '+G.overs(e.defence.balls)+' overs</p>':''}<p>Target ${e.config.play==='Full'&&e.defence?(e.config.first==='Bat'?e.score.runs:e.defence.runs)+1:e.config.target} • ${e.config.overs} ov • ${e.config.difficulty} • +${e.xp} XP • ${e.score.perfect} perfect</p></details>`
 pages.STATISTICS=()=>{
  const m=tab||'Overall',s=save.stats[m]||G.totals(),a=G.analytics(s),h=save.history.filter(e=>m==='Overall'||e.config.mode===m)
  return tabs(modes)+(s.matches?'<div class="grid">'+pane('Form',`<h3>${s.matches} innings</h3>${m==='Practice'?'Training only':s.won+' W / '+s.lost+' L / '+s.tied+' T'}<p>${s.batRuns} batting runs • ${s.balls} balls • ${s.wickets} dismissals<br>High ${s.high} • Average ${a.average} • SR ${a.strike}<br>${s.fours} fours • ${s.sixes} sixes • ${s.fifties} fifties • ${s.hundreds} tons</p>`)+
  pane('Contact',trainingStats(s)+`<div class="ring" style="--p:${a.accuracy}%">${a.accuracy}%</div>${s.perfect} perfect`)+
  pane('Shot direction',['LEFT','STRAIGHT','RIGHT'].map(k=>k+' '+s[k]+bar(s[k],s.hits)).join(''))+
  (m==='Practice'?'':pane('Recent runs',chart(h,e=>e.score.batRuns))+pane('XP per match',chart(h,e=>e.xp))+pane('Milestones',s.cups+' titles • '+save.challenges.length+' global challenges'))+'</div>'+h.slice(0,4).map(detail).join(''):pane('No innings yet','Finish a session to see your data.'))
 }
 pages.ACHIEVEMENTS=()=>'<div class="grid">'+G.badges.map(([name,desc,k,max],i)=>{
  const date=save.awards[i],n=G.progress(save,k)
  return pane(name,`<span class="badge" style="filter:${date?'none':'grayscale(1)'}">${i+1}</span> ${date?'Unlocked '+new Date(date).toLocaleDateString():'Locked'}<p>${desc} • ${n}/${max}</p>${bar(n,max)}<small>Badge • XP via challenges</small>`)
 }).join('')+'</div>'
 let filter='All'
 pages.MATCH_HISTORY=()=>{
  const h=save.history.filter(e=>(!tab||tab==='Overall'||tab===e.config.mode)&&(filter==='All'||filter===e.result))
  return tabs(modes.slice(0,4))+select('filter','Result',['All','Victory','Tie','Defeat'],filter)+`<h3>${h.length} matches • ${h.reduce((n,e)=>n+e.score.runs,0)} team runs</h3>`+(h.map(detail).join('')||'No matching results.')
 }
 root.addEventListener('change',e=>{if(e.target.id==='filter'){filter=e.target.value;draw()}})

 const settingsTabs=['Graphics','Audio','Gameplay','Webcam','Controls','Interface','Save Data']
 function applyUI(){
  const u=save.settings
  document.body.classList.toggle('reduce',!!u.reduce)
  lens.textContent=u.preview===false?'＋ Show camera':'− Hide camera'
  engine.preview.classList.toggle('collapsed',u.preview===false)
  engine.app.classList.toggle('no-timing',u.timing===false)
  engine.offset(u.offset||0)
 }
 const toggle=(id,label,value)=>`<label>${label}<input type="checkbox" id="${id}" ${value?'checked':''}></label>`
 function viewField(key){
  const v=engine.config[key],label=key.replace(/[A-Z]/g,c=>' '+c).toUpperCase()
  return viewOptions[key]?select(key,label,viewOptions[key],v):typeof v==='boolean'?toggle(key,label,v):field(key,label+' • '+v,v,'range','min="0" max="100"')
 }
 function syncView(values){
  for(const [key,value] of Object.entries(values))if(engine.config[key]!==value)engine.set(key,value)
 }
 pages.SETTINGS=()=>{
  const k=tab||'Graphics',u=save.settings
  const view=keys=>keys.map(viewField).join('')
  const controls={
   Graphics:view(['quality','light','resolution','shadows','crowd','effects','trail','cinematic','replay']),
   Audio:toggle('musicEnabled','Background music',engine.config.musicEnabled)+
    Object.entries(audioLabels).map(([id,label])=>field(id,label+' · '+engine.config[id]+'%',engine.config[id],'range','min="0" max="100"')).join('')+
    toggle('muted','Mute all',engine.config.muted)+button('resetAudio','Restore audio defaults'),
   Gameplay:opts(defaults(),['difficulty','speed','line','type','length'])+field('overs','Default overs',u.overs??5,'number','min="1" max="50"')+view(['camera'])+toggle('timing','Timing cues',u.timing!==false),
   Webcam:toggle('preview','Show preview',u.preview!==false)+(paused?'Return to the main menu to calibrate.':button('calibrate','Calibrate pen')),
   Interface:toggle('reduce','Reduce motion',u.reduce)+button('full','Toggle fullscreen'),
   Controls:'Escape • pause or resume / skip replay. D • diagnostics. R • reset tracking. L • next practice line in diagnostics. Tab • navigate. Enter • activate.',
   'Save Data':paused?'Finish or leave the match before managing saves.':button('export','Export save')+field('import','Import save (JSON)','','file','accept=".json"')+button('resetCareer','Reset career')+button('resetCup','Reset tournament')+button('resetAll','Reset all progress')
  }
  const cards=k==='Graphics'?'<nav>'+G.choices.quality.map(x=>button('preset'+x,x,engine.config.quality===x?'selected':'')).join('')+'</nav>':''
  return tabs(settingsTabs)+cards+pane(k,`<div class="grid">${controls[k]}</div><p>Changes apply automatically. Bowling defaults apply to new matches.</p>`+button('resetSettings','Reset settings'))
 }
 function reset(kind){
  const copy={Career:'Clear career fixtures and record? Shared XP and history stay.',Cup:'Remove active tournament?',Settings:'Restore all UI, graphics and audio defaults?',All:'Erase all progress, profile and records?'}
  ask(copy[kind],()=>{
   if(kind==='Settings'){save.settings={};syncView(viewDefaults)}
   if(kind==='Career')delete save.career
   if(kind==='Cup')delete save.cup
   if(kind==='All'){const settings=save.settings;save=G.fresh();save.settings=settings;sides=['IND','AUS']}
   applyUI();persist(kind==='All');draw()
  })
 }
 const audioLabels={masterVolume:'Master volume',musicVolume:'Music volume',gameplayVolume:'Gameplay music',volume:'Sound effects',crowdVolume:'Crowd volume'}
 root.addEventListener('input',e=>{
  const el=e.target
  if(flow.state!=='SETTINGS'||!Object.hasOwn(audioLabels,el.id))return
  engine.set(el.id,el.value)
  el.parentElement.firstChild.textContent=audioLabels[el.id]+' · '+el.value+'%'
 })
 function exportSave(){
  const a=document.createElement('a')
  let duels
  try{duels=portableDuels(JSON.parse(localStorage.getItem(duelKey)??'[]'))}
  catch{note('Multiplayer history unavailable. Exporting the main profile only.')}
  a.href=URL.createObjectURL(new Blob([JSON.stringify({...save,view:engine.config,duels})],{type:'application/json'}))
  a.download='SIXARO-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 root.addEventListener('change',async e=>{
  if(flow.state!=='SETTINGS')return
  const el=e.target,k=el.id,v=el.type==='checkbox'?el.checked:el.value
  if(k==='import'){
   try{
    const file=el.files[0]
    if(!file)return
    G.check(file.size<1500000)
    const data=G.decode(await file.text()),view=data.view
    if(view){
     const clean=preferences({getItem:()=>JSON.stringify(view)})
     for(const key of Object.keys(view))G.check(Object.hasOwn(clean,key)&&view[key]===clean[key])
    }
    delete data.view
      const duels=portableDuels(data.duels??[])
      delete data.duels
    if(flow.state!=='SETTINGS'||paused)return
      ask(duels.length?'Replace this profile and merge multiplayer history?':'Replace this local profile with the verified import?',()=>{
     if(!store.put(data,true))return note('Storage unavailable or changed. Export before reloading.')
     save=data
     document.body.classList.remove('unsaved')
     sides=[save.profile.team,G.opponent(save.profile.team)]
     if(view)syncView(view)
     applyUI();draw();note('Save imported')
       if(duels.length)try{mergeDuels(localStorage,duels)}
       catch{note('Profile imported. Existing multiplayer history kept. Check storage and the 200-match limit.')}
    })
   }catch{note('Incompatible or damaged file. Current progress preserved.')}
   return
  }
  if(Object.hasOwn(viewDefaults,k))engine.set(k,v)
  else{
   if(k==='overs'&&!G.number(+v,50,1)){note('Choose 1–50 overs');draw();return}
   save.settings[k]=k==='overs'?+v:v
   persist();applyUI()
  }
  if(k==='quality'||el.type==='range'){
   draw()
   root.querySelector('#'+k)?.focus()
  }
 })
 applyUI()

 const actions={
 export:exportSave,calibrate:()=>{drill=9;guide=0;go('PRACTICE_SETUP')},
 resetAll:()=>reset('All'),resetSettings:()=>reset('Settings'),resetCup:()=>reset('Cup'),resetCareer:()=>reset('Career'),
 careerStart,careerPlay,createCup,fixture,endTraining,academy:()=>{engine.app.append(engine.preview);drill=-1;draw()},
 resetTrack:()=>{engine.resetTrack();guide=0;draw()},
 train:()=>start({...defaults(),...getOpts(defaults()),mode:'Practice',difficulty:'EASY',drill}),
 side0:()=>{pick=0;draw()},side1:()=>{pick=1;draw()},random:()=>{sides[1]=G.opponent(sides[0]);draw()},
 confirmTeams:()=>{G.pair(...sides);go('MATCH_SETUP')},
 savePlayer:()=>{if(editPlayer()){note('Profile updated');draw()}},
chase,again:()=>start(game),play:()=>start(),resume:()=>go('GAMEPLAY'),restart:()=>ask('Restart and discard this innings?',()=>start(game)),quit:()=>ask('Abandon this match without rewards?',()=>go('MAIN_MENU')),
 back:()=>flow.state==='PRACTICE_SETUP'&&drill!==-1?actions.academy():go(paused?'PAUSED':flow.state==='MATCH_SETUP'?'TEAM_SELECTION':'MAIN_MENU'),full:async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{note('Fullscreen unavailable. Try F11.')}}}
 function draw(){
  const k=flow.state
  root.innerHTML=`<header>${brand}<small>${version}</small><i id="signal"></i>${button('full',document.fullscreenElement?'Exit fullscreen':'⛶ Fullscreen')}${button('PLAYER_PROFILE',save.profile.name+' • #'+save.profile.jersey)}</header><article>${k==='MAIN_MENU'?'':`<div class="row">${button(k==='PAUSED'?'resume':'back','← Back')}<h2>${labels[k]}</h2></div>`}${pages[k]?.()??pane('In development','This mode is not ready yet.')}</article>`
  const article=root.querySelector('article')
  if(article.insertAdjacentHTML&&['MAIN_MENU','MATCH_SETUP','CAREER','TOURNAMENT'].includes(k)){
   article.insertAdjacentHTML('afterbegin',options7(play,running))
   root.querySelector('#play7').onchange=e=>play=e.target.value
   root.querySelector('#run7').onchange=e=>running=e.target.value
  }
  if(article.insertAdjacentHTML&&k==='PRACTICE_SETUP'&&drill<0)article.insertAdjacentHTML('afterbegin',pane('Live drills',['Accuracy','Timing','Fast','Spin','Swing','Running'].map((s,i)=>button('live'+i,s)).join('')))
  if(article.insertAdjacentHTML&&k==='STATISTICS')article.insertAdjacentHTML('afterbegin',stats7(save.field??G.figures()))
  if(k==='MATCH_RESULT'&&series&&game.mode!=='Practice'){
   article.innerHTML=pane(result+' · '+series.margin,series.cards.map(s=>card7(s,game)).join('')+(game.duel?'<p>Private match · separate multiplayer record</p>':'<p>+'+(earned?.xp??0)+' XP</p>')+nav(game.mode==='Career'?'CAREER':game.mode==='Tournament'?'TOURNAMENT':'MAIN_MENU')+nav('STATISTICS'))
  }
  if(k==='MAIN_MENU')root.querySelector('article').insertAdjacentHTML?.('afterbegin',button('multiplayer','Multiplayer','primary'))
  if(k==='PAUSED'||paused)root.querySelector('[data-action=PLAYER_PROFILE]').hidden=true
  root.querySelector('#feed')?.append(engine.preview)
  status()
  root.scrollTop=0
  const title=root.querySelector('h2,h1');if(title){title.tabIndex=-1;title.focus({preventScroll:true})}
 }
 function status(){
  const el=root.querySelector('#signal')
  if(el)el.textContent=engine.status().includes('DISCONNECTED')?'Camera offline • retrying • TEST SWING available':engine.status()
 }
 root.addEventListener('click',e=>{
  const a=e.target.closest('[data-action]')?.dataset.action
  if(!a)return
  engine.sound('ui')
  if(a==='multiplayer'){if(ready)openDuel();else note('Wait for the batter to load.');return}
  if(a.startsWith('tab')){
   tab=a.slice(3);draw()
   root.querySelector('[data-action="'+a+'"]')?.focus()
   return
  }
  if(a.startsWith('live')){
   const i=+a.slice(4)
   start({...defaults(),mode:'Practice',drill:0,lesson:i,play:i===5?'Bat':'Bowl',running:'Manual',speed:i===2?'FAST':'MEDIUM',type:i===3?'OFF_SPIN':i===4?'OUT':'STRAIGHT'})
   return
  }
  if(a.startsWith('drill')){drill=+a.slice(5);guide=0;draw();return}
  if(a==='resetAudio'){syncView(audioDefaults);draw();return}
  if(a.startsWith('preset')){engine.set('quality',a.slice(6));draw();return}
  if(a.startsWith('team')){
   const id=a.slice(4)
   if(sides[1-pick]===id)sides.reverse()
   sides[pick]=id;pick=1;draw();return
  }
  if(actions[a])actions[a]()
  else if(G.screens.includes(a))go(a)
 })
 function pause(){if(flow.state==='GAMEPLAY'){if(game?.network){lobby.confirmLeave();return}if(result){complete();return}paused=true;go('PAUSED')}}
 window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||pop.open||e.repeat)return
  if(flow.state==='GAMEPLAY'){if(!engine.replay())pause()}
  else if(flow.state==='PAUSED')actions.resume()
  else if(flow.state==='PRACTICE_SETUP'&&drill!==-1)actions.academy()
  else if(flow.state!=='MAIN_MENU')actions.back()
 },true)
 document.addEventListener('fullscreenchange',()=>{
  for(const el of root.querySelectorAll('[data-action="full"]'))el.textContent=document.fullscreenElement?'Exit fullscreen':'⛶ Fullscreen'
 })
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 const pauseButton=document.createElement('button')
 pauseButton.textContent='Ⅱ Pause'
 pauseButton.onclick=pause
 engine.controls.append(pauseButton)
 document.body.dataset.screen='LOADING'
 engine.app.inert=true
 root.innerHTML=`<div class="splash">${brand}<h3>Cricket beyond the keyboard.</h3><p id="load6">Preparing stadium</p><progress></progress><p id="signal"></p>${button('MAIN_MENU','Skip intro')}</div>`
 status()
 return {flow,status,pause,loading(s,n){const el=root.querySelector('#load6');if(el){el.textContent=s;if(n)root.querySelector('progress').value=n}},
 ready(ok){ready=ok;if(flow.state==='LOADING')go('MAIN_MENU');if(!ok){note('Batter unavailable. Reload to retry.');root.querySelector('header').append(buttonRetry())}},
 swing:telemetry,ball(o,shot){
   if(flow.state!=='GAMEPLAY'||result||!session)return
   if(series){
    if(!series.record(o,shot))return
    paint()
    if(series.break){
     engine.sound('finish')
     pop.innerHTML='<h2>Innings break</h2>'+card7(session,game)+'<p>Target '+(session.runs+1)+'</p><form method="dialog"><button>Next innings</button></form>'
     pop.onclose=()=>{
      if(!series.resume())return
      session=series.current
      paint()
      engine.start(game,G.team(session.batting?game.a:game.b).color,series)
     }
     pop.showModal()
     return false
    }
    result=series.done
    if(result)settleResult()
    return result
   }
   if(!G.record(session,o,shot))return
   paint()
   result=G.rates(game,session.runs,session.balls,session.wickets).result
   if(result)settleResult()
   return result
  },finish:complete}
 function buttonRetry(){const b=document.createElement('button');b.textContent='Retry';b.onclick=()=>location.reload();return b}
}
