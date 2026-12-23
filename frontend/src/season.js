export const screens='MAIN_MENU TEAM_SELECTION MATCH_SETUP PRACTICE_SETUP TOURNAMENT CAREER PLAYER_PROFILE STATISTICS ACHIEVEMENTS MATCH_HISTORY SETTINGS CREDITS'.split(' ')
export function lifecycle(onChange){
 let state='LOADING', since=Infinity
 return {
  get state(){return state},
  accepts(stamp=Date.now()){return state==='GAMEPLAY' && stamp>=since},
  go(next){
   const ok=state==='LOADING'?next==='MAIN_MENU':
    state==='GAMEPLAY'?['PAUSED','MATCH_RESULT'].includes(next):
    state==='PAUSED'?['GAMEPLAY','MAIN_MENU','SETTINGS','MATCH_RESULT'].includes(next):
    next==='GAMEPLAY'?['MAIN_MENU','MATCH_SETUP','PRACTICE_SETUP','TOURNAMENT','CAREER','MATCH_RESULT'].includes(state):
    next==='PAUSED'?state==='SETTINGS':screens.includes(next)
   if(!ok||state===next)return false
   const previous=state
   state=next
   since=next==='GAMEPLAY'?Date.now():Infinity
   onChange(next,previous)
   return true
  }
 }
}
export const teams=[
 ['IND','India','#1784ff','#ff952d',92,87],['AUS','Australia','#ffc629','#095e44',90,90],
 ['ENG','England','#80ceff','#d52150',89,86],['NZ','New Zealand','#bbcadd','#303b50',86,88],
 ['SA','South Africa','#27bd88','#ffdc43',87,89],['PAK','Pakistan','#49cc6c','#13694b',85,90],
 ['SL','Sri Lanka','#535eff','#ffbd30',83,84],['BAN','Bangladesh','#0accac','#dd2138',82,81],
 ['AFG','Afghanistan','#377dfa','#db3341',80,87],['WI','West Indies','#eb4877','#ffd764',88,82]
].map(([id,name,color,accent,bat,bowl])=>({id,name,color,accent,bat,bowl,rating:Math.round((bat+bowl)/2)}))
export const team=id=>teams.find(t=>t.id===id)
export function check(ok){if(!ok)throw Error('Invalid or incompatible data')}
export function opponent(id,r=Math.random()){
 const list=teams.filter(t=>t.id!==id)
 check(team(id)&&r>=0&&r<1)
 return list[Math.floor(r*list.length)].id
}
export function pair(a,b){check(team(a)&&team(b)&&a!==b)}
export const number=(n,max=1e9,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max
export function profile(p){
 check(typeof p.name==='string'&&/^[\p{L}\p{N} .'-]{1,24}$/u.test(p.name)&&p.name.trim()&&number(p.jersey,99)&&team(p.team)&&p.style==='Right hand'&&typeof p.id==='string'&&/^[a-z0-9-]{1,50}$/i.test(p.id))
 return {...p,name:p.name.trim()}
}
export function fresh(){return {version:2,profile:{name:'Player',id:crypto.randomUUID(),team:'IND',jersey:7,style:'Right hand'},xp:0,history:[],stats:{},awards:{},challenges:[],settings:{},cups:[],practice:{},sequence:0}}

export const choices={difficulty:['EASY','NORMAL','HARD','EXPERT'],speed:['MEDIUM','SLOW','FAST'],type:['STRAIGHT','IN','OUT','OFF_SPIN','LEG_SPIN'],line:['BATTING','STUMPS','OFF','LEG_STUMP','LEG','OUTSIDE_OFF','OUTSIDE_LEG'],length:['GOOD','SHORT','FULL','TOSS','YORKER'],light:['DAY','EVENING','NIGHT'],quality:['LOW','MEDIUM','HIGH']}
export const base={mode:'Quick',a:'IND',b:'AUS',overs:5,target:0,stadium:'SIXARO Oval',...Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,v[0]])),quality:'MEDIUM'}
export function config(c){
 pair(c.a,c.b)
 check(['Quick','Practice','Tournament','Career'].includes(c.mode)&&number(c.overs,50,1)&&number(c.target,9999)&&c.stadium===base.stadium)
 for(const [k,opts] of Object.entries(choices))check(opts.includes(c[k]))
 return {...c,target:c.target||1+Math.round(c.overs*(5+choices.difficulty.indexOf(c.difficulty)*1.5+(team(c.b).bat-team(c.a).bowl)/10))}
}
export function rates(c,r,b,w){
 const need=Math.max(0,c.target-r),left=c.overs*6-b
 return {need,left,crr:b?6*r/b:0,rrr:left>0?6*need/left:0,result:c.mode==='Practice'?null:!need?'Victory':w>=10||left<=0?need===1?'Tie':'Defeat':null}
}
export const overs=b=>Math.floor(b/6)+'.'+b%6
export function innings(){return {runs:0,batRuns:0,balls:0,wickets:0,fours:0,sixes:0,hits:0,misses:0,perfect:0,power:0,peak:0,LEFT:0,RIGHT:0,STRAIGHT:0,last:0,best:0}}
export function record(s,o,shot){
 if(o.deliveryId<=s.last||o.replay)return false
 s.last=o.deliveryId
 s.runs+=o.totalRuns;s.batRuns+=o.battingRuns;s.balls+=Number(o.legal);s.wickets+=Number(o.wicket)
 if(o.boundary&&o.battingRuns===4)s.fours++
 if(o.boundary&&o.battingRuns===6)s.sixes++
 if(o.contact){
  s.hits++;s[shot.direction]++;s.power+=shot.power;s.peak=Math.max(s.peak,shot.power)
  s.best=Math.max(s.best,o.battingRuns)
  if(shot.timing==='PERFECT')s.perfect++
 }else if(!o.wide)s.misses++
 return true
}
export const pct=(n,d)=>d?Math.round(100*n/d):0

