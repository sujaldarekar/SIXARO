import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three'
import * as Shot from '../src/shot.js'
import * as Bowl from '../src/physics.js'
import * as Motion from '../src/animation.js'
import { Matchday, Cameras } from '../src/presentation.js'
import * as Season from '../src/season.js'
import { ASSET_MANIFEST } from '../src/asset-manifest.js'
import { AssetManager } from '../src/asset-manager.js'

// Run the game's actual state and update functions with browser I/O stubbed.
const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '')

function element() {
  return {
    style: {}, querySelector: element, appendChild() {},
    addEventListener(name, callback) { this[name] = callback },
    animate: () => ({ cancel() {} })
  }
}

function game() {
  const model = Promise.withResolvers()
  const context = vm.createContext({
    Bowl, Motion, ASSET_MANIFEST, AssetManager, Matchday, Cameras,
    Shot: { ...Shot, settings: structuredClone(Shot.settings),
      capture(...args) { return Shot.capture(...args, this.settings) } },
    navigator: { clipboard: { async writeText(text) { this.copied = text } } },
    THREE: { ...THREE, WebGLRenderer: class {
      shadowMap = {}
      setSize() {}
      setPixelRatio() {}
      render() {}
    } },
    GLTFLoader: class { loadAsync() { return model.promise } },
    document: { createElement: element, querySelector: element },
    performance,
    window: { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
      addEventListener(name, callback) { this[name] = callback } },
    requestAnimationFrame() {}, WebSocket: class {}
  })
  const run = code => vm.runInContext(code, context)
  run(source)
  return { run, async load(animated, asset) {
    const scene = new THREE.Group()
    const hand = new THREE.Bone()
    hand.name = 'RightHand'
    scene.add(hand, new THREE.Mesh(new THREE.BoxGeometry()))
    const track = new THREE.NumberKeyframeTrack('RightHand.position[x]', [0, 1], [0, 1])
    model.resolve(asset ?? { scene, animations: animated ? [new THREE.AnimationClip('swing', 1, [track])] : [] })
    await new Promise(resolve => setImmediate(resolve))
  } }
}

test('offline manual playback and debug rendering survive invalid telemetry', async () => {
  const run = await loadedGame()
  prepareStock(run)
  run("socket=null; stock(520); debugEnabled=true; playSwing(); stepGame(.05); animate()")
  assert.ok(run('swingAction.time > 0 && swingAction.timeScale === 2'))
  for (const value of ['undefined','null','NaN','Infinity','-1','"bad"']) {
    run(`stock(530); webcamCalibration.adaptive=true
      acceptSwing({processing_ms:'bad',camera_fps:Infinity})
      updateGuidance(); updateDebug(0)`)
    assert.ok(run("manualCue.textContent.includes('SWING NOW') && cue.textContent.includes('SWING NOW')"))
    run(`handleWebcamInput({swing_detected:true,capture_ms:970,recognition_ms:${value}},0,1000)
      stepGame(.05); animate()`)
    assert.ok(run('swingAction.time > 0 && swingAction.timeScale === 2'))
    run('averageFrameAge=null')
  }
})

test('loading and missing animations both block bowling', async () => {
  const { run, load } = game()
  assert.equal(run('startBowling(); bowlingActive'), false)
  await load(false)
  assert.equal(run('startBowling(); bowlingActive'), false)
  assert.equal(run('modelStatus.textContent'), 'BATTER: NO ANIMATION')
})

test('ready batter can bowl and a missed stock delivery hits the wicket once', async () => {
  const { run, load } = game()
  await load(true)
  assert.equal(run('startBowling(); bowlingActive'), true)
  run('for(let i=0;i<270;i++){ updateBowler(1/60); updateBall(1/60) }')
  assert.equal(run('lastResult'), 'WICKET!')
  assert.equal(run('totalBalls'), 1)
  assert.equal(run('totalRuns'), 0)
  assert.equal(run('totalWickets'), 1)
})

test('full and skipped replays freeze match, input and clock then restore live transforms', async () => {
  const run = await loadedGame()
  run(`
    app.classList={add(){},remove(){}}
    show=Object.assign(Object.create(Matchday.prototype),{
      controls,scorePopup,app,ball,camera,bowler,config:{replay:true, camera:'BATTING'},
      cameras:{reset(){}},menu:{},badge:{},playButton:{},fx:{clear(){},update(){}},
      audio:{last:new Map()},warn:optional
    })
    show.ready(batter,cricketBat)
    const snapshot=()=>JSON.stringify([totalRuns,totalBalls,totalWickets,deliveryId,
      ballCooldown,simulation,attempts.length,lastSwing,recentBalls,scoreMessage.textContent])
  `)
  for(const skip of [true,false]){
    run(`startBowling(); show.tape.record(.1); ball.position.x=42
      camera.position.y=17; show.tape.record(.1)
      completeDelivery(${skip?4:0},${!skip}); ball.position.x=25; camera.position.y=11`)
    const before=run('snapshot()')
    assert.ok(run('show.start(); show.replaying && controls.inert && ball.position.x!==25'))
    run(`for(let i=0;i<12;i++) {
      stepGame(.1); playSwing(); handleWebcamInput({swing_detected:true,swing_id:900})
      if(show.replaying)show.frame(.02)
    }`)
    assert.equal(run('snapshot()'),before)
    run(skip?'show.skip()':'show.frame(1)')
    assert.ok(run('!show.replaying && !controls.inert && ball.position.x===25 && camera.position.y===11'))
    assert.equal(run('completeDelivery(6);snapshot()'),before)
  }
  assert.ok(run('totalRuns===4 && totalWickets===1 && totalBalls===2'))
  assert.ok(run("show.audio.last.set('hit',1); newMatch(); !show.audio.last.size && !show.tape.frames"))
})

