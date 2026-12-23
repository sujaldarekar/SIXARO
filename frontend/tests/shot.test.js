import assert from 'node:assert/strict'
import test from 'node:test'
import { settings, capture, power, launch, trajectory, distanceRuns } from '../src/shot.js'

const origin = {x: 0, y: .94, z: -12.9}
const webcam = n => capture('WEBCAM', 1, {swing_speed:n})

test('speed calibration, clamping, legacy messages and manual simulation', () => {
  for (const invalid of [null, undefined, -1, NaN, Infinity, '900', {}])
    assert.equal(webcam(invalid).normalized, 0)
  assert.equal(webcam(220).normalized, 0)
  assert.equal(webcam(250).normalized, .5)
  assert.equal(webcam(340).normalized, 1)
  assert.equal(webcam(400).normalized, 1)
  assert.equal(webcam(1200).normalized, 1)
  assert.equal(webcam(1e30).normalized, 1)
  assert.equal(capture('WEBCAM', 9, {speed:250}).normalized, .5)
  assert.equal(capture('WEBCAM', 9, {swing_speed:1200, power_speed:250}).normalized, .5)
  assert.equal(capture('MANUAL', 2, {}).normalized, .6)
  assert.equal(capture('WEBCAM', 1, {swing_speed:500},
    {...settings, minSpeed:100, maxSpeed:900}).normalized, Math.sqrt(.5))
})

test('power uses both multipliers and a fair secondary contact floor', () => {
  const input = webcam(1200)
  for (const [timing, factor] of Object.entries(settings.timing))
    for (const [contact, quality] of Object.entries(settings.contact))
      assert.equal(power(input, timing, contact, 1.04).finalPower, factor*quality)
  assert.equal(power(input, 'TOO EARLY', 'GOOD CONTACT', 1.16).timingMultiplier, .8)
  assert.equal(power(input, 'MISS', 'MISS', 1.16).finalPower, 0)
  assert.equal(power(webcam(220), 'PERFECT', 'SWEET SPOT', 1).finalPower, .2)
  assert.ok(Math.abs(power(webcam(250), 'EARLY', 'EDGE', 1).finalPower - .216) < 1e-9)
})

test('bounded impact turns preserve direction, legacy fallback and decaying flight speed',()=>{
  const hit={faceX:.8,batSpeed:25,pace:14,point:{x:.1},quality:'EDGE'}
  for(const direction of ['LEFT','RIGHT','STRAIGHT']){
    const base=launch(direction,.85)
    const shot=launch(direction,.85,settings,hit)
    assert.deepEqual(launch(direction,.85,{...settings,impact:{enabled:false}},hit),base)
    assert.deepEqual(launch(direction,.85,settings,{}),base)
    assert.ok(Math.abs(Math.atan2(shot.velocity.x,shot.velocity.z)-
      Math.atan2(base.velocity.x,base.velocity.z))<=settings.impact.maxTurn+1e-9)
    const f=trajectory(origin,shot)
    assert.ok(f.sample(.5).spin<f.sample(0).spin)
    assert.ok(f.sample(.5).vz<f.sample(0).vz)
    assert.equal(f.runs,6)
  }
})

test('distance bands and continuous crossing before, at and after first bounce', () => {
  assert.deepEqual([0,3.99,4,9.99,10,17.99,18,29].map(n=>distanceRuns(n)), [0,0,1,1,2,2,3,3])
  const shot = launch('RIGHT', .5)
  const ground = trajectory(origin,shot).firstGround.distance
  for (const offset of [-.001,0,.001]) {
    const boundary = {...settings.boundary, radius:ground+offset}
    const f = trajectory(origin,shot,{...settings,boundary})
    assert.equal(f.runs, offset < 0 ? 6 : 4)
    const end = f.sample(10)
    assert.ok(Math.abs(end.distance-boundary.radius)<1e-8)
    assert.ok(end.y >= settings.groundY)
  }
  const shifted = {...origin, x:1.8, z:-13.6}
  const end = trajectory(shifted,launch('LEFT',1)).sample(20)
  assert.ok(Math.abs(Math.hypot(end.x-origin.x,end.z-origin.z)-30)<1e-8)
})

test('deterministic trajectory matrix by direction, speed, timing, contact and frame rate', () => {
  const counts = {}
  for (const direction of ['LEFT','RIGHT','STRAIGHT']) {
    const outcomes = new Set()
    for (const timing of Object.keys(settings.timing)) {
      for (const contact of Object.keys(settings.contact)) {
        let previous = 0
        for (let i=0;i<=10;i++) {
          const result = power(webcam(settings.minSpeed+(settings.maxSpeed-settings.minSpeed)*i/10),timing,contact,1.04)
          const shot = launch(direction,result.finalPower)
          assert.equal(Math.sign(shot.velocity.x), {LEFT:-1, RIGHT:1, STRAIGHT:0}[direction])
          const f = trajectory(origin,shot)
          assert.ok(f.distance >= previous-1e-8)
          previous = f.distance
          assert.ok(f.duration < settings.maxFlightTime)
          for (const fps of [20,30,60,120]) {
            let point
            for (let k=0;k<=Math.ceil(f.duration*fps);k++) {
              point = f.sample(k/fps)
              assert.ok(point.y >= settings.groundY)
            }
            assert.ok(Math.abs(point.distance - f.distance) < 1e-8)
            const runs = f.crossed ? (f.firstGround ? 4 : 6) : distanceRuns(point.distance)
            assert.equal(f.runs, runs)
            outcomes.add(runs)
            counts[runs] = (counts[runs] ?? 0) + 1
          }
        }
      }
    }
    assert.deepEqual([...outcomes].sort(),[0,1,2,3,4,6])
  }
  console.log('Simulated totals', counts)
})