export const drills=[
 ['Free Practice','Explore your stroke','Open',{}],
 ['Timing Practice','Follow the swing cue','Easy',{speed:'SLOW'}],
 ['Straight Drive','Aim straight down the pitch','Easy',{length:'FULL'}],
 ['Directional Shots','Alternate left and right','Normal',{}],
 ['Fast Bowling','React to extra pace','Hard',{speed:'FAST'}],
 ['Spin Bowling','Read off spin after the bounce','Normal',{type:'OFF_SPIN'}],
 ['Yorker','Meet the ball at your feet','Hard',{length:'YORKER'}],
 ['Bouncer','Short length practice','Hard',{speed:'FAST',length:'SHORT'}],
 ['Swing Bowling','Read movement away','Normal',{type:'OUT'}]
]
export function practice(s){
 return {accuracy:pct(s.hits,s.hits+s.misses),perfect:pct(s.perfect,s.hits),average:pct(s.power,s.hits),peak:pct(s.peak,1)}
}

export function dice(seed){
 let x=seed>>>0
 return ()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)
}
export const formats=['Knockout','Round robin','Groups + knockout']
export function cup(player,count,format,seed){
 check([4,8,10].includes(count)&&formats.includes(format)&&team(player)&&number(seed))
 const rand=dice(seed),pool=teams.map(t=>t.id).filter(id=>id!==player)
 const ids=[player]
 while(ids.length<count)ids.push(...pool.splice(Math.floor(rand()*pool.length),1))
 const t={seed,player,ids,format,games:[],round:0,byes:[],groups:[],winner:null}
 if(format==='Knockout')knockout(t,ids)
 else{
  const size=format==='Round robin'?count:count/2
  for(let i=0;i<count;i+=size){
   const group=ids.slice(i,i+size)
   t.groups.push(group)
   group.forEach((a,j)=>group.slice(j+1).forEach(b=>fixture(t,a,b,'Pool '+(i/size+1))))
  }
 }
 advance(t)
 return t
}
function fixture(t,a,b,label){
 if(b===t.player)[a,b]=[b,a]
 const id=t.games.length+1
 t.games.push({id,a,b,label,round:t.round,first:simulate(b,a,t.seed+id*917),score:null})
}
export function simulate(a,b,seed){
 const r=dice(seed),limit=Math.max(.05,.24+(team(a).bat-team(b).bowl)/120)
 let runs=0
 for(let i=0;i<12;i++)runs+=r()<limit?(r()<.32?6:4):Math.floor(r()*3)
 return runs
}
function knockout(t,ids){
 t.round++
 const n=ids.length,power=2**Math.floor(Math.log2(n)),play=power===n?n:2*(n-power)
 t.byes=ids.slice(play)
 for(let i=0;i<play;i+=2)fixture(t,ids[i],ids[i+1],n===2?'Final':n===4?'Semifinal':n===8?'Quarterfinal':'Play-in')
}
export function table(t,ids=t.ids){
 const rows=ids.map(id=>({id,p:0,w:0,l:0,tie:0,pts:0,for:0,against:0,balls:0,used:0,bowled:0,nrr:null}))
 for(const g of t.games){
  if(!g.score||g.round!==0)continue
  for(const x of rows){
   if(x.id!==g.a&&x.id!==g.b)continue
   const a=x.id===g.a
   x.p++;x.for+=a?g.score.runs:g.first;x.against+=a?g.first:g.score.runs
   const other=g.score.againstBalls??12
   x.balls+=a?g.score.balls:other
   const consumed=g.score.wickets===10?12:g.score.balls
   x.used+=a?consumed:other;x.bowled+=a?other:consumed
   if(!g.winner){x.tie++;x.pts++}else if(g.winner===x.id){x.w++;x.pts+=2}else x.l++
  }
 }
 for(const x of rows)if(x.used&&x.bowled)x.nrr=6*(x.for/x.used-x.against/x.bowled)
 return rows.sort((a,b)=>b.pts-a.pts||(b.nrr??0)-(a.nrr??0)||b.w-a.w||a.id.localeCompare(b.id))
}
function settle(g,s){
 if(s.opposition!=null){
  check(!g.score&&number(s.opposition)&&number(s.runs)&&number(s.balls,12)&&number(s.wickets,10)&&number(s.againstBalls,12))
  g.first=s.opposition
  g.score={runs:s.runs,balls:s.balls,wickets:s.wickets,opposition:g.first,againstBalls:s.againstBalls}
  g.winner=s.runs>g.first?g.a:s.runs<g.first?g.b:g.round?[g.a,g.b].sort((a,b)=>team(b).rating-team(a).rating||a.localeCompare(b))[0]:null
  return
 }
 check(!g.score&&number(s.runs)&&number(s.balls,12)&&number(s.wickets,10)&&(s.runs>g.first||s.balls===12||s.wickets===10))
 g.score={runs:s.runs,balls:s.balls,wickets:s.wickets}
 g.winner=s.runs>g.first?g.a:s.runs<g.first?g.b:g.round?[g.a,g.b].sort((a,b)=>team(b).rating-team(a).rating||a.localeCompare(b))[0]:null
}
export const pending=t=>t.games.find(g=>!g.score&&g.a===t.player)
export function resolve(t,id,s){
 const g=pending(t)
 check(g&&id===g.id)
 settle(g,s);advance(t)
}
function advance(t){
 while(!t.winner){
  for(const g of t.games){
   if(g.score||g.a===t.player)continue
   const r=dice(t.seed+g.id*1531)
   let runs=0,balls=0
   while(balls<12&&runs<=g.first){
    balls++
    runs+=r()<.24+(team(g.a).bat-team(g.b).bowl)/120?(r()<.32?6:4):Math.floor(r()*3)
   }
   settle(g,{runs,balls,wickets:0})
  }
  if(pending(t))return
  if(t.format==='Round robin'){t.winner=table(t)[0].id;return}
  let next
  if(!t.round){
   const [a,b]=t.groups.map(ids=>table(t,ids).map(x=>x.id))
   next=[a[0],b[1],b[0],a[1]]
  }else next=t.byes.concat(t.games.filter(g=>g.round===t.round).map(g=>g.winner))
  if(next.length===1)t.winner=next[0]
  else knockout(t,next)
 }
}