test('missed bowling emits pitch but no bat contact audio or particles', async () => {
  const run=await loadedGame()
  run(`const sounds=[];show={begin(){},finish(){},event(name){sounds.push(name)}}
    startBowling(); for(let i=0;i<270;i++){updateBowler(1/60);updateBall(1/60)}`)
  assert.equal(run('sounds.join()'),'pitch')
})

test('all three stump cylinders use ball radius and finite height', () => {
  const { run } = game()
  for (const x of [-0.55, 0, 0.55]) {
    assert.equal(run(`hitsStumps({x:${x}, y:0.65, z:-16})`), true)
  }
  assert.equal(run('hitsStumps({x:0.57, y:0.65, z:-16})'), false)
  assert.equal(run('hitsStumps({x:0, y:1.46, z:-16})'), false)
  assert.equal(run('hitsStumps({x:0, y:1.44, z:-16})'), true)
})

test('unhit delivery aimed at middle stump scores one wicket', async () => {
  const { run, load } = game()
  await load(true)
  // Move the wicket as a group onto the fixed delivery line in this fixture only.
  run('for (const stump of stumps) stump.position.x += BALL_X')
  run('startBowling(); for(let i=0;i<90;i++){ updateBowler(0.05); updateBall(0.05) }')
  assert.equal(run('totalWickets'), 1)
  assert.equal(run('totalBalls'), 1)
  assert.equal(run('lastResult'), 'WICKET!')
})

test('registered hits bypass wickets and retain shot direction', async () => {
  const { run, load } = game()
  await load(true)
  for (const direction of ['LEFT', 'RIGHT', 'STRAIGHT']) {
    run(`startBowling(); playSwing('WEBCAM','${direction}'); ballMoving=true;
      ball.position.set(0,0.65,-16); registerHit(); updateBall(1/60)`)
    assert.equal(run('shotDirection'), direction)
    assert.equal(run('totalWickets'), 0)
    assert.equal(run('ballWasHit'), true)
    run('stopBowling()')
  }
})
async function loadedGame() {
  const fixture = game()
  await fixture.load(true)
  return fixture.run
}

test('blade face, scaled blade, rotated near miss and handle exclusion', async () => {
  const run = await loadedGame()
  run('const batPose = pose(), probe = new THREE.Vector3()')
  assert.equal(run('touchesBlade(probe.set(0,-1.3,0.29), batPose)'), true)
  assert.equal(run('touchesBlade(probe.set(0,0.2,0), batPose)'), false)
  run('batPose.q.setFromAxisAngle(new THREE.Vector3(0,0,1), Math.PI/4)')
  assert.equal(run('touchesBlade(probe.set(0.2,-1.2,0), batPose)'), false)
  run('batPose.s.set(1,2,1); batPose.p.set(2,1,0)')
  assert.equal(run('touchesBlade(probe.set(0,-2.6,0.29).applyQuaternion(batPose.q).add(batPose.p), batPose)'), true)
})

test('ball and blade sweep, rotation and contact window clipping', async () => {
  const run = await loadedGame()
  run('const a=pose(), b=pose(), u=new THREE.Vector3(0,-1,-2), v=new THREE.Vector3(0,-1,2)')
  assert.ok(run('sweepBlade(u,v,a,b,1,1.08)') > 0)
  assert.equal(run('sweepBlade(u,v,a,b,0.15,0.2)'), -1)
  assert.equal(run('sweepBlade(u,v,a,b,6.1,6.3)'), -1)
  run('a.p.x=-2; b.p.x=2; u.z=0')
  assert.ok(run('sweepBlade(u,u,a,b,1,1.08)') > 0)
  run('a.p.x=b.p.x=0; const axis=new THREE.Vector3(0,0,1); a.q.setFromAxisAngle(axis,-1); b.q.setFromAxisAngle(axis,1)')
  assert.ok(run('sweepBlade(u,u,a,b,1,1.08)') > 0)
})

test('timing thresholds, geometric quality and duplicate hit protection', async () => {
  const run = await loadedGame()
  assert.equal(run('[-.2,-.05,0,.05,.2,NaN].map(classifyTiming).join()'),
    'TOO EARLY,EARLY,PERFECT,LATE,TOO LATE,MISS')
  assert.equal(run('classifyContact({x:0,y:-1.3})'), 'SWEET SPOT')
  assert.equal(run('classifyContact({x:.15,y:-1.3})'), 'EDGE')
  assert.equal(run('classifyContact({x:0,y:-1.9})'), 'TOE END')
  run('startBowling(); ballMoving=true; registerHit(); flightTime=0.2; registerHit()')
  assert.equal(run('flightTime'), 0.2)
})

test('stale, duplicate and out-of-order swings are rejected across reconnects', () => {
  const { run } = game()
  run('const msg={session_id:"a", frame_seq:2, swing_id:1, swing_detected:true, capture_ms:100}')
  assert.equal(run('acceptSwing(msg,130)'), true)
  assert.equal(run('previousSwingState=false; acceptSwing({...msg, frame_seq:3},135)'), false)
  assert.equal(run('acceptSwing({...msg, swing_id:2},135)'), false)
  assert.equal(run('acceptSwing({...msg, frame_seq:4, swing_id:2},600)'), false)
  assert.equal(run('acceptSwing({...msg, session_id:"b"},140)'), true)
})

test('debug controls default off and never move gameplay objects', async () => {
  const run = await loadedGame()
  assert.equal(run('helpers.visible'), false)
  run("window.keydown({code:'KeyL'})")
  assert.equal(run('selectedLine'), 'BATTING')
  run("window.keydown({code:'KeyD'}); window.keydown({code:'KeyL'}); updateDebug(1/60)")
  assert.equal(run('selectedLine'), 'STUMPS')
  assert.equal(run('helpers.visible'), true)
  assert.equal(run('ball.position.x'), 0)
  assert.equal(run('diagnostics.textContent.includes("60 FPS")'), true)
  assert.equal(run("window.keydown({code:'KeyD'}); helpers.visible"), false)
})

