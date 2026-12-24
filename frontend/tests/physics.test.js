import test from 'node:test'
import assert from 'node:assert/strict'
import * as B from '../src/physics.js'

const hand = {x:.52,y:2.508,z:8.667}
test('a fast segment hits a finite stump at the first entry, not above or beside it', () => {
  const stumps=[{position:{x:0,y:.65,z:-16},geometry:{parameters:{radiusTop:.06,height:1.1}}}]
  const sweep=(x,y)=>B.stumpTime({x,y,z:-10},{x,y,z:-20},stumps)
  assert.ok(Math.abs(sweep(0,.6)-.569)<1e-6)
  assert.equal(sweep(.32,.6),Infinity)
  assert.equal(sweep(0,1.46),Infinity)
})
test('bat overrides wide, high unbounced toss overrides bowled and adds batting runs',()=>{
  const score=(hit,runs,wicket,bounced)=>B.outcome(1,B.defaults,hit,runs,wicket,
    {y:2,bounced},5,1.5)
  assert.equal(score(false,0,false,true).result,'WIDE')
  assert.equal(score(true,4,false,true).totalRuns,4)
  assert.equal(score(true,4,false,false).totalRuns,5)
  assert.equal(score(true,0,true,false).wicket,false)
  assert.equal(score(false,0,true,false).legal,false)
  assert.equal(score(true,0,true,true).wicket,true)
})
function delivery(options) {
  return B.release(hand, options)
}
test('seeded selection is reproducible and contains only supported lines and heights',()=>{
  for(const mode of ['EASY','MEDIUM','HARD']) {
    const sequence=seed=>Array.from({length:80},(_,i)=>B.preset(mode,i,seed))
    const first=sequence(55)
    assert.deepEqual(first,sequence(55))
    if(mode!=='EASY') assert.notDeepEqual(first,sequence(56))
    for(const cfg of first) assert.ok(B.reachable(cfg,B.predict(delivery(cfg)).arrival))
  }
})

test('all pace, length and movement combinations satisfy the velocity and pitch limits',()=>{
  for(const speed in B.physics.speed) for(const length in B.lengths)
    for(const type of ['STRAIGHT','IN','OUT','OFF_SPIN','LEG_SPIN']) {
      const s=delivery({speed,length,type,strength:1})
      while(s.z>-16 && s.time<B.physics.maxDelivery) {
        B.advance(s,B.physics.dt)
        assert.ok(Math.hypot(s.vx,s.vy,s.vz)<=B.physics.maxVelocity+1e-8)
        assert.ok(s.y>=B.physics.radius)
      }
      assert.ok(s.arrival)
    }
})
test('fixed clock bounds stalls and gives identical positions through 144 Hz', () => {
  const positions = []
  for (const fps of [20,30,60,90,120,144]) {
    const s = delivery(), clock = {remainder:0}
    for (let i=0;i<fps*2;i++) B.tick(clock,1/fps,dt=>B.advance(s,dt))
    positions.push(s)
    assert.equal(B.tick(clock,8,()=>{}),B.physics.maxSteps)
    assert.equal(B.tick(clock,NaN,()=>{}),0)
  }
  positions.forEach(p=>assert.deepEqual(p,positions[0]))
})

test('launch, bounce, length order, speed and prediction agree without changing live state', () => {
  for (const speed of Object.keys(B.physics.speed)) {
    for (const length of Object.keys(B.lengths)) {
      const s=delivery({speed,length}), original=structuredClone(s)
      const prediction=B.predict(s)
      assert.deepEqual(s,original)
      assert.equal(s.vz,-B.physics.speed[speed])
      for(let i=0;i<600&&!s.arrival;i++) {
        B.advance(s,B.physics.dt)
        assert.ok(s.y>=.34-1e-8)
        assert.ok(s.y<=hand.y+.30, speed+' '+length+' rose above release allowance')
      }
      assert.deepEqual(s.arrival,prediction.arrival)
      if(length==='TOSS') assert.equal(s.firstBounce,null)
      else assert.ok(Math.abs(s.firstBounce.z-s.targetZ)<1e-6)
    }
  }
  const heights=['YORKER','FULL','GOOD','SHORT'].map(length=>B.predict(delivery({length})).arrival.y)
  assert.ok(delivery().vy<=0)
  assert.ok(Math.abs(heights[2]-.99)<.03)
  assert.deepEqual(heights,[...heights].sort((a,b)=>a-b))
  const times=['FAST','MEDIUM','SLOW'].map(speed=>B.predict(delivery({speed})).arrival.time)
  assert.deepEqual(times,[...times].sort((a,b)=>a-b))
})

test('swing curves before bounce and spin turns only on pitch contact', () => {
  for(const type of ['STRAIGHT','IN','OUT','OFF_SPIN','LEG_SPIN']) {
    const s=delivery({type,strength:1})
    const spin=s.spin
    const sign=type==='IN'||type==='OFF_SPIN' ? -1 : type==='STRAIGHT'?0:1
    assert.equal(s.ax,spin ? 0 : sign*B.physics.swing)
    let vx
    while(!s.firstBounce) {
      vx=s.vx
      B.advance(s,B.physics.dt)
    }
    assert.equal(s.ax,0)
    assert.ok(s.vy>0 && s.vy<5)
    assert.ok(Math.abs(s.vz)<B.physics.speed.MEDIUM*.96)
    if(spin) {
      assert.ok(Math.abs(s.spin)<Math.abs(spin))
      assert.equal(Math.sign(s.vx-vx),sign)
    }
    for(let i=0;i<1200;i++) B.advance(s,B.physics.dt)
    assert.ok(s.rolling && s.vy===0 && s.vz===0)
  }
})