export const tiers=['Rookie','Academy Player','Club Cricketer','Domestic Cricketer','International Cricketer','Elite Batter','SIXARO Legend']
export const thresholds=[0,150,450,950,1800,3200,5000]
export const tier=x=>thresholds.findLastIndex(v=>x>=v)
export const level=x=>1+Math.floor(x/100)
export const rewards={run:1,four:4,six:6,finish:20,win:30,chase:10,challenge:50,cup:150}
export const goals=[
 ['Score 25 runs',s=>s.batRuns>=25],['Score 50 runs',s=>s.batRuns>=50],['Score 100 runs',s=>s.batRuns>=100],
 ['Three fours',s=>s.fours>=3],['Three sixes',s=>s.sixes>=3],['Win a match',(_,r)=>r==='Victory'],
 ['Complete a chase',(_,r)=>r==='Victory'],['70% contact over 6+ opportunities',s=>s.hits+s.misses>=6&&practice(s).accuracy>=70],
 ['Beat Hard or Expert',(_,r,c)=>r==='Victory'&&['HARD','EXPERT'].includes(c.difficulty)],['Win a tournament',(_,r,c,cup)=>cup]]
export function career(p){return {team:profile(p).team,played:0,wins:0,runs:0}}
export function award(save,c,s,r,champion){
 for(const k of ['batRuns','fours','sixes'])check(number(s[k]))
 const w=rewards
 let xp=w.finish+s.batRuns*w.run+s.fours*w.four+s.sixes*w.six+(r==='Victory'?w.win+w.chase:0)+(champion?w.cup:0)
 if(c.mode==='Career'){
  save.career.played++;save.career.runs+=s.batRuns
  if(r==='Victory')save.career.wins++
 }
 for(const [i,[,done]] of goals.entries()){
  if(!save.challenges.includes(i)&&done(s,r,c,champion)){save.challenges.push(i);xp+=w.challenge}
 }
 save.xp+=xp
 check(number(save.xp))
 return xp
}
export function figures(){
 return {version:1,balls:0,runs:0,wickets:0,dots:0,catches:0,runouts:0,best:0,cost:0,spells:0}
}
function verdict(c,s){
 if(c.opposition==null)return rates(c,s.runs,s.balls,s.wickets).result
 check(['Full','Bowl'].includes(c.play)&&number(c.opposition)&&number(c.againstBalls,c.overs*6))
 return s.runs===c.opposition?'Tie':s.runs>c.opposition?'Victory':'Defeat'
}
export function finish(save,c,s,defence){
 if(c.seq!==save.sequence+1||c.mode==='Practice')return null
 const r=verdict(c,s)
 check(r)
 const data=structuredClone(save)
 if(c.mode==='Tournament'){
  const g=pending(data.cup)
  check(g&&g.a===c.a&&g.b===c.b&&c.overs===2&&g.first+1===c.target)
  resolve(data.cup,c.fixture,defence?{...s,opposition:c.opposition,againstBalls:c.againstBalls}:s)
 }
 const champion=c.mode==='Tournament'&&data.cup.winner===c.a
 let xp=award(data,c,s,r,champion)
 if(defence){
  const f=data.field??=figures()
  const w=defence.wickets-defence.runouts
  if(!f.spells||w>f.best||w===f.best&&defence.runs<f.cost){f.best=w;f.cost=defence.runs}
  f.spells++;f.balls+=defence.balls;f.runs+=defence.runs;f.wickets+=w
  f.catches+=defence.catches;f.runouts+=defence.runouts
  f.dots+=defence.attack.reduce((n,p)=>n+p.dots,0)
  const bonus=5*w+3*defence.runouts
  xp+=bonus;data.xp+=bonus
 }
 data.sequence=c.seq
 const entry={id:data.profile.id+'-'+c.seq,date:Date.now(),config:c,score:{...s},xp,result:r,champion:!!champion,unlocks:[]}
 if(defence)entry.defence=structuredClone(defence)
 track(data,entry)
 data.history=[entry,...data.history].slice(0,100)
 Object.assign(save,data)
 return entry
}