test('selected lines are fixed at run-up and each result counts once', async () => {
  const run = await loadedGame()
  for (const line of ['STUMPS','OFF','LEG','BATTING']) {
    run(`selectedLine='${line}'; startBowling(); selectedLine='LEG'
      for(let i=0;i<270;i++) stepGame(1/60)`)
    assert.equal(run('lastResult'), ['OFF','STUMPS','BATTING'].includes(line) ? 'WICKET!' : 'DOT BALL')
    run('stopBowling()')
  }
  assert.equal(run('totalBalls'), 4)
  assert.equal(run('totalWickets'), 3)
})

test('line shortcuts, repeat guard, focused picker and automatic next delivery', async () => {
  const run = await loadedGame()
  assert.equal(run('panel.style.display'), 'none')
  run("window.keydown({key:'D'}); startBowling(); window.keydown({key:'l',target:linePicker})")
  assert.equal(run('linePicker.value'), 'STUMPS')
  run("window.keydown({key:'L',repeat:true})")
  assert.equal(run('selectedLine'), 'STUMPS')
  for (const line of ['OFF','LEG','BATTING']) {
    assert.equal(run("window.keydown({key:'L'}); linePicker.value"), line)
  }
  run("linePicker.value='OFF'; linePicker.change(); updateDebug(0)")
  assert.equal(run('activeLine.textContent'), 'Active: BATTING')
  run('for(let i=0;i<440;i++) stepGame(1/60)')
  assert.equal(run('deliveryLine'), 'OFF')
  assert.equal(run('lastResult'), 'WICKET!')
  run("window.keydown({key:'d'})")
  assert.equal(run('panel.style.display'), 'none')
})

test('event rejection and speed survive stationary messages', () => {
  const { run } = game()
  run('acceptSwing({swing_detected:true,swing_speed:430,swing_id:3,capture_ms:0},400)')
  assert.equal(run('eventReason'), 'REJECTED: STALE FRAME')
  run('acceptSwing({swing_detected:true,swing_speed:430,swing_id:3},401); acceptSwing({},402)')
  assert.equal(run('eventReason'), 'REJECTED: DUPLICATE ID')
  assert.equal(run('detectionSpeed'), 430)
})

async function withBatter(check) {
  // Skip texture decoding only. Use the real skeleton, keyframes, scale and bat.
  const previousSelf = globalThis.self
  const previousBitmap = globalThis.createImageBitmap
  try {
    globalThis.self = globalThis
    globalThis.createImageBitmap = async () => ({width:1,height:1})
    const bytes = readFileSync(new URL('../public/models/batter.glb', import.meta.url))
    const glb = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength), '')
    const { run, load } = game()
    await load(true, glb)
    await check(run)
  } finally {
    globalThis.self = previousSelf
    globalThis.createImageBitmap = previousBitmap
  }
}

test('hand-only transform matches a full rig update throughout a real stroke', async()=>{
  await withBatter(run=>{
    assert.equal(run(`(()=>{
      playSwing('MANUAL','STRAIGHT')
      for(let i=0;i<600;i++){
        stepGame(1/120)
        updateBatAttachment()
        const p=cricketBat.position.clone(), q=cricketBat.quaternion.clone()
        batter.updateMatrixWorld(true)
        const rotation=handBone.getWorldQuaternion(new THREE.Quaternion())
        const position=handBone.getWorldPosition(new THREE.Vector3())
          .add(BAT_HAND_POSITION_OFFSET.clone().applyQuaternion(rotation))
        if(!p.equals(position)||!q.equals(rotation.multiply(batRotationOffsetQuaternion)))return false
      }
      return true
    })()`),true)
  })
})

test('unchanged HUD text does not replace the text node',()=>{
  const {run}=game()
  assert.equal(run(`(()=>{
    let writes=0,value=''
    const node={get textContent(){return value},set textContent(v){writes++;value=v}}
    for(const text of ['ready','ready','hit','hit'])setStatusText(node,text)
    return writes===2 && value==='hit'
  })()`), true)
})

test('real right-hand stroke passes all phases and recovers the original batting stance', async()=>{
  await withBatter(run=>{
    run(`updateBatAttachment()
      const stanceBat=cricketBat.position.clone()
      const phases=new Set()
      playSwing('MANUAL','STRAIGHT')
      for(let i=0;i<540;i++){
        stepGame(1/60)
        phases.add(Motion.phase(swingAction,recoveryActive,false,batting))
      }`)
    assert.match(run('handBone.name'),/RightHand/)
    assert.equal(run("[...phases].join()"),'PREPARATION,SHOT,FOLLOW_THROUGH,RECOVERY,BATTING_IDLE')
    assert.ok(run('cricketBat.position.distanceTo(stanceBat)<1e-6'))
    assert.ok(run(`battingStancePose.every(p=>p.position.equals(p.object.position) &&
      p.scale.equals(p.object.scale) && p.quaternion.equals(p.object.quaternion))`))
  })
})

function prepareStock(run) {
  run(`startBowling(); while(!ballMoving) stepGame(1/60)
    const stockZ=deliveryStartPosition.z
    function stock(ms) {
      stopBowling(); totalBalls=0; startBowling()
      bowlerState='IDLE'; bowlerReleased=true; ballMoving=true
      deliveryStartPosition.z=stockZ
      incoming=Bowl.release(deliveryStartPosition,delivery)
      prediction=Bowl.predict(incoming)
      while(arrivalSeconds()>ms/1000+1e-9) updateBall(Math.min(1/120,arrivalSeconds()-ms/1000))
    }`)
}

