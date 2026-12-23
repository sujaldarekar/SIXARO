import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../src/season.js'
test('lifecycle gates initialization, duplicate entry, background swings, pause and stale resume',()=>{
 const entries=[],l=G.lifecycle(n=>entries.push(n))
 assert.ok(!l.go('GAMEPLAY')&&!l.accepts())
 assert.ok(l.go('MAIN_MENU')&&!l.go('FAKE')&&!l.accepts())
 for(let i=0;i<20;i++){
  assert.ok(l.go('GAMEPLAY')&&!l.go('GAMEPLAY')&&l.accepts())
  assert.ok(!l.go('MAIN_MENU')&&l.go('PAUSED')&&!l.accepts())
  assert.ok(l.go('SETTINGS')&&l.go('PAUSED')&&l.go('GAMEPLAY')&&!l.accepts(1))
  assert.ok(l.go('MATCH_RESULT')&&!l.accepts()&&l.go('MAIN_MENU'))
 }
 assert.equal(entries.filter(n=>n==='GAMEPLAY').length,40)
})
test('profile and opposing sides reject unsupported combinations',()=>{
 const p=G.fresh().profile
 for(const t of G.teams)G.pair(t.id,G.opponent(t.id,.99))
 assert.throws(()=>G.pair('IND','IND'))
 assert.equal(G.profile(p).team,'IND')
 for(const edit of [{style:'Left hand'},{team:'ABC'},{name:'<script>'},{jersey:-1}])assert.throws(()=>G.profile({...p,...edit}))
})
test('validated chase formats, deterministic targets, rates and match endings',()=>{
 const c=G.config({...G.base,overs:1,target:10})
 assert.equal(G.config(G.base).target,G.config({...G.base}).target)
 for(const edit of [{overs:0},{overs:1.2},{target:-1},{length:'BAD'}])assert.throws(()=>G.config({...c,...edit}))
 assert.deepEqual(G.rates(c,4,3,1),{need:6,left:3,crr:8,rrr:12,result:null})
 for(const [r,b,w,v] of [[10,2,0,'Victory'],[9,6,0,'Tie'],[2,1,10,'Defeat'],[4,6,0,'Defeat']])assert.equal(G.rates(c,r,b,w).result,v)
 const s=G.innings(),o={deliveryId:1,legal:false,wide:true,totalRuns:1,battingRuns:0,wicket:false}
 G.record(s,o);G.record(s,o);G.record(s,{...o,deliveryId:2,replay:true})
 assert.equal(s.balls,0);assert.equal(s.runs,1)
})
test('practice remains open after 120 balls and ten wickets and reports measured contacts',()=>{
 const s=G.innings()
 assert.equal(G.practice(s).accuracy,0)
 for(let i=1;i<=150;i++)G.record(s,{deliveryId:i,totalRuns:0,battingRuns:0,legal:true,wicket:i%2===1,contact:i%2===0},{direction:'LEFT',timing:'PERFECT',power:.5})
 assert.equal(G.rates({...G.base,mode:'Practice'},0,s.balls,s.wickets).result,null)
 assert.deepEqual(G.practice(s),{accuracy:50,perfect:100,average:50,peak:50})
})
test('all nine tournament combinations resume and reach a unique winner with no duplicate fixture',()=>{
 for(const f of G.formats)for(const n of [4,8,10]){
  let t=G.cup('IND',n,f,77)
  assert.deepEqual(t,G.cup('IND',n,f,77))
  assert.equal(new Set(t.ids).size,n)
  while(!t.winner){
   const g=G.pending(t)
   G.resolve(t,g.id,{balls:3,wickets:0,runs:g.first+1})
   assert.throws(()=>G.resolve(t,g.id,{}))
   t=JSON.parse(JSON.stringify(t))
  }
  assert.equal(t.winner,'IND')
  assert.equal(t.games.length,f==='Knockout'?n-1:f==='Round robin'?n*(n-1)/2:n/2*(n/2-1)+3)
  assert.ok(t.games.every(g=>g.score))
 }
})
test('net rate charges full quota for all out while retaining legal balls',()=>{
 const t=G.cup('IND',4,'Round robin',42),g=G.pending(t)
 G.resolve(t,g.id,{runs:2,wickets:10,balls:10})
 const x=G.table(t).find(x=>x.id==='IND')
 assert.equal(x.balls,10);assert.equal(x.nrr,6*(2/12-g.first/12));assert.equal(x.l,1)
})
test('career transactions validate scores and grant challenges only once across resume',()=>{
 const d=G.fresh();d.career=G.career(d.profile)
 const c=G.config({...G.base,mode:'Career',seq:1,target:25})
 const s={...G.innings(),runs:25,batRuns:25,fours:3,hits:7,balls:7}
 assert.throws(()=>G.finish(d,c,{...s,fours:-1}))
 assert.equal(d.xp,0)
 const e=G.finish(d,c,s),saved=JSON.parse(JSON.stringify(d))
 assert.equal(e.xp,20+25+12+40+5*50)
 assert.equal(G.level(saved.xp),4);assert.equal(G.tier(saved.xp),1)
 assert.equal(G.finish(saved,c,s),null)
 assert.equal(saved.career.played,1)
 assert.equal(G.finish(saved,{...c,seq:2},s).xp,97)
 assert.equal(G.finish(saved,{...c,seq:3,mode:'Practice'},s),null)
 assert.equal(saved.career.played,2)
})
test('competitive aggregation, history cap, one-time achievements and practice isolation',()=>{
 const d=G.fresh(),s={...G.innings(),runs:60,batRuns:60,fours:3,sixes:8,wickets:2,balls:20,hits:12,misses:8,perfect:1}
 assert.equal(G.analytics(G.totals()).average,'—')
 for(let i=1;i<=101;i++){
  const e=G.finish(d,{...G.base,seq:i,target:60},s)
  assert.equal(e.unlocks.includes(0),i===1)
 }
 const a=G.analytics(d.stats.Overall)
 assert.equal(a.average,'30.00');assert.equal(a.strike,'300.00');assert.equal(a.accuracy,60)
 assert.equal(d.history.length,100);assert.equal(d.stats.Quick.high,60);assert.equal(d.stats.Overall.sixes,808)
 G.aggregate(d.stats.Practice=G.totals(),s)
 assert.equal(d.stats.Overall.matches,101)
})
test('versioned saves survive export and migration, corrupt reads and quota errors are non-destructive',()=>{
 const mem=new Map(),db={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}
 const s=G.storage(db),d=s.load()
 d.settings={reduce:true,overs:10};d.cup=G.cup('IND',10,'Groups + knockout',9)
 d.career=G.career(d.profile)
 G.finish(d,{...G.base,seq:1,target:1,mode:'Career'},{...G.innings(),runs:1,batRuns:1,balls:1})
 assert.ok(s.put(d))
 assert.deepEqual(G.storage(db).load(),d)
 assert.equal(G.decode(JSON.stringify({...d,version:1})).version,2)
 for(const edit of [{xp:-1},{version:10},{settings:{overs:0}},{cup:{...d.cup,winner:'AUS'}},{history:[]}])assert.throws(()=>G.decode(JSON.stringify({...d,...edit})))
 assert.ok(s.put(d));mem.set(G.saveKey,'{')
 const recover=G.storage(db)
 assert.deepEqual(recover.load(),d);assert.ok(!recover.put(d));assert.equal(mem.get(G.saveKey),'{')
 db.setItem=()=>{throw Error('quota')}
 assert.ok(!recover.put(d,true))
})
test('cup elimination, ties and round-robin points preserve completed matches',()=>{
 const t=G.cup('IND',4,'Knockout',90)
 G.resolve(t,G.pending(t).id,{balls:12,wickets:1,runs:0})
 assert.ok(t.winner&&t.winner!=='IND')
 const league=G.cup('IND',8,'Round robin',42)
 const game=G.pending(league)
 G.resolve(league,game.id,{runs:game.first,balls:12,wickets:0})
 const row=G.table(league).find(x=>x.id==='IND')
 assert.equal(row.pts,1);assert.equal(row.tie,1)
 const d=G.fresh();d.cup=league
 assert.deepEqual(G.decode(JSON.stringify(d)).cup,league)
})
test('a later tab cannot overwrite new progress and unsupported profile imports fail',()=>{
 const db={raw:null,getItem(){return this.raw},setItem(k,v){if(k===G.saveKey)this.raw=v}}
 const first=G.storage(db),second=G.storage(db),a=first.load(),b=second.load()
 assert.ok(first.put(a));assert.ok(!second.put(b))
 b.profile.name='<img>'
 assert.throws(()=>G.decode(JSON.stringify(b)))
 assert.equal(G.decode(db.raw).profile.id,a.profile.id)
})
test('real scoring flags retain extras separately from batter runs and count only actual contacts',()=>{
 const s=G.innings()
 G.record(s,{deliveryId:2,legal:false,wicket:false,totalRuns:5,battingRuns:4,contact:true,boundary:true},{timing:'PERFECT',direction:'RIGHT',power:.7})
 assert.equal(s.RIGHT,1);assert.equal(s.runs,5);assert.equal(s.batRuns,4);assert.equal(s.balls,0)
 assert.equal(s.fours,1);assert.equal(G.practice(s).peak,70)
})
test('fixture eligibility, actual tournament trophy and retry protection survive serialization',()=>{
 const d=G.fresh()
 d.cup=G.cup('NZ',4,'Knockout',90)
 for(const seq of [1,2]){
  const {a,b,id,first}=G.pending(d.cup)
  const c={...G.base,mode:'Tournament',overs:2,a,b,fixture:id,target:first+1,seq}
  const score={...G.innings(),batRuns:c.target,runs:c.target,balls:12,hits:12,STRAIGHT:12}
  const event=G.finish(d,c,score)
  assert.equal(event.champion,seq===2)
  assert.equal(G.finish(d,c,score),null)
  assert.deepEqual(G.decode(JSON.stringify(d)),d)
 }
 assert.equal(d.cup.winner,'NZ')
 assert.equal(d.stats.Tournament.cups,1)
 assert.ok(d.awards[9])
})
test('reject wrong tournament opponents and tampered progression before consuming a fixture',()=>{
 const d=G.fresh()
 d.cup=G.cup('IND',4,'Knockout',10)
 const g=G.pending(d.cup)
 const c={...G.base,mode:'Tournament',a:g.b,b:g.a,overs:2,target:g.first+1,fixture:g.id,seq:1}
 assert.throws(()=>G.finish(d,c,{...G.innings(),balls:12}))
 assert.equal(d.sequence,0);assert.equal(G.pending(d.cup).id,g.id)
 assert.throws(()=>G.decode(JSON.stringify({...d,xp:999})))
})