export function totals(){return {...innings(),matches:0,won:0,lost:0,tied:0,high:0,fifties:0,hundreds:0,cups:0}}
export function aggregate(d,s,r,champion){
 d.matches++
 if(r)d[{Victory:'won',Defeat:'lost',Tie:'tied'}[r]]++
 for(const k of Object.keys(innings()))if(!['last','peak','best'].includes(k))d[k]+=s[k]
 d.best=Math.max(d.best,s.best);d.peak=Math.max(d.peak,s.peak)
 d.high=Math.max(d.high,s.batRuns)
 if(s.batRuns>=100)d.hundreds++
 else if(s.batRuns>=50)d.fifties++
 if(champion)d.cups++
 return d
}
export function analytics(d){
 return {...practice(d),average:d.wickets?(d.batRuns/d.wickets).toFixed(2):'—',strike:d.balls?(100*d.batRuns/d.balls).toFixed(2):'—'}
}
export const badges=[
 ['First Run','Batting runs','batRuns',1],['First Boundary','Fours or sixes','boundaries',1],['Maximum Hit','Six','sixes',1],
 ['First Victory','Victories','won',1],['Half Century','Highest score','high',50],['Century Maker','Highest score','high',100],
 ['Power Hitter','Sixes','sixes',10],['Perfect Timing','Perfect contacts','perfect',1],['Chase Master','Chases won','won',5],
 ['Tournament Champion','Titles','cups',1],['Career Milestone','Career matches','played',5],['SIXARO Legend','Total XP','xp',5000],
 ['First spell','Wickets taken','taken',1],['Safe hands','Catches','caught',1],['Direct pressure','Run-outs','returns',1]]