test('accepted speed stays bound to the GLB swing through contact and scoring', async () => {
  await withBatter(run => {
    prepareStock(run)
    run(`stock(520)
      const eventData = {session_id:'session',swing_id:17,swing_detected:true,
        swing_direction:'RIGHT',capture_ms:970,swing_speed:1020,power_speed:930}
      handleWebcamInput(eventData,0,1000)
      handleWebcamInput({speed:0, swing_detected:false})
      handleWebcamInput({...eventData,power_speed:220},0,1000)
      handleWebcamInput({...eventData,swing_id:18,power_speed:1200},0,1600)
      for(let i=0;i<60 && !impact;i++) stepGame(1/60)`)
    assert.equal(run('shotResult.swingId'),17)
    assert.equal(run('shotResult.capturedSpeed'),930)
    assert.equal(run('shotResult.direction'),'RIGHT')
    assert.equal(run('shotResult.firstGround'),null)
    assert.equal(run('shotResult.result'),null)
    run(`for(let i=0;i<600 && !deliveryCompleted;i++) stepGame(1/60)
      completeDelivery(6); updateDebug(0)`)
    const report = JSON.parse(run('shotReport()'))
    assert.equal(report.shotResult.runs,run('totalRuns'))
    assert.equal(run('totalBalls'),1)
    assert.ok(run("powerLabel.textContent.includes('930 px/s')"))
    assert.equal(run('powerResult.textContent'),report.result)
    assert.ok(report.shotResult.maxDistance>0)
    assert.ok(report.shotResult.velocity.x>0)
    assert.equal(report.attempts[0].speedPxS,930)
    run('for(let i=0;i<140;i++) stepGame(1/60)')
    assert.equal(run('powerResult.textContent'),report.result)
    run('for(let i=0;i<60;i++) stepGame(1/60)')
    assert.equal(run('powerLabel.textContent'),'')
    assert.equal(run('shotResult'),null)
  })
})

test('filtered webcam speeds support ground and airborne boundaries with the actual GLB', async () => {
  await withBatter(run => {
    prepareStock(run)
    let id = 0
    for (const direction of ['LEFT','RIGHT','STRAIGHT']) {
      for (const [speed, runs] of [[220,1],[230,2],[245,3],[263,4],[300,4],[330,6],[400,6]]) {
        run(`stock(520)
          handleWebcamInput({swing_detected:true, swing_id:${++id}, swing_direction:'${direction}',
            swing_speed:800, power_speed:${speed}})
          for(let i=0;i<480 && !deliveryCompleted;i++) stepGame(1/60)`)
        assert.equal(run('shotResult.runs'),runs,direction+' '+speed)
        assert.equal(run('shotResult.crossed'),runs>=4)
        assert.equal(run('shotResult.firstGround===null'),runs===6)
      }
    }
  })
})

test('early and late webcam inputs can reach the rope with genuine contact', async () => {
  await withBatter(run => {
    prepareStock(run)
    let id = 0
    for (const fps of [20,30,60,120]) {
      for (const ms of [350,450,700,900]) {
        for (const [speed, runs] of [[263,4],[330,6]]) {
          run(`stock(${ms}); cueBaseline=130
            handleWebcamInput({swing_detected:true,swing_id:${++id},capture_ms:970,
              recognition_ms:100,power_speed:${speed}},0,1000)
            for(let i=0;i<8*${fps} && !deliveryCompleted;i++)stepGame(1/${fps})`)
          assert.equal(run('shotResult?.runs'),runs, fps+' FPS '+ms+' ms '+speed+' px/s')
          assert.equal(run('attempts[0].minGap'),0)
          assert.equal(run('totalBalls'),1)
        }
      }
    }
  })
})

test('manual power controls require GLB contact, ignore incoming bounce and preserve scoring at every FPS', async () => {
  await withBatter(run => {
    prepareStock(run)
    run(`socket=null; minimumControl.value='1300';minimumControl.change()
        maximumControl.value='bad';maximumControl.change()`)
    assert.equal(run('Shot.settings.minSpeed'),220)
    assert.equal(run('Shot.settings.maxSpeed'),340)
    for (const level of [0,20,40,60,80,100]) {
      const results = []
      for (const fps of [20,30,60,120]) {
        run(`stock(520); manualControl.value='${level}';manualControl.input()
          playSwing()
          for(let i=0;i<9*${fps} && !deliveryCompleted;i++) stepGame(1/${fps})`)
        assert.ok(run('impact && deliveryCompleted'))
        assert.equal(run('shotResult.normalized'),level/100)
        assert.equal(run('totalBalls'),1)
        results.push(run('shotResult.runs'))
      }
      console.log('GLB manual %',level,run('shotResult.quality'),run('shotResult.finalPower'),results)
      assert.equal(new Set(results).size,1)
      if (level===100) assert.ok(run('shotResult.runs===6 && shotResult.firstGround===null'))
    }
    run('stock(200); playSwing(); for(let i=0;i<90;i++)stepGame(1/60)')
    assert.equal(run('shotResult'),null)
    assert.equal(run('lastResult'), 'WICKET!')
  })
})

test('final delivery closes five overs once and new match clears shot state', async () => {
  const run = await loadedGame()
  run('startBowling(); totalBalls=29; completeDelivery(3); completeDelivery(6)')
  assert.ok(run("matchOver && !bowlingActive && getOvers()==='5.0' && lastResult==='TRIPLE'"))
  assert.equal(run('totalRuns'),3)
  run('newMatch()')
  assert.ok(run('!matchOver && !deliveryCompleted && !totalBalls && !totalWickets && !totalRuns'))
  assert.equal(run('powerResult.textContent'),'')
  for (const [runs,label] of [[1,'SINGLE'],[2,'DOUBLE'],[4,'FOUR!'],[6,'SIX!']]) {
    assert.equal(run(`startBowling(); completeDelivery(${runs}); lastResult`),label)
  }
  run('startBowling(); totalWickets=9; completeDelivery(0,true)')
  assert.ok(run('matchOver && totalWickets===10'))
})

test('TEST SWING and zero-delay webcam follow the same GLB stroke', async () => {
  await withBatter(run => {
    prepareStock(run)
    run('stock(520); playSwing("MANUAL","STRAIGHT"); for(let i=0;i<40;i++) stepGame(1/60)')
    const manual = run('impact')
    assert.ok(run('impact'))
    run(`stock(520); handleWebcamInput({swing_detected:true,swing_id:1,capture_ms:1000,
      recognition_ms:0,swing_direction:"STRAIGHT"},performance.now(),1000)
      for(let i=0;i<40;i++) stepGame(1/60)`)
    const webcam = run('impact')
    assert.equal(webcam.clipTime, manual.clipTime)
    assert.equal(webcam.timing, manual.timing)
    assert.equal(webcam.quality, manual.quality)
    assert.ok(webcam.point.distanceTo(manual.point) < 1e-6)
    assert.equal(run('attempts[0].source'), 'WEBCAM')
  })
})

test('real GLB preparation rate comparison and measured delay compensation', async () => {
  await withBatter(run => {
    prepareStock(run)
    run('webcamCalibration.adaptive = true')
    let id = 0
    function swing(delay, physicalLead, fps, direction) {
      const age = Math.min(delay, 30)
      run(`stock(${physicalLead-delay})
        handleWebcamInput({swing_detected:true,swing_id:${++id},capture_ms:${1000-age},
          recognition_ms:${delay-age},swing_direction:'${direction}'},performance.now(),1000)
        for(let i=0;i<.8*${fps};i++) stepGame(1/${fps})`)
      return run('!!impact')
    }
    for (const rate of [2,2.5,3]) {
      run('webcamCalibration.maxRate='+rate)
      const lead = 800/rate + 120
      assert.equal(swing(200,lead+200,60,'LEFT'), true)
      assert.ok(Math.abs(run('attempts[0].preparationMs')-lead)<.01)
      assert.equal(run('shotDirection'),'LEFT')
      assert.equal(swing(150,520,60,'RIGHT'),rate===3)
    }
    for (const fps of [20,30,60,120]) {
      for (const delay of [30,60,100,150,200]) {
        const lead = Math.max(520, delay + 800/3 + 120)
        const direction = ['LEFT','RIGHT','STRAIGHT'][id%3]
        assert.equal(swing(delay,lead,fps,direction),true,delay+'ms at '+fps)
        assert.equal(run('shotDirection'),direction)
        assert.equal(run('attempts[0].contact'),'VALID CONTACT')
        assert.equal(run('attempts[0].minGap'),0)
        assert.equal(run('attempts[0].estimatedInputMs'),delay)
      }
    }
    assert.equal(swing(200,520,60,'RIGHT'),false)
    assert.equal(swing(100,300,60,'LEFT'),false)
    assert.equal(swing(100,850,60,'RIGHT'),false)
  })
})

test('webcam calibration is advisory and diagnostics persist across rejections', async () => {
  const run = await loadedGame()
  prepareStock(run)
  run(`stock(520); calibration.value='100'; calibration.input(); updateDebug(0)`)
  assert.equal(run('attempted'),false)
  run(`const msg = {swing_detected:true,swing_id:5,capture_ms:900,recognition_ms:0}
    handleWebcamInput(msg,performance.now(),1000)
    for(let i=0;i<50;i++) stepGame(1/60)
    handleWebcamInput(msg,performance.now(),1000)
    handleWebcamInput({...msg,swing_id:6},performance.now(),1300)`)
  const report = JSON.parse(run('shotReport()'))
  assert.equal(report.attempts.length,3)
  assert.equal(report.attempts[0].estimatedInputMs,200)
  assert.equal(report.attempts[0].quality,'MISS')
  assert.equal(report.attempts[1].rejection,'REJECTED: DUPLICATE ID')
  assert.equal(report.attempts[2].rejection,'REJECTED: STALE FRAME')
  assert.equal(run('acceptSwing({}); attempts.length'),3)
  await run('copyButton.click()')
  assert.deepEqual(JSON.parse(run('navigator.clipboard.copied')), report)
  assert.equal(run('beginBowlerDelivery(); attempts.length'),0)
})

test('socket reception records the accepted event and its timing stages', async () => {
  const run = await loadedGame()
  prepareStock(run)
  run(`stock(520); const stamp=Date.now()
    socket.onmessage({data:JSON.stringify({
      frame_seq:1,swing_id:12,swing_detected:true,swing_direction:'LEFT',swing_speed:693,
      capture_ms:stamp-35,detected_ms:stamp-5,sent_ms:stamp-2,recognition_ms:65,
      read_ms:10,tracking_ms:.1,recognition_cpu_ms:.05,inference_ms:25,camera_fps:30
    })})`)
  const row = JSON.parse(run('shotReport()')).attempts[0]
  assert.equal(row.swingId,12)
  assert.equal(row.direction,'LEFT')
  assert.equal(row.speedPxS,693)
  assert.equal(row.readMs,10)
  assert.equal(row.estimatedInputMs,row.captureToReceiptMs+65)
  assert.equal(row.accepted,true)
  assert.ok(row.receiptToActivationMs>=0)
})

test('real blade hits after reacting to the visible manual and first webcam cues', async () => {
  await withBatter(run => {
    for (const fps of [20, 30, 60, 120]) {
      for (const webcam of [false, true]) {
        run(`stopBowling(); startBowling()
          recognitionEstimate = null
          acceptSwing({camera_fps:15,capture_ms:960},1000)
          for(let i=0;i<5*${fps};i++){
            stepGame(1/${fps}); updateGuidance()
            const indicator = ${webcam} ? cue : manualCue
            if(indicator.style.display === 'block' && indicator.textContent.includes('SWING NOW')) break
          }`)
        assert.ok(run((webcam ? 'cue' : 'manualCue')+".textContent.includes('SWING NOW')"))
        run(`for(let i=0;i<${Math.round((webcam ? .35 : .21)*fps)};i++) stepGame(1/${fps})
          if (${webcam}) handleWebcamInput({swing_detected:true,swing_id:${fps},
            capture_ms:960,recognition_ms:100},performance.now(),1000)
          else playSwing()
          for(let i=0;i<${fps} && !impact;i++) stepGame(1/${fps})`)
        assert.ok(run('impact && ballWasHit'), fps+' FPS webcam='+webcam)
      }
    }
  })
})