export function progress(data,key){
 const t=data.stats.Overall||totals()
 return {...t,taken:data.field?.wickets??0,caught:data.field?.catches??0,returns:data.field?.runouts??0,boundaries:t.fours+t.sixes,xp:data.xp,played:data.career?.played||0}[key]
}
function track(d,e){
 for(const k of ['Overall',e.config.mode])aggregate(d.stats[k]??=totals(),e.score,e.result,e.champion)
 badges.forEach(([, ,k,max],i)=>{
  if(!d.awards[i]&&progress(d,k)>=max){d.awards[i]=e.date;e.unlocks.push(i)}
 })
}

export const saveKey='sixaro.season.2'
function validCup(t){
 const mirror=cup(t.player,t.ids.length,t.format,t.seed)
 while(pending(mirror)){
  const g=t.games[pending(mirror).id-1]
  if(!g.score)break
  resolve(mirror,g.id,g.score)
 }
 check(JSON.stringify(t)===JSON.stringify(mirror))
}
export function decode(raw){
 check(typeof raw==='string'&&raw.length<1500000)
 const d=JSON.parse(raw)
 check(d&&typeof d==='object'&&!Array.isArray(d)&&!Object.hasOwn(d,'__proto__'))
 if(d.version===1){d.version=2;d.cups??=[];d.practice??={}}
 check(d.version===2&&number(d.xp)&&number(d.sequence))
 if(d.field!=null)check(d.field.version===1&&Object.keys(figures()).every(k=>number(d.field[k])))
 d.profile=profile(d.profile)
 const obj=x=>check(x&&typeof x==='object'&&!Array.isArray(x)&&!Object.hasOwn(x,'__proto__'))
 for(const v of [d.stats,d.settings,d.awards,d.practice])obj(v)
 const bool=['preview','timing','reduce']
 for(const [k,v] of Object.entries(d.settings)){
  check(bool.includes(k)?typeof v==='boolean':k==='offset'?number(v,150,-150):k==='overs'?number(v,50,1):
   ['difficulty','speed','length','line','type'].includes(k)&&choices[k].includes(v))
 }
 check(Array.isArray(d.challenges)&&new Set(d.challenges).size===d.challenges.length&&d.challenges.every(i=>number(i,goals.length-1)))
 for(const [k,v] of Object.entries(d.awards))check(number(+k,badges.length-1)&&number(v,8640000000000000,1))
 for(const [k,v] of Object.entries(d.practice))check(drills.some(a=>a[0]===k)&&number(v,100))
 if(d.career)check(team(d.career.team)&&number(d.career.played)&&number(d.career.runs)&&number(d.career.wins,d.career.played))
 if(d.cup)validCup(d.cup)
 check(Array.isArray(d.cups)&&d.cups.length<=5)
 for(const t of d.cups){validCup(t);check(t.winner)}
 function numeric(s,keys){
  for(const k of Object.keys(keys))check(k==='peak'||k==='power'?Number.isFinite(s[k])&&s[k]>=0&&s[k]<=(k==='peak'?1:s.hits):number(s[k]))
 }
 for(const [k,s] of Object.entries(d.stats)){
  check(['Practice','Overall','Career','Quick','Tournament'].includes(k))
  numeric(s,totals())
  check(s.hits===s.LEFT+s.RIGHT+s.STRAIGHT&&s.perfect<=s.hits&&s.batRuns<=s.runs&&s.fours*4+s.sixes*6<=s.batRuns)
  if(k!=='Practice')check(s.matches===s.won+s.lost+s.tied)
 }
 check((d.stats.Quick?.matches||0)+(d.stats.Career?.matches||0)+(d.stats.Tournament?.matches||0)===d.sequence)
 check(Array.isArray(d.history)&&d.history.length===Math.min(100,d.sequence)&&(d.stats.Overall?.matches??0)===d.sequence)
 d.history.forEach((e,i)=>{
  const c=config(e.config),s=e.score
  numeric(s,innings())
  if(e.defence){
   numeric(e.defence,innings())
   check(e.defence.runs===c.opposition&&e.defence.balls<=6*c.overs&&e.defence.wickets<=10)
  }
  check(Array.isArray(e.unlocks)&&e.unlocks.every(i=>number(i,badges.length-1))&&c.mode!=='Practice'&&s.hits===s.LEFT+s.RIGHT+s.STRAIGHT&&s.perfect<=s.hits&&s.batRuns<=s.runs)
  check(c.seq===d.sequence-i&&e.id===d.profile.id+'-'+c.seq&&number(e.xp)&&number(e.date,8640000000000000)&&
   e.result&&verdict(c,s)===e.result&&s.balls<=6*c.overs&&s.wickets<=10)
 })
 const recentXP=d.history.reduce((n,e)=>n+e.xp,0)
 check(d.sequence<=100?d.xp===recentXP:d.xp>=recentXP)
 return d
}
export function storage(db){
 let blocked=false,previous=null
 return {
  load(){
   try{
    previous=db.getItem(saveKey)
    if(previous===null)return fresh()
    return decode(previous)
   }catch{
    blocked=true
    try{return decode(db.getItem(saveKey+'.backup'))}catch{return fresh()}
   }
  },
  get blocked(){return blocked},
  put(data,replace=false){
   if(blocked&&!replace)return false
   try{
    const raw=JSON.stringify(data)
    decode(raw)
    if(db.getItem(saveKey)!==previous)return false
    if(previous!==null)db.setItem(saveKey+(blocked?'.damaged':'.backup'),previous)
    db.setItem(saveKey,raw)
    previous=raw;blocked=false;return true
   }catch{return false}
  }
 }
}