test('webcam cue stays stable and real blade tolerates faster and slower recognition', async () => {
  await withBatter(run => {
    for (const delay of [50, 200, 100, 170]) {
      run(`stopBowling(); startBowling()
        acceptSwing({camera_fps:15,capture_ms:970},1000)
        for(let i=0;i<300;i++){
          stepGame(1/60); updateGuidance()
          if(cue.style.display==='block' && cue.textContent.includes('SWING NOW')) break
        }`)
      const baseline = run('cueBaseline')
      assert.ok(Number.isFinite(baseline))
      run(`acceptSwing({camera_fps:10,capture_ms:920},1000)
        for(let i=0;i<${Math.round((235+30+delay)*.06)};i++) {
          stepGame(1/60); updateGuidance()
        }
        socket.onmessage({data:JSON.stringify({swing_detected:true,swing_id:${run('deliveryId')},
          capture_ms:Date.now()-30, recognition_ms:${delay}, camera_fps:15})})`)
      assert.equal(run('cueBaseline'), baseline)
      assert.equal(run('webcamRate({capture_ms:970, recognition_ms:NaN},1000)'), 2)
      assert.ok(run('prepRate >= .8/.9 && prepRate <= 5'))
      run('for(let i=0;i<60 && !impact;i++) stepGame(1/60)')
      assert.ok(run('impact && ballWasHit && swingAction.timeScale === 2'), delay+' ms')
    }
  })
})

test('hand release, real extras, legal fallback and settings isolation', async()=>{
  const run=await loadedGame()
  run(`selectedLine='OUTSIDE_OFF';startBowling();while(!ballMoving)stepGame(1/120)
    bowler.updateMatrixWorld(true)
    const handAtRelease=rightBowlerArm.hand.getWorldPosition(new THREE.Vector3())`)
  assert.ok(run('deliveryStartPosition.distanceTo(handAtRelease)<1e-6'))
  run("selectedLine='BATTING';nextBowling.speed='FAST';while(!deliveryCompleted)stepGame(1/60)")
  assert.equal(run('outcome.speed'),'MEDIUM')
  assert.ok(run("outcome.wide && totalBalls===0 && totalRuns===1"))
  run(`nextBowling.length='TOSS';nextBowling.high=true
    beginBowlerDelivery();while(!deliveryCompleted)stepGame(1/60)`)
  assert.ok(run("outcome.noBall && totalBalls===0 && totalRuns===2 && !totalWickets"))
  run('beginBowlerDelivery();while(!deliveryCompleted)stepGame(1/60)')
  assert.ok(run('outcome.legal && totalBalls===1'))
  run('newMatch()')
  assert.ok(run('!outcome && !incoming && !consecutiveExtras && !totalRuns'))
})

const presets = ['MEDIUM','HARD'].flatMap(mode=>Bowl.presets[mode].map(
  ([speed,length,type,strength,offset])=>({mode,speed,length,type,strength,offset})))

test('all preset combinations allow real GLB contact and consistent scoring at four frame rates', async()=>{
  await withBatter(run=>{
    prepareStock(run)
    for(const row of presets) {
      const scores=[]
      for(const fps of [20,30,60,120]) {
        run(`Object.assign(nextBowling,${JSON.stringify(row)});stock(520);playSwing()
          for(let i=0;i<9*${fps}&&!deliveryCompleted;i++)stepGame(1/${fps})`)
        assert.ok(run('Bowl.reachable(delivery,prediction.arrival) && impact && outcome.contact'),JSON.stringify(row))
        scores.push(run('outcome.totalRuns'))
      }
      assert.equal(new Set(scores).size,1)
    }
  })
})

if(process.env.SIXARO_BALANCE === '1') test('write Phase 4 balance sweep', async()=>{
  await withBatter(run=>{
    prepareStock(run)
    const rows=['group,speed,length,type,strength,offset,eta_s,actual_s,height,hit_intervals_ms,gap,quality,vx,vy,vz,travel,bounced,runs']
    const cases=[...presets]
    for(const speed of Object.keys(Bowl.physics.speed))
      for(const length of Object.keys(Bowl.lengths))
        for(const type of ['STRAIGHT','IN','OUT','OFF_SPIN','LEG_SPIN'])
          cases.push({mode:'CUSTOM',speed,length,type,strength:.8,offset:0})
    const round=n=>Number(n.toFixed(4))
    for(const row of cases) {
      run(`Object.assign(nextBowling,${JSON.stringify(row)});stock(520)
        while(!incoming.arrival && ballMoving)updateBall(1/120)`)
      const expected=run('prediction.arrival')
      const actual=run('incoming.arrival')
      const bands=[]
      for(let ms=150;ms<=1150;ms+=50) {
        run(`stock(${ms});playSwing()
          for(let i=0;i<84&&!impact&&ballMoving;i++)stepGame(1/60)`)
        if(run('!!impact')) {
          if(bands.at(-1)?.[1]===ms-50) bands.at(-1)[1]=ms
          else bands.push([ms,ms])
        }
      }
      run('stock(520);playSwing();for(let i=0;i<540&&!deliveryCompleted;i++)stepGame(1/60)')
      const shot=run('shotResult')
      rows.push([row.mode,row.speed,row.length,row.type,row.strength,row.offset,
        round(expected.time),round(actual.time),round(actual.y),bands.map(b=>b.join('-')).join('|'),
        run('attempts[0].minGap'),shot?.quality??'MISS',...[shot?.velocity.x,shot?.velocity.y,
        shot?.velocity.z,shot?.maxDistance].map(n=>n==null?'':round(n)),!!shot?.firstGround,
        run('outcome.totalRuns')].join(','))
    }
    writeFileSync(new URL('../../PHASE4_BALANCE.csv',import.meta.url),rows.join('\n')+'\n')
  })
})

test('stumps before the blade dismiss, and a struck ball can break a wicket once', async()=>{
  await withBatter(run=>{
    prepareStock(run)
    run(`stock(520); stumps[0].position.set(0,.65,-12.1); playSwing()
      for(let i=0;i<100&&!deliveryCompleted;i++)stepGame(1/60)`)
    assert.ok(run('outcome.wicket && !impact && totalWickets===1'))
    run(`stumps[0].position.set(-.25,.65,-16);stock(520);playSwing()
      for(let i=0;i<60&&!impact;i++)stepGame(1/60)
      stumps[0].position.copy(ball.position);stepGame(.1)`)
    assert.ok(run('outcome.contact && outcome.wicket && totalWickets===2 && totalBalls===1'))
  })
})

test('leg stump and outside lines, focus guards and prediction failure',async()=>{
  const run=await loadedGame()
  run(`window.keydown({key:'d',target:{matches(){return true}}})`)
  assert.equal(run('debugEnabled'),false)
  for(const line of ['LEG_STUMP','OUTSIDE_LEG','OUTSIDE_OFF']){
    run(`stopBowling();selectLine('${line}');startBowling()
      while(!ballMoving)stepGame(1/60)
      prediction=null;updateDebug(0);updateGuidance()
      for(let i=0;i<400&&!deliveryCompleted;i++)stepGame(1/60)`)
    assert.equal(run('cue.style.display'),'none')
    assert.equal(run('outcome.result'),line==='LEG_STUMP'?'WICKET!':'WIDE')
  }
})

test('actual GLB contact with the stock delivery at 20/30/60/120 FPS', async () => {
  await withBatter(run => {
    for (const fps of [20,30,60,120]) {
      run(`stopBowling(); startBowling()
        for(let i=0;i<5*${fps};i++) {
          if(ballMoving && !attempted) {
            const left = arrivalSeconds()
            if(left <= batting.center/batting.approachRate + 0.5/${fps}) playSwing()
          }
          stepGame(1/${fps})
          if(impact) break
        }`)
      assert.ok(run('impact && impact.clipTime >= batting.open && impact.clipTime <= batting.close'), fps+' FPS')
      assert.equal(run('impact.timing'), 'PERFECT')
      assert.equal(run('totalWickets'), 0)
    }
  })
})

test('webcam swings get the wider timing window but still require blade contact', async () => {
  await withBatter(run => {
    prepareStock(run)
    let id = 0
    for (const ms of [150, 250, 300, 330, 350, 400, 440, 610, 700, 740, 790, 900, 1000, 1150]) {
      run(`stock(${ms}); cueBaseline=130
        handleWebcamInput({swing_detected:true,swing_id:${++id},capture_ms:970,
          recognition_ms:100},performance.now(),1000)
        for(let i=0;i<80 && !impact;i++) stepGame(1/60)`)
      assert.equal(run('!!impact'), ms >= 250 && ms <= 1000, ms+' ms')
      if (run('!!impact')) assert.equal(run('attempts[0].minGap'), 0)
    }
  })
})

test('actual GLB activation sweep, contact feedback, misses and reset', async () => {
  await withBatter(run => {
    run('startBowling(); while(!ballMoving) stepGame(1/60); const releaseZ=deliveryStartPosition.z')
    for (const fps of [20,30,60,120]) {
      for (const ms of [150,250,300,330,350,370,400,440,455,490,520,575,610,645,680,710,740,790,900,1000,1150]) {
        const hit = ms >= 250 && ms <= 1000
        run(`stopBowling(); totalBalls=0; startBowling()
          bowlerState='IDLE'; bowlerReleased=true; ballMoving=true
          deliveryStartPosition.z=releaseZ
          incoming=Bowl.release(deliveryStartPosition,delivery)
      prediction=Bowl.predict(incoming)
      while(arrivalSeconds()>${ms}/1000+1e-9) updateBall(Math.min(1/120,arrivalSeconds()-${ms}/1000)); playSwing()
          for(let i=0;i<1.2*${fps};i++) stepGame(1/${fps})`)
        const label = fps + ' FPS, ' + ms + ' ms'
        assert.equal(run('!!impact'), hit, label)
        assert.equal(run('quality !== "MISS"'), hit, label)
        assert.equal(run('feedback.textContent'), run("timing+' | '+quality"), label)
        if (hit) assert.equal(run('attempts[0].minGap'), 0)
        if (ms === 1150) assert.equal(run('feedback.textContent'), 'TOO EARLY | MISS')
        const result = run('feedback.textContent')
        run('acceptSwing({swing_detected:false}); for(let i=0;i<20;i++) stepGame(.05)')
        assert.equal(run('feedback.textContent'), result)
        assert.equal(run('beginBowlerDelivery(); feedback.textContent'), '')
      }
    }
  })
})


// Exercise the same configuration bridge and animated release used by the browser.
function launchLine(run, options, mode='Quick') {
  const config=Season.config({...Season.base,...options,mode})
  run(`newMatch();configureBowling(${JSON.stringify(config)});startBowling()
    for(let i=0;i<300&&!ballMoving;i++)stepGame(1/120)`)
  assert.ok(run('ballMoving && bowlerReleased'))
  return run('({hand:deliveryStartPosition.clone(),bounce:prediction.bounce,arrival:prediction.arrival,state:{...incoming}})')
}

test('animated hand stays on each stump lane through bounce, wicket and scoring',async()=>{
  const run=await loadedGame()
  for(const [line,x] of [['STUMPS',0],['LEG_STUMP',-.25],['OFF',.25],['STUMPS',0]]){
    const {hand,bounce,arrival,state}=launchLine(run,{line})
    assert.ok(run('deliveryStartPosition.distanceTo(rightBowlerArm.hand.getWorldPosition(new THREE.Vector3()))<1e-9'))
    assert.ok(run('pitchAxis.z<0 && Math.abs(pitchAxis.x)<1e-10'))
    assert.ok(state.vz<0 && Math.abs(state.vx)<1e-10)
    for(const p of [hand,bounce,arrival])assert.ok(Math.abs(p.x-x)<1e-9)
    assert.ok(Math.abs(bounce.z+4.9)<1e-8)
    run('for(let i=0;i<420&&!deliveryCompleted;i++)stepGame(1/120)')
    assert.ok(run('outcome.wicket && totalWickets===1 && totalRuns===0 && totalBalls===1'))
    assert.ok(Math.abs(run('ball.position.x')-x)<1e-9)
  }
})

test('batting view projects the calibrated hand, bounce and blade down one screen lane',async()=>{
  const run=await loadedGame()
  run(`show=Object.assign(Object.create(Matchday.prototype),{
    cameras:new Cameras(camera),config:{camera:'BATTING'},menu:{},playButton:{},
    fx:{clear(){}},stop(){},event(){},finish(){}
  })`)
  for(const line of ['BATTING','STUMPS','BATTING']){
    const {hand,bounce,arrival}=launchLine(run,{line})
    const cam=run('camera.updateMatrixWorld(true);camera')
    const xs=[hand,bounce,{...arrival,z:Bowl.physics.contactZ}].map(
      p=>new THREE.Vector3(p.x,p.y,p.z).project(cam).x)
    assert.ok(Math.max(...xs.map(Math.abs))<.001,JSON.stringify(xs))
    assert.ok(Math.abs(arrival.x-Bowl.lines[line])<1e-8)
  }
})

test('all mode openers use identical release and flight regardless of camera, teams and difficulty',async()=>{
  const run=await loadedGame()
  const first=launchLine(run,{line:'BATTING'})
  for(const mode of ['Quick','Practice','Career','Tournament']){
    for(const difficulty of Season.choices.difficulty){
      run('camera.position.set(19,23,28);camera.lookAt(0,2,-4)')
      const next=launchLine(run,{a:'NZ',b:'WI',difficulty,line:'BATTING'},mode)
      assert.ok(next.hand.distanceTo(first.hand)<1e-9)
      assert.deepEqual(next.arrival,first.arrival)
      assert.deepEqual(next.bounce,first.bounce)
    }
  }
})

test('all speed and length combinations preserve launch pace and configured bounce plane',async()=>{
  const run=await loadedGame()
  for(const [speed,pace] of Object.entries(Bowl.physics.speed)){
    for(const [length,profile] of Object.entries(Bowl.lengths)){
      const {hand,bounce,arrival}=launchLine(run,{line:'STUMPS',speed,length})
      const initial=Bowl.release(hand,{speed,length,line:'STUMPS'})
      assert.equal(initial.vz,-pace)
      assert.equal(initial.gravity,profile.gravity)
      if(profile.ahead)assert.ok(Math.abs(bounce.z-Bowl.physics.contactZ-profile.ahead)<1e-7)
      else assert.equal(arrival.bounced,false)
    }
  }
})

test('run-up alignment preserves swing, post-bounce turn, offsets and wide lines',async()=>{
  const run=await loadedGame()
  for(const [type,sign] of [['IN',-1],['OUT',1],['OFF_SPIN',-1],['LEG_SPIN',1]]){
    const {state}=launchLine(run,{line:'STUMPS',type})
    const before=state.vx/state.vz
    if(type.endsWith('SPIN')){
      assert.equal(state.ax,0)
      while(!state.firstBounce&&state.time<4)Bowl.advance(state,1/120)
      assert.ok((before-state.vx/state.vz)*sign>0)
    }else assert.ok(state.ax*sign>0)
  }
  for(const line of ['OUTSIDE_OFF','OUTSIDE_LEG']){
    const {arrival}=launchLine(run,{line})
    assert.ok(Math.abs(arrival.x-Bowl.lines[line])<1e-6)
  }
  run("newMatch();selectedLine='BATTING';nextBowling.offset=.04;nextBowling.type='STRAIGHT';startBowling();while(!ballMoving)stepGame(1/120)")
  assert.ok(Math.abs(run('prediction.arrival.x')-.04)<1e-7)
})


test('later difficulty deliveries preserve preset movement without carrying a stump lane forward',async()=>{
  const run=await loadedGame()
  const battingX=launchLine(run,{line:'BATTING'}).hand.x
  for(const difficulty of Season.choices.difficulty){
    launchLine(run,{line:'STUMPS',difficulty})
    run('completeDelivery(0);beginBowlerDelivery();for(let i=0;i<300&&!ballMoving;i++)stepGame(1/120)')
    const preset=difficulty==='EASY'?{...Bowl.defaults,line:'STUMPS'}:
      difficulty==='NORMAL'?Bowl.preset('MEDIUM',2):Bowl.preset('HARD',2)
    if(difficulty==='EXPERT')Object.assign(preset,{speed:'FAST',strength:1})
    const hand=run('deliveryStartPosition')
    assert.ok(Math.abs(hand.x-(difficulty==='EASY'?0:battingX))<1e-8)
    const predicted=Bowl.predict(Bowl.release(hand,preset))
    assert.deepEqual(run('prediction.arrival'),predicted.arrival)
    assert.deepEqual(run('prediction.bounce'),predicted.bounce)
  }
})

test('stock delivery stays inside the strip and meets the bat on the wicket centreline',async()=>{
  const run=await loadedGame()
  const {hand,bounce,arrival}=launchLine(run,{line:'BATTING'})
  const centre=run('pitch.position.x')
  const halfWidth=run('pitch.geometry.parameters.width/2')
  for(const x of [run('stumps[1].position.x'),run('BATTER_POSITION_X'),
    run('boundaryLine.position.x'),arrival.x]) assert.ok(Math.abs(x-centre)<1e-8)
  for(const p of [hand,bounce,arrival])
    assert.ok(Math.abs(p.x-centre)+Bowl.physics.radius<halfWidth)
  assert.ok(Math.abs(bounce.x-centre)<Bowl.physics.radius)
})
