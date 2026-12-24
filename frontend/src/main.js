
import './style.css'
import { mount } from './arena.js'
import {Live} from './live.js'
import {Replica} from './connection.js'
let replica,netRig
import {FieldView} from './field-view.js'
let remote=null,live=null,fieldView=null,classicField=null,shell=null
import * as Shot from './shot.js'
import * as Bowl from './physics.js'
import * as Motion from './animation.js'
import * as Venue from './venue.js'
import { Matchday } from './presentation.js'
import { ASSET_MANIFEST } from './asset-manifest.js'
import { AssetManager } from './asset-manager.js'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// ========================================
// SCENE SETUP
// ========================================

const app = document.querySelector('#app')
const loading = document.createElement('div')
loading.className = 'load-status'
loading.textContent = 'SIXARO  /  Preparing ground'
const strokes = new Motion.StrokeBook()
let selectedStroke = null
let loadMs = 0
const visualWarnings = new Set()
let show = null
let arena = null
function optional(label, work) {
  try { return work() } catch(error) {
    if (!visualWarnings.has(label)) console.warn(label,error)
    visualWarnings.add(label)
  }
}
const scene = new THREE.Scene()

scene.background = new THREE.Color(0x87ceeb)
scene.fog = new THREE.Fog(0x87ceeb, 80, 220)

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  500
)

camera.position.set(0, 9, 17)
camera.lookAt(0, 2, -6)
const battingViewZ = camera.position.z

const renderer = new THREE.WebGLRenderer({
  antialias: true
})

renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap

app.innerHTML = ''
app.appendChild(renderer.domElement)
app.appendChild(loading)

// ========================================
// LIGHTING
// ========================================

scene.add(
  new THREE.HemisphereLight(0xffffff, 0x557755, 2)
)

const sunlight = new THREE.DirectionalLight(0xffffff, 3)

sunlight.position.set(-20, 30, 15)
sunlight.castShadow = true

scene.add(sunlight)

// ========================================
// GROUND
// ========================================

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({
    color: 0x287a32
  })
)

ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true

scene.add(ground)

// ========================================
// PITCH
// ========================================

const pitch = new THREE.Mesh(
  new THREE.BoxGeometry(4, 0.08, 25),
  new THREE.MeshStandardMaterial({
    color: 0xc9a879
  })
)

pitch.position.set(0, 0.05, -5)
scene.add(pitch)

function addLine(x1, x2, z) {
  const line = new THREE.Mesh(
    new THREE.BoxGeometry(x2 - x1, 0.02, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0xffffff
    })
  )

  line.position.set((x1 + x2) / 2, 0.12, z)

  scene.add(line)
}

addLine(-2, 2, 5)
addLine(-2, 2, -15)

// ========================================
// STUMPS
// ========================================

const stumps = []

for (let i = -1; i <= 1; i++) {
  const stump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 1.1, 12),
    new THREE.MeshStandardMaterial({
      color: 0xf5e6c8
    })
  )

  stump.position.set(i * 0.25, 0.65, -16)

  stumps.push(stump)
  scene.add(stump)
}

// ========================================
// STADIUM
// ========================================

const stadium = new THREE.Mesh(
  new THREE.CylinderGeometry(55, 55, 12, 64, 1, true),
  new THREE.MeshStandardMaterial({
    color: 0x555b68,
    side: THREE.DoubleSide
  })
)

stadium.position.y = 6
scene.add(stadium)

// ========================================
// MATCH SETTINGS
// ========================================

const MAX_OVERS = 5
const MAX_WICKETS = 10
const RESULT_DISPLAY_SECONDS = 3

let totalRuns = 0
let totalWickets = 0
let totalBalls = 0

let matchOver = false
let deliveryCompleted = false
let lastResult = 'WAITING'

function getOvers() {
  return `${Math.floor(totalBalls / 6)}.${totalBalls % 6}`
}

// ========================================
// SCOREBOARD
// ========================================

const scoreboard = document.createElement('div')
scoreboard.className = 'match-score'

Object.assign(scoreboard.style, {
  position: 'absolute',
  top: '20px',
  right: '20px',
  padding: '16px 24px',
  background: 'rgba(0,0,0,0.88)',
  color: 'white',
  fontFamily: 'Arial',
  borderRadius: '10px',
  zIndex: '20',
  minWidth: '220px',
  textAlign: 'center'
})

scoreboard.innerHTML = `
  <div style="font-size:13px;color:#f5c542;font-weight:bold;letter-spacing:2px">
    SIXARO MATCH
  </div>

  <div style="font-size:34px;font-weight:bold;margin:8px 0">
    <span id="scoreRuns">0</span>/<span id="scoreWickets">0</span>
  </div>

  <div style="font-size:17px">
    OVERS: <span id="scoreOvers">0.0</span> / ${MAX_OVERS}
  </div>

  <div id="scoreMessage"
    style="margin-top:10px;color:#66ff99;font-weight:bold">
    WAITING
  </div>
`

app.appendChild(scoreboard)

const scoreRuns = scoreboard.querySelector('#scoreRuns')
const scoreWickets = scoreboard.querySelector('#scoreWickets')
const scoreOvers = scoreboard.querySelector('#scoreOvers')
const scoreMessage = scoreboard.querySelector('#scoreMessage')
const recent = document.createElement('div')
recent.className='recent'
scoreboard.appendChild(recent)
const recentBalls=[]

function updateScoreboard() {
  optional('Stadium board',()=>arena?.score(totalRuns,totalWickets,getOvers(),lastResult))
  scoreRuns.textContent = totalRuns
  scoreWickets.textContent = totalWickets
  scoreOvers.textContent = getOvers()
  recent.textContent=recentBalls.length ? recentBalls.join('   ') : '–   –   –   –   –   –'

  scoreMessage.textContent = matchOver
    ? 'MATCH COMPLETED'
    : lastResult
}

// ========================================
// RESULT POPUP
// ========================================

const scorePopup = document.createElement('div')

Object.assign(scorePopup.style, {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  color: '#ffffff',
  fontFamily: 'Arial, sans-serif',
  fontSize: 'clamp(38px, 7vw, 76px)',
  fontWeight: '900',
  textAlign: 'center',
  textShadow: '0 4px 12px rgba(0,0,0,0.8)',
  zIndex: '30',
  pointerEvents: 'none',
  opacity: '0',
  whiteSpace: 'nowrap'
})

app.appendChild(scorePopup)

let popupAnimation = null

function showScorePopup(title, subtitle = '') {
  if (popupAnimation) popupAnimation.cancel()

  scorePopup.innerHTML = `
    <div>${title}</div>
    <div style="font-size:24px;margin-top:8px">
      ${subtitle}
    </div>
  `

  scorePopup.style.color =
    title.includes('SIX') ? '#ffe45e' :
    title.includes('FOUR') ? '#63ff9b' :
    title.includes('WICKET') ? '#ff5555' :
    '#ffffff'

  popupAnimation = scorePopup.animate(
    [
      {
        opacity: 0,
        transform: 'translate(-50%, -20%) scale(0.55)'
      },
      {
        opacity: 1,
        transform: 'translate(-50%, -50%) scale(1.15)',
        offset: 0.18
      },
      {
        opacity: 1,
        transform: 'translate(-50%, -90%) scale(1)',
        offset: 0.55
      },
      {
        opacity: 0,
        transform: 'translate(-50%, -140%) scale(0.9)'
      }
    ],
    {
      duration: 2200,
      easing: 'ease-out',
      fill: 'forwards'
    }
  )
}

function hideScorePopup() {
  if (popupAnimation) popupAnimation.cancel()

  popupAnimation = null
  scorePopup.style.opacity = '0'
}

// ========================================
// BALL
// ========================================

const ball = new THREE.Mesh(
  new THREE.SphereGeometry(Bowl.physics.radius, 24, 24),
  new THREE.MeshStandardMaterial({
    color: 0xb51f24,
    roughness: 0.55
  })
)

const BALL_X = Bowl.lines.BATTING
const BALL_START_Z = 8
const BALL_END_Z = -16
let incoming = null
let prediction = null
let delivery = { ...Bowl.defaults }
let outcome = null
let consecutiveExtras = 0
const nextBowling = { ...Bowl.defaults }
let difficulty = 'EASY'
let modeConfig=null, resultTimer=0
function configureBowling(config) {
  modeConfig = config
  difficulty = config.difficulty === 'NORMAL' ? 'MEDIUM' : config.difficulty
  selectedLine = config.line
  const {type, length, speed, line} = config
  Object.assign(nextBowling, Bowl.defaults, {type, length, speed, line})
}

function queuedDelivery() {
  if(modeConfig&&difficulty==='EXPERT'&&deliveryId>0&&consecutiveExtras<2)return {...Bowl.preset('HARD',deliveryId+1),speed:'FAST',strength:1}
  if(modeConfig&&deliveryId===0)return {...nextBowling,line:selectedLine}
  if (consecutiveExtras >= 2) return { ...Bowl.defaults }
  if (difficulty==='MEDIUM' || difficulty==='HARD')
    return Bowl.preset(difficulty,deliveryId+1)
  return { ...nextBowling, line:selectedLine }
}

ball.position.set(BALL_X, 1, BALL_START_Z)
ball.castShadow = true
ball.add(new THREE.Mesh(
  new THREE.TorusGeometry(Bowl.physics.radius, .008, 5, 32),
  new THREE.MeshBasicMaterial({color:0xffdfb8})
))

scene.add(ball)

let bowlingActive = false
let ballMoving = false

let ballCooldown = 0
let ballWasHit = false

// ========================================
// SHOT PHYSICS
// ========================================

const rope = Shot.settings.boundary
const boundaryLine = new THREE.Mesh(
  new THREE.RingGeometry(rope.radius - .07, rope.radius + .07, 192),
  new THREE.MeshBasicMaterial({ color: 0xffedbd, side: THREE.DoubleSide })
)
boundaryLine.rotation.x = -Math.PI / 2
boundaryLine.position.set(rope.x, .025, rope.z)
scene.add(boundaryLine)

let flightTime = 0
let flight = null
let shotResult = null
let capturedInput = null
let shotDirection = 'STRAIGHT'
let capturedSwingDirection = 'STRAIGHT'

function normalizeDirection(direction) {
  const value = String(direction || '').toUpperCase()

  if (value.includes('LEFT')) return 'LEFT'
  if (value.includes('RIGHT')) return 'RIGHT'

  return 'STRAIGHT'
}

function startBallFlight() {
  flightTime = 0
  shotDirection = normalizeDirection(capturedSwingDirection)
  const input = capturedInput ?? Shot.capture('MANUAL', null, {})
  const power = Shot.power(input, timing, quality, impact?.clipTime)
  const launch = Shot.launch(shotDirection, power.finalPower, Shot.settings, impact)
  flight = Shot.trajectory(ball.position.clone(), launch)
  live?.hit(flight)
  shotResult = { ...power, ...launch, maxDistance: 0, firstGround: null,
    crossed: false, result: null, runs: null }
  updatePowerHUD()
}

const returnPoint=new THREE.Vector3(0,0,6.55)
const outgoing = {}
function updateShotFlight(delta) {
  if (!flight || deliveryCompleted) return
  flightTime = Math.min(flight.duration, flightTime + delta)
  const p = flight.sample(flightTime,outgoing)
  if (debugEnabled) shotPath.add(p)
  previousBallPosition.copy(ball.position)
  if(!live||live.pos.state==="FREE")ball.position.set(p.x, p.y, p.z)
  if ((!live||live.pos.state==="FREE") && impact && Bowl.stumpTime(previousBallPosition,ball.position,stumps) <= 1) {
    completeDelivery(0,true)
    return
  }
  ball.rotation.x += delta * 8
  ball.rotation.z += delta * p.spin
  shotResult.maxDistance = Math.max(shotResult.maxDistance, p.distance)
  if (!shotResult.firstGround && flight.firstGround && flightTime >= flight.firstGround.time) {
    shotResult.firstGround = flight.firstGround
    optional('Outfield sound',()=>show?.event('turf',deliveryId))
  }
  if(live){
    live.bowler=bowler.position
    if(bowlerState==='IDLE')bowler.position.lerp(returnPoint,Math.min(1,delta*4))
    const arrival=incoming?.arrival??prediction?.arrival
    const end=live.step(delta,ball.position,flight,flightTime,arrival&&!arrival.bounced&&arrival.y>Bowl.physics.waist)
    if(live.message==='Dropped catch')show?.event('drop',deliveryId)
    if(live.message==='Direct hit')show?.event('direct',deliveryId)
    if(end?.kind==='Caught')show?.event('catch',deliveryId)
    if(end?.kind==='Run out')show?.event('runout',deliveryId)
    if(end)completeDelivery(end.runs,!!end.kind)
    return
  }
  if (flightTime >= flight.duration) {
    shotResult.crossed = flight.crossed
    completeDelivery(flight.runs, false)
  }
}

// ========================================
// STATUS PANEL
// ========================================

const status = document.createElement('div')
status.className = 'match-status'

Object.assign(status.style, {
  position: 'absolute',
  top: '20px',
  left: '20px',
  padding: '12px 18px',
  background: 'rgba(0,0,0,0.85)',
  color: 'white',
  fontFamily: 'Arial',
  fontSize: '15px',
  lineHeight: '1.7',
  zIndex: '10',
  borderRadius: '8px',
  minWidth: '230px'
})

status.innerHTML = `
  <div id="modelStatus">BATTER: LOADING...</div>
  <div id="batStatus">BAT: WAITING...</div>
  <div id="connectionStatus">WEBCAM: CONNECTING...</div>
  <div id="penStatus">PEN: NOT DETECTED</div>
  <div id="speedStatus">SPEED: 0 px/s</div>
  <div id="directionStatus">PEN DIRECTION: STRAIGHT</div>
  <div id="swingDirectionStatus">SWING: STRAIGHT</div>
  <div id="ballStatus">BALL: STOPPED</div>
  <div id="shotStatus">SHOT: WAITING</div>
  <div id="bowlerStatus">BOWLER: READY</div>
`

app.appendChild(status)

const modelStatus = status.querySelector('#modelStatus')
const batStatus = status.querySelector('#batStatus')
const connectionStatus = status.querySelector('#connectionStatus')
const penStatus = status.querySelector('#penStatus')
const speedStatus = status.querySelector('#speedStatus')
const directionStatus = status.querySelector('#directionStatus')
const swingDirectionStatus = status.querySelector('#swingDirectionStatus')
const ballStatus = status.querySelector('#ballStatus')
const shotStatus = status.querySelector('#shotStatus')
const bowlerStatus = status.querySelector('#bowlerStatus')

// ========================================
// 3D BOWLER MODEL
// ========================================

const bowler = new THREE.Group()

bowler.name = 'SIXARO_3D_BOWLER'

scene.add(bowler)

const bowlerMaterials = {
  skin: new THREE.MeshStandardMaterial({
    color: 0xb87953,
    roughness: 0.8
  }),

  shirt: new THREE.MeshStandardMaterial({
    color: 0x1769aa,
    roughness: 0.75
  }),

  shirtDetail: new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.7
  }),

  trousers: new THREE.MeshStandardMaterial({
    color: 0xeeeeea,
    roughness: 0.85
  }),

  shoes: new THREE.MeshStandardMaterial({
    color: 0x222222,
    roughness: 0.8
  }),

  hair: new THREE.MeshStandardMaterial({
    color: 0x211b18,
    roughness: 0.9
  }),

  eyes: new THREE.MeshStandardMaterial({
    color: 0x171717
  })
}

function createBowlerMesh(
  geometry,
  material,
  parent,
  position,
  name = ''
) {
  const mesh = new THREE.Mesh(geometry, material)

  mesh.position.copy(position)
  mesh.name = name
  mesh.castShadow = true
  mesh.receiveShadow = true

  parent.add(mesh)

  return mesh
}

function createBowlerLimb(
  length,
  radius,
  material,
  parent,
  name
) {
  const pivot = new THREE.Group()

  pivot.name = name
  parent.add(pivot)

  const limb = createBowlerMesh(
    new THREE.CylinderGeometry(
      radius * 0.82,
      radius,
      length,
      12
    ),
    material,
    pivot,
    new THREE.Vector3(0, -length / 2, 0),
    `${name}_mesh`
  )

  const joint = createBowlerMesh(
    new THREE.SphereGeometry(radius * 1.04, 12, 12),
    material,
    pivot,
    new THREE.Vector3(0, -length, 0),
    `${name}_joint`
  )

  return {
    pivot,
    limb,
    joint,
    length
  }
}

function createBowlerLeg(parent, side) {
  const hip = new THREE.Group()

  hip.position.set(side * 0.19, 0.98, 0)
  parent.add(hip)

  const upper = createBowlerLimb(
    0.48,
    0.14,
    bowlerMaterials.trousers,
    hip,
    `Bowler_${side}_upper_leg`
  )

  const knee = new THREE.Group()

  knee.position.y = -0.48
  hip.add(knee)

  const lower = createBowlerLimb(
    0.43,
    0.105,
    bowlerMaterials.trousers,
    knee,
    `Bowler_${side}_lower_leg`
  )

  const foot = createBowlerMesh(
    new THREE.BoxGeometry(0.22, 0.13, 0.38),
    bowlerMaterials.shoes,
    knee,
    new THREE.Vector3(0, -0.43, -0.12),
    `Bowler_${side}_shoe`
  )

  return {
    hip,
    knee,
    upper,
    lower,
    foot
  }
}

function createBowlerArm(parent, side) {
  const shoulder = new THREE.Group()

  shoulder.position.set(side * 0.43, 1.55, 0)
  parent.add(shoulder)

  const upper = createBowlerLimb(
    0.43,
    0.105,
    bowlerMaterials.shirt,
    shoulder,
    `Bowler_${side}_upper_arm`
  )

  const elbow = new THREE.Group()

  elbow.position.y = -0.43
  shoulder.add(elbow)

  const lower = createBowlerLimb(
    0.38,
    0.085,
    bowlerMaterials.skin,
    elbow,
    `Bowler_${side}_forearm`
  )

  const hand = createBowlerMesh(
    new THREE.SphereGeometry(0.105, 12, 12),
    bowlerMaterials.skin,
    elbow,
    new THREE.Vector3(0, -0.42, 0),
    `Bowler_${side}_hand`
  )

  return {
    shoulder,
    elbow,
    upper,
    lower,
    hand
  }
}

// ========================================
// BOWLER BODY
// ========================================

const bowlerBody = new THREE.Group()

bowler.add(bowlerBody)

createBowlerMesh(
  new THREE.CylinderGeometry(0.31, 0.39, 0.85, 18),
  bowlerMaterials.shirt,
  bowlerBody,
  new THREE.Vector3(0, 1.34, 0),
  'Bowler_Torso'
)

createBowlerMesh(
  new THREE.BoxGeometry(0.12, 0.12, 0.025),
  bowlerMaterials.shirtDetail,
  bowlerBody,
  new THREE.Vector3(0, 1.48, -0.31),
  'Bowler_Shirt_Logo'
)

createBowlerMesh(
  new THREE.CylinderGeometry(0.11, 0.12, 0.19, 12),
  bowlerMaterials.skin,
  bowlerBody,
  new THREE.Vector3(0, 1.84, 0),
  'Bowler_Neck'
)

// ========================================
// BOWLER HEAD
// ========================================

const bowlerHead = new THREE.Group()

bowlerHead.position.set(0, 2.08, -0.015)

bowlerBody.add(bowlerHead)

createBowlerMesh(
  new THREE.SphereGeometry(0.235, 20, 20),
  bowlerMaterials.skin,
  bowlerHead,
  new THREE.Vector3(0, 0, 0),
  'Bowler_Head'
)

createBowlerMesh(
  new THREE.SphereGeometry(
    0.238,
    20,
    14,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.48
  ),
  bowlerMaterials.hair,
  bowlerHead,
  new THREE.Vector3(0, 0.055, 0.015),
  'Bowler_Hair'
)

for (const side of [-1, 1]) {
  createBowlerMesh(
    new THREE.SphereGeometry(0.055, 10, 10),
    bowlerMaterials.skin,
    bowlerHead,
    new THREE.Vector3(side * 0.225, -0.01, 0),
    'Bowler_Ear'
  )
}

for (const side of [-1, 1]) {
  createBowlerMesh(
    new THREE.SphereGeometry(0.022, 8, 8),
    bowlerMaterials.eyes,
    bowlerHead,
    new THREE.Vector3(side * 0.075, 0.025, -0.214),
    'Bowler_Eye'
  )
}

// ========================================
// BOWLER ARMS AND LEGS
// ========================================

const leftBowlerLeg = createBowlerLeg(bowlerBody, -1)
const rightBowlerLeg = createBowlerLeg(bowlerBody, 1)

const leftBowlerArm = createBowlerArm(bowlerBody, -1)
const rightBowlerArm = createBowlerArm(bowlerBody, 1)

createBowlerMesh(
  new THREE.CylinderGeometry(0.33, 0.34, 0.18, 16),
  bowlerMaterials.trousers,
  bowlerBody,
  new THREE.Vector3(0, 0.91, 0),
  'Bowler_Waist'
)

// ========================================
// UPDATED BOWLER POSITION
// ========================================

bowler.position.set(BALL_X, 0, 12)
bowler.rotation.y = 0
bowler.scale.setScalar(1)

// ========================================
// BOWLER ANIMATION SETTINGS
// ========================================

const BOWLER_RUNUP_DURATION = 1.15
const BOWLER_DELIVERY_DURATION = 0.72
const BOWLER_FOLLOW_DURATION = 0.95

let bowlerState = 'IDLE'
let bowlerTimer = 0
let bowlerReleased = false

const bowlerStartPosition =
  new THREE.Vector3(BALL_X, 0, 12)

const bowlerReleasePosition =
  new THREE.Vector3(BALL_X, 0, 8.5)

const bowlerFollowPosition =
  new THREE.Vector3(BALL_X, 0, 7.9)

const deliveryStartPosition = new THREE.Vector3()

const lerp = THREE.MathUtils.lerp

function smoothStep(t) {
  return t * t * (3 - 2 * t)
}

// ========================================
// RESET BOWLER POSE
// ========================================

function resetBowlerPose() {
  bowler.position.copy(bowlerStartPosition)

  bowlerBody.rotation.set(0, 0, 0)

  leftBowlerLeg.hip.rotation.set(0, 0, 0)
  leftBowlerLeg.knee.rotation.set(0, 0, 0)

  rightBowlerLeg.hip.rotation.set(0, 0, 0)
  rightBowlerLeg.knee.rotation.set(0, 0, 0)

  leftBowlerArm.shoulder.rotation.set(0, 0, 0)
  leftBowlerArm.elbow.rotation.set(0, 0, 0)

  rightBowlerArm.shoulder.rotation.set(0, 0, 0)
  rightBowlerArm.elbow.rotation.set(0, 0, 0)

  bowlerHead.rotation.set(0, 0, 0)
}

// ========================================
// BEGIN BOWLING DELIVERY
// ========================================

const releasePhase = 0.55
const handSample = new THREE.Vector3()
// The middle wicket and pitch centre define the longitudinal direction.
// This field runs along -Z. Stump lanes are parallel to the centreline.
const pitchAxis = stumps[1].position.clone().sub(pitch.position).setY(0).normalize()
const releaseLanes = {
  STUMPS: stumps[1].position.x,
  OFF: stumps[2].position.x,
  LEG_STUMP: stumps[0].position.x
}
let releaseX

function poseDelivery(t) {
  const eased = smoothStep(t)

  const armRotation = t < releasePhase
    ? lerp(
        0,
        -Math.PI,
        smoothStep(t / releasePhase)
      )
    : lerp(
        -Math.PI,
        -Math.PI * 2 + 0.65,
        smoothStep((t - releasePhase) / 0.45)
      )

  rightBowlerArm.shoulder.rotation.x =
    armRotation

  rightBowlerArm.shoulder.rotation.z =
    Math.sin(t * Math.PI) * 0.16

  rightBowlerArm.elbow.rotation.x =
    -0.15 * Math.sin(t * Math.PI)

  leftBowlerArm.shoulder.rotation.x =
    Math.sin(t * Math.PI) * 1.4

  leftBowlerArm.elbow.rotation.x =
    -0.6 * Math.sin(t * Math.PI)

  bowlerBody.rotation.x =
    lerp(0, 0.28, eased)

  bowlerBody.rotation.y =
    Math.sin(t * Math.PI) * 0.30

  leftBowlerLeg.hip.rotation.x =
    Math.sin(t * Math.PI) * 0.65

  leftBowlerLeg.knee.rotation.x =
    -Math.sin(t * Math.PI) * 0.3

  rightBowlerLeg.hip.rotation.x =
    -Math.sin(t * Math.PI) * 0.65

  rightBowlerLeg.knee.rotation.x =
    -Math.sin(t * Math.PI) * 0.8

  bowler.position.y =
    Math.sin(t * Math.PI) * 0.12
}

// Translate the rig for stump targets. Keep the measured hand-to-blade
// approach for BATTING and the deliberate angles of the practice lines.
function alignRunUp() {
  const lane = releaseLanes[delivery.line]
  bowlerStartPosition.x = BALL_X
  resetBowlerPose()
  bowler.position.copy(bowlerReleasePosition)
  bowler.position.x = BALL_X
  poseDelivery(releasePhase)
  rightBowlerArm.hand.getWorldPosition(handSample)
  releaseX = lane == null ? null :
    lane + (handSample.z - stumps[1].position.z) * pitchAxis.x / pitchAxis.z
  const rootX = releaseX == null ? BALL_X : BALL_X + releaseX - handSample.x
  bowlerStartPosition.x = bowlerReleasePosition.x = bowlerFollowPosition.x = rootX
  resetBowlerPose()
}

function beginBowlerDelivery() {
  if (matchOver || !bowlingActive) return

  resetBall()
  delivery = (live?.bowling||live?.m.c.duel) ? live.selected : queuedDelivery()
  deliveryId++
  alignRunUp()
  // Extrapolate the nominal line back to the batting camera. Never include
  // swing, spin or intentional offsets in the framing calculation.
  const slope = delivery.line === 'BATTING'
    ? (handSample.x - BALL_X) / (handSample.z - batting.contactZ) : 0
  const viewX = releaseX ?? (delivery.line === 'BATTING'
    ? BALL_X + slope * (battingViewZ - batting.contactZ) : pitch.position.x)
  optional('Presentation',()=>show?.begin(viewX, slope))
  attempts.length = 0
  activeAttempt = null
  copyStatus.textContent = ''
  copyFallback.style.display = 'none'
  deliveryLine = delivery.line
  refreshBowling()

  bowlerState = 'RUNUP'
  bowlerTimer = 0
  bowlerReleased = false

  bowlerStatus.textContent = 'BOWLER: RUN-UP'
  bowlerStatus.style.color = '#f5c542'

  ballStatus.textContent = 'BALL: WAITING FOR RELEASE'

}

// ========================================
// RELEASE BALL
// ========================================

function releaseBowlingBall() {
  if (bowlerReleased) return

  bowlerReleased = true
  ballMoving = true


  // The first tick crossing releasePhase can be fractionally later than
  // the sampled pose. Resolve that residual on the rig before reading XYZ.
  if (releaseX != null) {
    rightBowlerArm.hand.getWorldPosition(handSample)
    bowler.position.x += releaseX - handSample.x
    bowlerReleasePosition.x = bowlerFollowPosition.x = bowler.position.x
  }
  bowler.updateMatrixWorld(true)

  rightBowlerArm.hand.getWorldPosition(
    deliveryStartPosition
  )

  ball.position.copy(deliveryStartPosition)
  incoming = Bowl.release(deliveryStartPosition, delivery)
  prediction = Bowl.predict(incoming, debugEnabled ? predictedPath.add : null)
  live?.track(delivery,prediction.arrival)

  previousBallPositionValid = false

  ballStatus.textContent = 'BALL: RELEASED'
  bowlerStatus.textContent = 'BOWLER: FOLLOW-THROUGH'

}

// ========================================
// UPDATE BOWLER ANIMATION
// ========================================

function updateBowler(delta) {
  if (bowlerState === 'IDLE') return

  bowlerTimer += delta

  // ======================================
  // RUN-UP
  // ======================================

  if (bowlerState === 'RUNUP') {
    const t = THREE.MathUtils.clamp(
      bowlerTimer / BOWLER_RUNUP_DURATION,
      0,
      1
    )

    const eased = smoothStep(t)

    bowler.position.lerpVectors(
      bowlerStartPosition,
      bowlerReleasePosition,
      eased
    )

    const runCycle = t * Math.PI * 6
    const stride = Math.sin(runCycle)
    const envelope = Math.sin(t * Math.PI)

    bowler.position.y =
      Math.abs(Math.sin(runCycle)) * 0.10 * envelope

    leftBowlerLeg.hip.rotation.x =
      stride * 0.95 * envelope

    rightBowlerLeg.hip.rotation.x =
      -stride * 0.95 * envelope

    leftBowlerLeg.knee.rotation.x =
      -Math.max(0, -stride) * 1.1 * envelope

    rightBowlerLeg.knee.rotation.x =
      -Math.max(0, stride) * 1.1 * envelope

    leftBowlerArm.shoulder.rotation.x =
      -stride * 0.75 * envelope

    rightBowlerArm.shoulder.rotation.x =
      stride * 0.75 * envelope

    leftBowlerArm.elbow.rotation.x =
      -0.8 * envelope

    rightBowlerArm.elbow.rotation.x =
      -0.8 * envelope

    bowlerBody.rotation.x = 0.12 * envelope

    bowlerBody.rotation.y =
      Math.sin(runCycle) * 0.12 * envelope

    bowlerHead.rotation.x = -0.05 * envelope

    if (t >= 1) {
      bowlerState = 'DELIVERY'
      bowlerTimer = 0

      bowlerStatus.textContent =
        'BOWLER: DELIVERY ACTION'

    }

    return
  }

  // ======================================
  // OVERARM DELIVERY
  // ======================================

  if (bowlerState === 'DELIVERY') {
    const t = THREE.MathUtils.clamp(
      bowlerTimer / BOWLER_DELIVERY_DURATION,
      0,
      1
    )

    poseDelivery(t)

    if (t >= releasePhase && !bowlerReleased) {
      releaseBowlingBall()
    }

    if (t >= 1) {
      bowlerState = 'FOLLOW'
      bowlerTimer = 0
    }

    return
  }

  // ======================================
  // FOLLOW-THROUGH
  // ======================================

  if (bowlerState === 'FOLLOW') {
    const t = THREE.MathUtils.clamp(
      bowlerTimer / BOWLER_FOLLOW_DURATION,
      0,
      1
    )

    const eased = smoothStep(t)

    rightBowlerArm.shoulder.rotation.x =
      lerp(-Math.PI * 2 + 0.65, -Math.PI * 2, eased)

    rightBowlerArm.elbow.rotation.x =
      -Math.sin(t * Math.PI) * 0.4

    leftBowlerArm.shoulder.rotation.x =
      -Math.sin(t * Math.PI) * 0.35

    bowlerBody.rotation.x =
      lerp(0.28, 0, eased)

    bowlerBody.rotation.y = 0

    bowler.position.lerpVectors(
      bowlerReleasePosition,
      bowlerFollowPosition,
      eased
    )

    leftBowlerLeg.hip.rotation.x =
      Math.sin(t * Math.PI * 2) * 0.45

    rightBowlerLeg.hip.rotation.x =
      -Math.sin(t * Math.PI * 2) * 0.45

    leftBowlerLeg.knee.rotation.x =
      -Math.max(0, Math.sin(t * Math.PI * 2)) * 0.45

    rightBowlerLeg.knee.rotation.x =
      -Math.max(0, -Math.sin(t * Math.PI * 2)) * 0.45

    if (t >= 1) {
      bowlerState = 'IDLE'
      bowlerTimer = 0

      resetBowlerPose()

      bowler.position.copy(bowlerFollowPosition)

      bowlerStatus.textContent = 'BOWLER: READY'
      bowlerStatus.style.color = '#66ff99'

    }
  }
}

// ========================================
// BATTER VARIABLES
// ========================================

const loader = new GLTFLoader()
// Edge intermittently drops one of the four embedded 4K PNGs when
// ImageBitmapLoader decodes them together. Use the native image path here.
loader.register?.(parser => ({
  name: 'SixaroBatterTextures',
  beforeRoot() {
    parser.textureLoader = new THREE.TextureLoader(parser.options.manager)
  }
}))
const assetManager = new AssetManager({ gltfLoader: loader, manifest: ASSET_MANIFEST })

let batter = null
let mixer = null
let swingAction = null
let cricketBat = null
let handBone = null

let battingStancePose = []
let recoveryStartPose = []

let recoveryActive = false
let recoveryElapsed = 0

const RECOVERY_DURATION = 0.55
const SWING_FADE_DURATION = 0.12

let swingWindowActive = false
let debugEnabled = false

const clock = new THREE.Clock()

const handWorldPosition = new THREE.Vector3()
const handWorldQuaternion = new THREE.Quaternion()
const handWorldScale = new THREE.Vector3()

const BATTER_POSITION_X = BALL_X
const BATTER_POSITION_Z = -12

const BAT_HAND_POSITION_OFFSET =
  new THREE.Vector3(0, 0, 0)

const BAT_HAND_ROTATION_OFFSET =
  new THREE.Euler(0, 0, 0)

const batRotationOffsetQuaternion =
  new THREE.Quaternion().setFromEuler(
    BAT_HAND_ROTATION_OFFSET
  )

const batPositionOffset = new THREE.Vector3()

// ========================================
// POSE SYSTEM
// ========================================

function captureCurrentPose(root) {
  const pose = []

  root.traverse(object => {
    pose.push({
      object,
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
      scale: object.scale.clone()
    })
  })

  return pose
}

function captureBattingStance(root) {
  battingStancePose = captureCurrentPose(root)
}

function restoreBattingStance() {
  if (!battingStancePose.length || !batter) return

  for (const item of battingStancePose) {
    item.object.position.copy(item.position)
    item.object.quaternion.copy(item.quaternion)
    item.object.scale.copy(item.scale)
  }

  batter.updateMatrixWorld(true)
}

function cancelRecovery() {
  recoveryActive = false
  recoveryElapsed = 0
  recoveryStartPose = []
}

// ========================================
// BATTER RECOVERY
// ========================================

function onSwingFinished(event) {
  if (event.action !== swingAction) return
  if (!batter || !battingStancePose.length) return

  recoveryStartPose = captureCurrentPose(batter)

  recoveryElapsed = 0
  recoveryActive = true

}

function updateRecovery(delta) {
  if (!recoveryActive || !batter) return

  recoveryElapsed += delta

  const progress = THREE.MathUtils.clamp(
    recoveryElapsed / RECOVERY_DURATION,
    0,
    1
  )

  const smoothProgress = smoothStep(progress)

  for (let i = 0; i < battingStancePose.length; i++) {
    const start = recoveryStartPose[i]
    const target = battingStancePose[i]

    if (!start || !target) continue

    target.object.position.lerpVectors(
      start.position,
      target.position,
      smoothProgress
    )

    target.object.quaternion.slerpQuaternions(
      start.quaternion,
      target.quaternion,
      smoothProgress
    )

    target.object.scale.lerpVectors(
      start.scale,
      target.scale,
      smoothProgress
    )
  }

  batter.updateMatrixWorld(true)

  if (progress >= 1) {
    swingAction.stop()

    restoreBattingStance()
    cancelRecovery()

  }
}

// ========================================
// INITIALIZE BATTER ANIMATION
// ========================================

function initializeBattingStance(clip) {
  const action = mixer.clipAction(clip)

  action.reset()
  action.enabled = true
  action.setEffectiveWeight(1)
  action.setLoop(THREE.LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()

  action.time = 0
  mixer.update(0)

  captureBattingStance(batter)

  action.stop()
  mixer.update(0)

  restoreBattingStance()

  swingAction = action

  swingAction.reset()
  swingAction.enabled = true
  swingAction.clampWhenFinished = true

  mixer.addEventListener('finished', onSwingFinished)

}

// ========================================
// MATCH SCORING
// ========================================

function completeDelivery(runs = 0, wicket = false) {
  if (deliveryCompleted || matchOver) return

  deliveryCompleted = true
  outcome = Bowl.outcome(deliveryId,delivery,!!impact,runs,wicket,
    incoming?.arrival ?? prediction?.arrival, incoming?.creaseX, BATTER_POSITION_X)
  if(live?.finish){
    const {kind,slot,boundary}=live.finish
    Object.assign(outcome,{boundary,dismissal:kind,slot,battingRuns:runs,totalRuns:runs+outcome.extras,
      wicket:!!kind,result:kind||outcome.result||String(runs)})
  }
  consecutiveExtras = outcome.legal ? 0 : consecutiveExtras+1
  if (outcome.legal) totalBalls++
  if (outcome.wicket) totalWickets++
  totalRuns += outcome.totalRuns
  lastResult = outcome.result
  recentBalls.push(outcome.wicket?'W':outcome.wide?'Wd':outcome.noBall?'Nb+'+outcome.battingRuns:String(outcome.totalRuns))
  if(recentBalls.length>6)recentBalls.shift()
  refreshBowling()

  ballMoving = false
  ballWasHit = false

  if (shotResult) Object.assign(shotResult, { result: lastResult, runs:outcome.battingRuns })
  updatePowerHUD()
  ballCooldown = RESULT_DISPLAY_SECONDS
  swingWindowActive = false

  showScorePopup(
    lastResult,
    `${totalRuns}/${totalWickets} | ${getOvers()} OVERS`
  )

  if(live){
    live.message=(live.message.includes('Direct')?'Direct hit · ':'')+lastResult+(outcome.legal&&totalBalls%6===0?' · End of over':'')
    if(!outcome.totalRuns&&!outcome.wicket)show?.event('dot',deliveryId)
    if(outcome.legal&&totalBalls%6===0)show?.event('over',deliveryId)
  }
  const ended=shell?.ball(outcome,{timing,quality,direction:shotDirection,power:shotResult?.finalPower??0,speed:capturedInput?.capturedSpeed??0})
  if (shell?ended:totalBalls>=MAX_OVERS*6||totalWickets>=MAX_WICKETS) {
    resultTimer=3
    matchOver = true
    bowlingActive = false
    ballMoving = false
    swingWindowActive = false
    bowlerState = 'IDLE'

    bowlingButton.textContent = 'MATCH COMPLETED'
  }

  updateScoreboard()
  optional('Celebration',()=>show?.finish(outcome,matchOver))
}

// ========================================
// RESET PHYSICS
// ========================================

function resetPhysics() {
  for (const path of paths) path.reset()
  outcome = null
  incoming = prediction = null
  flightTime = 0
  flight = null
  capturedInput = null
  shotResult = null
  updatePowerHUD()
  shotDirection = 'STRAIGHT'
}

// ========================================
// RESET BALL
// ========================================

function resetBall() {
  if (matchOver) return

  cueBaseline = null
  ballMoving = false
  ballWasHit = false

  deliveryCompleted = false
  attempted = false
  impact = null
  resetPractice()
  timing = quality = 'MISS'
  feedback.textContent = ''
  previousBallPositionValid = false

  swingWindowActive = false

  resetPhysics()

  capturedSwingDirection = 'STRAIGHT'

  ball.position.set(BALL_X, 1, BALL_START_Z)
  ball.rotation.set(0, 0, 0)

  shotStatus.textContent = 'SHOT: WAITING'
  shotStatus.style.color = '#ffffff'
}

// ========================================
// BOWLING CONTROLS
// ========================================

function startBowling() {
  if (matchOver || bowlingButton.disabled) return

  bowlingActive = true
  ballCooldown = 0

  hideScorePopup()
  if(!live||live.prepare())beginBowlerDelivery()

  bowlingButton.textContent = 'STOP BOWLING'
}

function stopBowling() {
  optional('Presentation',()=>show?.stop())
  finishAttempt('STOPPED')
  bowlingActive = false
  deliveryCompleted = false
  resetPractice()
  feedback.textContent = ''
  timing = quality = 'MISS'
  attempted = false
  impact = null
  ballMoving = false
  ballWasHit = false
  swingWindowActive = false
  ballCooldown = 0

  bowlerState = 'IDLE'
  bowlerTimer = 0
  bowlerReleased = false

  resetBowlerPose()

  previousBallPositionValid = false

  resetPhysics()

  ball.position.set(BALL_X, 1, BALL_START_Z)

  hideScorePopup()

  bowlingButton.textContent = 'START BOWLING'
  refreshBowling()
  ballStatus.textContent = 'BALL: STOPPED'
  bowlerStatus.textContent = 'BOWLER: READY'
  shotStatus.textContent = 'SHOT: WAITING'
}

// ========================================
// COLLISION MEMORY
// ========================================

const previousBallPosition = new THREE.Vector3()

let previousBallPositionValid = false

// ========================================
// BAT COLLISION
// ========================================

const BALL_COLLISION_RADIUS = ball.geometry.parameters.radius
// Clip seconds. The real blade crosses the stock line twice during the drive.
const batting = {
  open: 0.99, center: 1.04, close: 1.23, contactZ: Bowl.physics.contactZ,
  approachRate: 2, tolerance: 0, step: 0.035,
  perfect: 0.025, marginal: 0.09, staleMs: 300
}
const lines = Bowl.lines
let selectedLine = 'BATTING'
let deliveryLine = selectedLine
let timing = 'MISS'
let quality = 'MISS'
let impact = null
let attempted = false
let previousClip = 0
const feedback = document.createElement('div')
Object.assign(feedback.style, {color:'#ffe45e', fontWeight:'bold'})
status.appendChild(feedback)
const powerLabel = document.createElement('div')
const powerTrack = document.createElement('div')
const powerBar = document.createElement('div')
const powerResult = document.createElement('div')
powerTrack.className = 'power-track'
powerTrack.appendChild(powerBar)
status.appendChild(powerLabel)
status.appendChild(powerTrack)
status.appendChild(powerResult)

function updatePowerHUD() {
  const value = shotResult?.finalPower ?? 0
  const percent = Math.round(value * 100)
  const category = percent <= 25 ? 'SOFT' : percent <= 50 ? 'CONTROLLED' :
    percent <= 75 ? 'STRONG' : 'POWERFUL'
  powerLabel.textContent = capturedInput ? 'Swing ' + Math.round(capturedInput.capturedSpeed) +
    ' px/s' + (shotResult ? ' · ' + percent + '% ' + category : '') : ''
  powerTrack.style.display = capturedInput ? 'block' : 'none'
  powerBar.style.transform = 'scaleX(' + value + ')'
  powerResult.textContent = deliveryCompleted ? lastResult : ''
}
updatePowerHUD()
let timingError = null
let minGap = Infinity
let contactReason = 'NO ACTIVE DELIVERY'

// Only the wind-up changes speed. The strike and collision geometry stay fixed.
const webcamCalibration = { adaptive: false, correctJitter: true, prepEnd: 0.8, maxRate: 3, offsetMs: 0 }
let cueBaseline = null
let prepRate = batting.approachRate
let deliveryId = 0
let manualId = 0
let activeAttempt = null
const attempts = []
let recognitionEstimate = null
let averageFrameAge = null
let activatedAt = null

function preparationRate(latencyMs) {
  if (!webcamCalibration.adaptive || !validDelay(latencyMs)) return batting.approachRate
  const { prepEnd, maxRate } = webcamCalibration
  const seconds = Math.max(prepEnd / maxRate,
    prepEnd / batting.approachRate - Math.max(0, latencyMs) / 1000)
  return prepEnd / seconds
}

function webcamRate(data, now) {
  const base = batting.approachRate
  if (!Number.isFinite(data.capture_ms) || !validDelay(data.recognition_ms)) return base
  const age = now - data.capture_ms
  if (!validDelay(age)) return base
  if (webcamCalibration.adaptive) return preparationRate(estimatedLatency(age, data.recognition_ms))
  if (!webcamCalibration.correctJitter || cueBaseline === null) return base
  // The cue already allows for typical input lag. Correct only the difference
  // in this event's measurements, never the player's reaction or ball position.
  const difference = age + data.recognition_ms - cueBaseline
  const correction = THREE.MathUtils.clamp(difference, -100, 120) / 1000
  const prep = webcamCalibration.prepEnd
  return prep / (prep / base - correction)
}

function clipSeconds(clip, rate = prepRate) {
  const prep = Math.min(clip, webcamCalibration.prepEnd)
  return prep / rate + (clip - prep) / batting.approachRate
}

function assistedWindup(rate) {
  const arrival = arrivalSeconds()
  if (!Number.isFinite(arrival) || arrival <= 0 || arrival > 1.05 || deliveryLine !== 'BATTING' ||
      webcamCalibration.adaptive) return rate
  const prep = webcamCalibration.prepEnd
  const error = arrival - clipSeconds(batting.center, rate)
  // The late edge of the timing band often clips the side of the blade.
  // Keep small variations, but aim inside the central part of the stroke.
  const residual = THREE.MathUtils.clamp(error, -.002, .012)
  const seconds = prep / rate + error - residual
  return prep / THREE.MathUtils.clamp(seconds, prep / 5, .90)
}

function validDelay(value) {
  return Number.isFinite(value) && value >= 0 && value <= batting.staleMs
}

function estimatedLatency(age, recognition = recognitionEstimate) {
  const offset = webcamCalibration.offsetMs
  return THREE.MathUtils.clamp((validDelay(age) ? age : 0) +
    (validDelay(recognition) ? recognition : 0) +
    (Number.isFinite(offset) ? offset : 0), 0, batting.staleMs)
}

function recordAttempt(...args) {
  try {
    appendAttempt(...args)
  } catch (error) {
    console.warn('Shot diagnostics unavailable', error)
  }
}

function appendAttempt(source, direction, data, accepted, reason, receipt, wallTime) {
  const webcam = source === 'WEBCAM'
  const age = data.capture_ms == null ? null : wallTime - data.capture_ms
  const latency = webcam ? estimatedLatency(age ?? 0, data.recognition_ms) : 0
  const now = performance.now()
  const row = {
    deliveryId, source, direction: normalizeDirection(direction),
    swingId: webcam ? data.swing_id ?? 'legacy' : manualId,
    session: data.session_id, frame: data.frame_seq,
    speedPxS: accepted && !ballWasHit && !deliveryCompleted
      ? capturedInput?.capturedSpeed : Shot.speed(data.swing_speed ?? data.speed),
    accepted, rejection: reason, estimatedInputMs: latency,
    arrivalAtActivationMs: accepted && arrivalSeconds() !== null ? arrivalSeconds()*1000 : null,
    cameraFps: data.camera_fps ?? cameraFps, renderFps: Math.round(fps),
    readMs: data.read_ms, detectionMs: data.detection_ms, inferenceMs: data.inference_ms,
    trackingMs: data.tracking_ms, recognitionCpuMs: data.recognition_cpu_ms,
    estimatedRecognitionMs: data.recognition_ms, processingMs: data.processing_ms,
    captureToReceiptMs: age, estimatedTransportMs: data.sent_ms == null ? null : wallTime-data.sent_ms,
    detectionToReceiptMs: data.detected_ms == null ? null : wallTime-data.detected_ms,
    receiptToActivationMs: accepted && webcam ? now-receipt : null,
    offsetMs: webcam ? webcamCalibration.offsetMs : 0,
    prepRate: accepted ? prepRate : null,
    preparationMs: accepted ? clipSeconds(batting.center)*1000 : null,
    timingErrorMs: null, minGap: null, contact: accepted ? 'PENDING' : 'REJECTED', quality: null
  }
  attempts.push(row)
  if (accepted && bowlingActive && !deliveryCompleted && !ballWasHit) {
    activeAttempt = row
    activatedAt = now
  } else if (accepted) row.contact = 'NO ACTIVE DELIVERY'
}

function finishAttempt(result) {
  if (!activeAttempt) return
  Object.assign(activeAttempt, {
    timing, timingErrorMs: timingError === null ? null : timingError*1000,
    minGap: Number.isFinite(minGap) ? minGap : null,
    contact: result, quality,
    contactClipSeconds: impact?.clipTime ?? null,
    activationToContactMs: impact ? performance.now()-activatedAt : null,
    simulatedContactMs: impact ? clipSeconds(impact.clipTime)*1000 : null
  })
  activeAttempt = null
}

function resetPractice() {
  timingError = null
  minGap = Infinity
  contactReason = bowlingActive ? 'WAITING FOR SWING' : 'NO ACTIVE DELIVERY'
}

function arrivalSeconds() {
  if (!ballMoving || ballWasHit || deliveryCompleted) return null
  const eta = prediction?.arrival?.time
  return incoming && Number.isFinite(eta) ? eta - incoming.time : null
}

function evaluateAttempt(clipTime) {
  const arrival = arrivalSeconds()
  if (arrival === null) return
  timingError = clipSeconds(batting.center) - clipSeconds(clipTime) - arrival
  timing = classifyTiming(timingError)
}

function finishMiss() {
  if (impact || !attempted) return
  if (timing === 'MISS' && !bowlerReleased) timing = 'TOO EARLY'
  contactReason = timing === 'TOO EARLY' || timing === 'TOO LATE'
    ? 'SWING ' + timing : 'BLADE MISSED BALL'
  shotStatus.textContent = 'SHOT: MISS'
  quality = 'MISS'
  showFeedback()
  finishAttempt(contactReason)
}

function classifyTiming(error) {
  if (!Number.isFinite(error)) return 'MISS'
  if (Math.abs(error) <= batting.perfect) return 'PERFECT'
  const side = error < 0 ? 'EARLY' : 'LATE'
  return Math.abs(error) <= batting.marginal ? side : 'TOO ' + side
}

function classifyContact(point) {
  const depth = (bladeBox.max.y - point.y) / bladeSize.y
  if (depth >= 0.9) return 'TOE END'
  if (Math.abs(point.x) >= bladeSize.x * 0.38) return 'EDGE'
  if (depth >= 0.53 && depth <= 0.79 && Math.abs(point.x) < bladeSize.x * 0.25)
    return 'SWEET SPOT'
  return 'GOOD CONTACT'
}

function showFeedback() {
  feedback.textContent = timing + ' | ' + quality
  if(shell){
   feedback.className=timing==='PERFECT'?'perfect':quality==='SWEET SPOT'?'sweet':''
   feedback.style.setProperty('--timing',Math.max(0,100-Math.abs(timingError??1)*1000)+'%')
  }
}

function pose() {
  return { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1,1,1) }
}
const prior = pose(), current = pose(), sample = pose()
const bladeBox = new THREE.Box3()
const bladeSize = new THREE.Vector3()
const bladeCenter = new THREE.Vector3()
const surfaces = []
const localBall = new THREE.Vector3(), closest = new THREE.Vector3()
const inverse = new THREE.Quaternion()
const impactPoint = new THREE.Vector3(), sampleBall = new THREE.Vector3()
const triangle = new THREE.Triangle()
let reach = 0

// Cache the blade and edge strips in bat coordinates. Never include the grip.
function cacheBlade(parts) {
  bladeBox.makeEmpty()
  surfaces.length = 0
  for (const mesh of parts) {
    mesh.updateMatrix()
    const { attributes, index } = mesh.geometry
    const vertex = i => new THREE.Vector3()
      .fromBufferAttribute(attributes.position, index ? index.getX(i) : i)
      .applyMatrix4(mesh.matrix)
    for (let i=0; i<(index?.count ?? attributes.position.count); i+=3) {
      const face = new THREE.Triangle(vertex(i), vertex(i+1), vertex(i+2))
      bladeBox.expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c)
      surfaces.push(face)
    }
  }
  bladeBox.getSize(bladeSize)
  bladeBox.getCenter(bladeCenter)
  reach = bladeSize.length()/2 + bladeCenter.length()
}

function readPose(target) {
  cricketBat.matrixWorld.decompose(target.p, target.q, target.s)
}

function touchesBlade(center, transform) {
  // Inverse rotation keeps distances in world units even at nonuniform scale.
  const { p, q, s } = transform
  localBall.subVectors(center, p).applyQuaternion(inverse.copy(q).invert())
  closest.copy(localBall).divide(s).clamp(bladeBox.min, bladeBox.max).multiply(s)
  const radius = BALL_COLLISION_RADIUS + batting.tolerance
  const lowerBound = closest.distanceToSquared(localBall)
  // Only refine near misses for diagnostics if they could improve the minimum.
  if (lowerBound > radius * radius && (!activeAttempt ||
      lowerBound >= (minGap + BALL_COLLISION_RADIUS) ** 2)) return false
  // Refine OBB candidates against the bevels and tapered shoulders.
  let best = Infinity
  for (let i=0; i<surfaces.length; i++) {
    const face = surfaces[i]
    triangle.a.copy(face.a).multiply(s)
    triangle.b.copy(face.b).multiply(s)
    triangle.c.copy(face.c).multiply(s)
    triangle.closestPointToPoint(localBall, closest)
    const d = closest.distanceToSquared(localBall)
    if (d < best) {
      best = d
      impactPoint.copy(closest).divide(s)
    }
  }
  if (activeAttempt) minGap = Math.min(minGap, Math.max(0, Math.sqrt(best) - BALL_COLLISION_RADIUS))
  return best <= radius * radius
}

function sweepBlade(from, to, a, b, start, end) {
  if (end < batting.open || start > batting.close || end < start) return -1
  const span = end - start
  const lo = span ? Math.max(0, (batting.open-start)/span) : 0
  const hi = span ? Math.min(1, (batting.close-start)/span) : 1
  const scale = Math.max(a.s.length(), b.s.length())
  const travel = from.distanceTo(to) + a.p.distanceTo(b.p) +
    reach * (a.q.angleTo(b.q)*scale + a.s.distanceTo(b.s))
  const steps = Math.max(1, Math.ceil(travel*(hi-lo)/batting.step))
  for (let i=0; i<=steps; i++) {
    const t = lerp(lo, hi, i/steps)
    sampleBall.lerpVectors(from, to, t)
    sample.p.lerpVectors(a.p, b.p, t)
    sample.q.slerpQuaternions(a.q, b.q, t)
    sample.s.lerpVectors(a.s, b.s, t)
    if (touchesBlade(sampleBall, sample)) return t
  }
  return -1
}

function checkBatBallCollision(delta, wicketTime) {
  if (!cricketBat || !attempted || !swingWindowActive || !previousBallPositionValid ||
      !ballMoving || ballWasHit || deliveryCompleted || recoveryActive) return
  const t = sweepBlade(previousBallPosition, ball.position, prior, current,
    previousClip, swingAction.time)
  if (t < 0 || t >= wicketTime) return
  ball.position.copy(sampleBall)
  quality = classifyContact(impactPoint)
  contactReason = 'VALID CONTACT'
  const worldPoint = pose => impactPoint.clone().multiply(pose.s).applyQuaternion(pose.q).add(pose.p)
  impact = { point: impactPoint.clone(), quality, timing,
    pace: Math.hypot(incoming.vx,incoming.vy,incoming.vz),
    batSpeed: worldPoint(current).distanceTo(worldPoint(prior))/delta,
    faceX: new THREE.Vector3(0,0,1).applyQuaternion(sample.q).x,
    clipTime: lerp(previousClip, swingAction.time, t) }
  finishAttempt(contactReason)
  showFeedback()
  registerHit()
}

function registerHit() {
  if (ballWasHit || !ballMoving || deliveryCompleted) {
    return
  }

  ballWasHit = true
  ballMoving = false

  capturedSwingDirection =
    normalizeDirection(capturedSwingDirection)

  startBallFlight()
  optional('Contact',()=>show?.event('hit',deliveryId))

  ballStatus.textContent = 'BALL: HIT!'

  shotStatus.textContent =
    `SHOT: ${shotDirection}!`

  shotStatus.style.color = '#66ff99'

  batStatus.textContent = 'BAT: SUCCESSFUL HIT!'
  batStatus.style.color = '#66ff99'

}

// ========================================
// UPDATE BALL
// ========================================

// Distance from the ball centre to each upright, flat-ended cylinder.
function hitsStumps(position) {
  return stumps.some(stump => {
    const { radiusTop, height } = stump.geometry.parameters
    const radial = Math.hypot(
      position.x - stump.position.x,
      position.z - stump.position.z
    )
    const vertical = Math.abs(position.y - stump.position.y)
    return Math.hypot(
      Math.max(0, radial - radiusTop),
      Math.max(0, vertical - height / 2)
    ) <= BALL_COLLISION_RADIUS
  })
}

function updateBall(delta) {
  if (!bowlingActive || matchOver) return

  if(live&&!ballWasHit)live.recover(delta)
  if(live?.waiting){
    rightBowlerArm.hand.getWorldPosition(ball.position)
    if(live.power!=null)live.power+=delta
    return
  }
  // Keep ball in the bowler's hand before release.
  if (
    !bowlerReleased &&
    (
      bowlerState === 'RUNUP' ||
      bowlerState === 'DELIVERY'
    )
  ) {
    bowler.updateMatrixWorld(true)

    rightBowlerArm.hand.getWorldPosition(
      ball.position
    )
  }

  if (ballWasHit) {
    updateShotFlight(delta)
    return
  }

  if (!ballMoving) {
    if (bowlerState !== 'IDLE') return

    ballCooldown -= delta

    if (ballCooldown <= 0 && !matchOver) {
      if(!live||live.prepare())beginBowlerDelivery()
    }

    return
  }

  if (!incoming) return
  previousBallPosition.copy(ball.position)
  previousBallPositionValid = true
  const firstBounce=incoming.firstBounce
  live?.swing(arrivalSeconds(),playSwing)
  Bowl.advance(incoming,delta)
  ball.position.set(incoming.x,incoming.y,incoming.z)
  if (!firstBounce && incoming.firstBounce) optional('Pitch',()=>show?.event('pitch',deliveryId))
  if (debugEnabled) actualPath.add(incoming)
  ball.rotation.x += delta * 8
  ball.rotation.z += delta * incoming.spin

  const wicketTime = Bowl.stumpTime(previousBallPosition,ball.position,stumps)
  checkBatBallCollision(delta,wicketTime)

  if (ballWasHit) return

  // The incoming path ends at the stump plane, including on long frames.
  const wicket = wicketTime <= 1
  if (wicket) ball.position.lerpVectors(previousBallPosition,ball.position,wicketTime)
  if (wicket || incoming.z <= BALL_END_Z || incoming.time >= Bowl.physics.maxDelivery) {
    ballStatus.textContent = 'BALL: DELIVERED'
    if (attempted) finishMiss()
    else {
      contactReason = 'NO SWING'
      showFeedback()
    }
    completeDelivery(0, wicket)
  }
}

// ========================================
// BUTTONS
// ========================================

const controls = document.createElement('div')
controls.className = 'match-controls'

Object.assign(controls.style, {
  position: 'absolute',
  bottom: '25px',
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: '10px',
  zIndex: '10'
})

app.appendChild(controls)

function createButton(label, callback) {
  const button = document.createElement('button')

  button.textContent = label

  Object.assign(button.style, {
    padding: '12px 24px',
    background: '#e63946',
    color: 'white',
    border: 'none',
    borderRadius: '7px',
    fontWeight: 'bold',
    cursor: 'pointer'
  })

  button.addEventListener('click', callback)

  controls.appendChild(button)

  return button
}

const bowlingButton = createButton(
  'START BOWLING',
  () => {
    if(live)return
    if (bowlingActive) stopBowling()
    else startBowling()
  }
)

bowlingButton.disabled = true

createButton('NEW MATCH', ()=>shell?shell.pause():newMatch())
function newMatch() {
  recentBalls.length=0
  optional('Presentation',()=>show?.stop(true))
  consecutiveExtras = deliveryId = 0
  simulation.remainder = 0
  simulation.steps = 0
  cueBaseline = null
  totalRuns = 0
  totalWickets = 0
  totalBalls = 0

  matchOver = false
  deliveryCompleted = false
  lastResult = 'NEW MATCH'

  stopBowling()
  hideScorePopup()
  refreshBowling()
  attempts.length = 0
  updateScoreboard()
}

// ========================================
// CREATE CRICKET BAT
// ========================================

function createCricketBat() {
  const bat = new THREE.Group()

  bat.name = 'SIXARO_CRICKET_BAT'

  const wood = new THREE.MeshStandardMaterial({
    color: 0xd99a43,
    roughness: 0.48
  })

  const edgeWood = new THREE.MeshStandardMaterial({
    color: 0x75421f,
    roughness: 0.65
  })

  const blackGrip = new THREE.MeshStandardMaterial({
    color: 0x171717,
    roughness: 0.9
  })

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.04, 0.42, 16),
    edgeWood
  )

  handle.position.y = 0.28
  bat.add(handle)

  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.25, 16),
    blackGrip
  )

  grip.position.y = 0.08
  bat.add(grip)

  const shape = new THREE.Shape()

  shape.moveTo(-0.07, -0.20)
  shape.lineTo(-0.11, -0.32)

  shape.quadraticCurveTo(
    -0.16, -0.42,
    -0.16, -0.55
  )

  shape.lineTo(-0.14, -1.90)

  shape.quadraticCurveTo(
    0, -1.96,
    0.14, -1.90
  )

  shape.lineTo(0.16, -0.55)

  shape.quadraticCurveTo(
    0.16, -0.42,
    0.11, -0.32
  )

  shape.lineTo(0.07, -0.20)
  shape.closePath()

  const bladeGeometry = new THREE.ExtrudeGeometry(
    shape,
    {
      depth: 0.09,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.012,
      bevelThickness: 0.012
    }
  )

  bladeGeometry.translate(0, 0, -0.045)

  const blade = new THREE.Mesh(bladeGeometry, wood)
  bat.add(blade)

  const leftEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 1.35, 0.11),
    edgeWood
  )

  leftEdge.position.set(-0.14, -1.23, 0)
  bat.add(leftEdge)

  const rightEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 1.35, 0.11),
    edgeWood
  )

  rightEdge.position.set(0.14, -1.23, 0)
  bat.add(rightEdge)
  cacheBlade([blade, leftEdge, rightEdge])

  bat.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true
      object.receiveShadow = true
    }
  })

  return bat
}

// ========================================
// FIND RIGHT HAND
// ========================================

function findRightHand(model) {
  const possibleNames = [
    'mixamorigRightHand',
    'RightHand',
    'rightHand',
    'Hand_R',
    'hand.R'
  ]

  let found = null

  model.traverse(object => {
    if (
      object.isBone &&
      possibleNames.includes(object.name)
    ) {
      found = object
    }
  })

  if (!found) {
    model.traverse(object => {
      if (!object.isBone || found) return

      const name = object.name.toLowerCase()

      if (
        name.includes('right') &&
        name.includes('hand')
      ) {
        found = object
      }
    })
  }

  return found
}

// ========================================
// ATTACH BAT
// ========================================

function attachBatToHand() {
  handBone = findRightHand(batter)

  if (!handBone) {
    batStatus.textContent = 'BAT: HAND NOT FOUND'

    console.error('Right hand bone not found')

    return false
  }

  cricketBat = createCricketBat()

  scene.add(cricketBat)

  batStatus.textContent = 'BAT: ATTACHED'
  batStatus.style.color = '#66ff99'


  return true
}

// ========================================
// UPDATE BAT ATTACHMENT
// ========================================

function updateBatAttachment() {
  if (!batter || !handBone || !cricketBat) return

  // Contact needs only the hand's ancestor chain. Rendering updates the full rig.
  handBone.updateWorldMatrix(true, false)
  handBone.matrixWorld.decompose(handWorldPosition, handWorldQuaternion, handWorldScale)

  batPositionOffset
    .copy(BAT_HAND_POSITION_OFFSET)
    .applyQuaternion(handWorldQuaternion)

  cricketBat.position
    .copy(handWorldPosition)
    .add(batPositionOffset)

  cricketBat.quaternion
    .copy(handWorldQuaternion)
    .multiply(batRotationOffsetQuaternion)

  cricketBat.scale.set(1, 1, 1)

  cricketBat.updateMatrixWorld(true)
}

// ========================================
// LOAD BATTER
// ========================================

async function loadBatter() {
  const start = performance.now()
  loading.textContent = 'Ground ready  /  Loading batter'
  try {
    const loaded = await assetManager.load('batter_model', {
      onProgress: event => {
        if(event?.total)shell?.loading('Ground ready • Batter '+Math.round(100*event.loaded/event.total)+'%',event.loaded/event.total)
        if (event?.total) loading.textContent='Loading batter  '+Math.round(100*event.loaded/event.total)+'%'
      }
    })
    const gltf = loaded.value

    batter = gltf.scene

    const box = new THREE.Box3().setFromObject(batter)

    const size = new THREE.Vector3()

    box.getSize(size)

    if (size.y <= 0) {
      throw new Error('Invalid batter model height')
    }

    const modelScale = 3.0 / size.y

    batter.scale.setScalar(modelScale)

    const scaledBox =
      new THREE.Box3().setFromObject(batter)

    batter.position.set(
      BATTER_POSITION_X,
      -scaledBox.min.y,
      BATTER_POSITION_Z
    )

    batter.traverse(object => {
      if (object.isMesh) {
        object.castShadow = true
        object.receiveShadow = true
      }
    })

    scene.add(batter)

    mixer = new THREE.AnimationMixer(batter)

    if (!attachBatToHand()) {
      modelStatus.textContent = 'BATTER: BAT UNAVAILABLE'
      return
    }
    if (renderer.domElement) optional('Player kit',()=>Venue.equipment(cricketBat,batter))

    if (gltf.animations[0]?.duration > 0 && gltf.animations[0].tracks.length) {
      const swingClip = gltf.animations[0]
      strokes.register('STRAIGHT DRIVE', swingClip, { ...batting, prepEnd:webcamCalibration.prepEnd,
        low:.43,high:1.90,lines:['BATTING'],directions:['LEFT','RIGHT','STRAIGHT'] })
      selectedStroke=strokes.entries.get('STRAIGHT DRIVE')

      initializeBattingStance(swingClip)
      if (!swingAction || !battingStancePose.length) {
        throw new Error('Unable to initialize batting stance')
      }

      createButton(
        'TEST SWING',
        () => playSwing('MANUAL', 'STRAIGHT')
      )

      modelStatus.textContent = 'BATTER: READY'
      optional('Replay',()=>show?.ready(batter,cricketBat,fieldView?.poses))
      loadMs = loaded.loadMs || (performance.now()-start)
      loading.style.display='none'
      bowlingButton.disabled = !assetManager.isEssentialReady()

    } else {
      modelStatus.textContent = 'BATTER: NO ANIMATION'
    }

  } catch (error) {
    console.error('Batter loading error:', error)

    modelStatus.textContent = 'BATTER: LOAD FAILED'
  } finally {
    shell?.ready(!bowlingButton.disabled)
    if (bowlingButton.disabled) loading.textContent=modelStatus.textContent
  }
}

// ========================================
// PLAY SWING
// ========================================

let interruptedPose = null

function playSwing(
  source = 'MANUAL',
  direction = 'STRAIGHT',
  data = {}, receipt = performance.now(), wallTime = Date.now()
) {
  if(live?.m.break)return
  if(live?.m.c.duel){
    if(!ballMoving||ballWasHit||deliveryCompleted||attempted)return
    if(remote){remote.swing(direction,source==='MANUAL'?285:data.swing_speed);return}
  }else if(live?.bowling&&source!=='AI')return
  if (!swingAction || !battingStancePose.length) return
  if (show?.replaying || (shell && (matchOver || !shell.flow.accepts()))) return
  const chosen=strokes.select(normalizeDirection(direction),delivery,prediction?.arrival?.y)
  if (chosen && chosen!==selectedStroke) {
    swingAction.stop()
    selectedStroke=chosen
    swingAction=mixer.clipAction(chosen.clip)
    for (const key of ['open','center','close']) batting[key]=chosen[key]
    webcamCalibration.prepEnd=chosen.prepEnd
  }
  finishAttempt('SUPERSEDED')
  prepRate = assistedWindup(source === 'WEBCAM' ? webcamRate(data, wallTime) : batting.approachRate)

  capturedSwingDirection =
    normalizeDirection(direction)

  swingDirectionStatus.textContent =
    `SWING: ${capturedSwingDirection}`

  interruptedPose = swingAction.isRunning() || recoveryActive ? captureCurrentPose(batter) : null
  cancelRecovery()

  swingAction.stopFading()
  swingAction.stopWarping()
  swingAction.stop()

  restoreBattingStance()

  swingAction.reset()
  swingAction.enabled = true
  swingAction.paused = false

  swingAction.setLoop(THREE.LoopOnce, 1)

  swingAction.clampWhenFinished = true

  swingAction.setEffectiveWeight(1)
  swingAction.setEffectiveTimeScale(prepRate)

  if (!interruptedPose) swingAction.fadeIn(SWING_FADE_DURATION)
  swingAction.play()
  if (!ballWasHit && !deliveryCompleted) {
    const id = source === 'WEBCAM' ? data.swing_id ?? 'legacy' : ++manualId
    capturedInput = Shot.capture(source, id, data)
    updatePowerHUD()
  }
  recordAttempt(source, direction, data, true, null, receipt, wallTime)

  swingWindowActive = true
  if (source === 'MANUAL') {
    eventLabel = 'manual'
    eventReason = 'ACCEPTED'
  }
  if (bowlingActive && !deliveryCompleted && !ballWasHit) {
    attempted = true
    resetPractice()
    contactReason = 'CONTACT WINDOW CLOSED'
    timing = quality = 'MISS'
    evaluateAttempt(0)
    shotStatus.textContent = 'SHOT: SWING'
  } else if (!impact) {
    contactReason = 'NO ACTIVE DELIVERY'
  }

}

// ========================================
// WEBCAM CONNECTION
// ========================================

let socket = null
let reconnectTimer = null
let previousSwingState = false
let shuttingDown = false

let eventSession = null
let lastFrame = -1
let lastSwing = -1
let eventLabel = '-'
let processingMs = 0
let frameAge = 0
let detectionAge = null
let receivedAt = null
let renderDelay = null
let eventReason = 'WAITING'
let detectionSpeed = 0
let cameraFps = 0
let inferenceMs = 0
let transitMs = null
let armed = null

function rejectSwing(reason) {
  eventReason = 'REJECTED: ' + reason
  return false
}

function acceptSwing(data, now = Date.now()) {
  if (data.session_id && data.session_id !== eventSession) {
    cueBaseline = null
    averageFrameAge = recognitionEstimate = null
    eventSession = data.session_id
    lastSwing = lastFrame = -1
    previousSwingState = false
  }
  if (Number.isFinite(data.frame_seq)) {
    if (data.frame_seq <= lastFrame)
      return data.swing_detected ? rejectSwing('OLD FRAME') : false
    lastFrame = data.frame_seq
  }
  processingMs = Number.isFinite(data.processing_ms) ? data.processing_ms : 0
  cameraFps = Number.isFinite(data.camera_fps) ? data.camera_fps : 0
  inferenceMs = data.inference_ms ?? 0
  armed = data.armed
  transitMs = data.sent_ms == null ? null : now - data.sent_ms
  frameAge = Number.isFinite(data.capture_ms) ? now - data.capture_ms : 0
  if (frameAge >= 0 && frameAge <= batting.staleMs) {
    averageFrameAge = (averageFrameAge ?? frameAge)*0.85 + frameAge*0.15
  }
  const rising = data.swing_detected && !previousSwingState
  previousSwingState = Boolean(data.swing_detected)
  if (!data.swing_detected) return false
  detectionSpeed = Shot.speed(data.swing_speed ?? data.speed)
  if (Number.isFinite(data.swing_id)) {
    if (data.swing_id <= lastSwing) return rejectSwing('DUPLICATE ID')
    lastSwing = data.swing_id
  } else if (!rising) return rejectSwing('DUPLICATE')
  if (Math.abs(frameAge) > batting.staleMs) return rejectSwing('STALE FRAME')
  if (validDelay(data.recognition_ms)) {
    recognitionEstimate = (recognitionEstimate ?? data.recognition_ms)*0.75 + data.recognition_ms*0.25
  }
  eventReason = 'ACCEPTED'
  detectionAge = data.detected_ms == null ? null : now - data.detected_ms
  eventLabel = data.swing_id ?? 'legacy'
  return true
}

function handleWebcamInput(data, receipt = performance.now(), wallTime = Date.now()) {
  if(shell && (matchOver||!shell.flow.accepts(data.capture_ms??wallTime))){shell.swing(data);return}
  if (show?.replaying) return
  const accepted = acceptSwing(data, wallTime)
  if (!data.swing_detected) return
  const direction = data.swing_direction || data.direction || 'STRAIGHT'
  if (accepted && (!swingAction || !battingStancePose.length)) rejectSwing('BATTER LOADING')
  if (!accepted || eventReason !== 'ACCEPTED') {
    recordAttempt('WEBCAM', direction, data, false, eventReason, receipt, wallTime)
    return
  }
  receivedAt = receipt
  playSwing('WEBCAM', direction, data, receipt, wallTime)
}

const preview = document.createElement('figure')
preview.className = 'camera-preview'
const cameraImage = document.createElement('img')
cameraImage.alt = 'Live pen tracking'
const cameraCaption = document.createElement('figcaption')
cameraCaption.textContent = 'CAMERA  ·  Connecting…'
preview.appendChild(cameraImage)
preview.appendChild(cameraCaption)
app.appendChild(preview)
let previewURL = null

function clearPreview() {
  if (previewURL) URL.revokeObjectURL(previewURL)
  previewURL = null
  cameraImage.removeAttribute('src')
  cameraCaption.textContent = 'CAMERA  ·  Offline'
}

function syncPreview() {
  if(socket?.readyState!==WebSocket.OPEN)return
  const screen=document.body.dataset.screen
  const tracking=!document.hidden&&(screen==='GAMEPLAY'||screen==='PRACTICE_SETUP')
  const visible=tracking&&!preview.classList.contains('collapsed')
  socket.send(tracking?'tracking:on':'tracking:off')
  socket.send(visible?'preview:on':'preview:off')
}
if(typeof MutationObserver!=='undefined'){
  const changes=new MutationObserver(syncPreview)
  changes.observe(document.body,{attributeFilter:['data-screen']})
  changes.observe(preview,{attributeFilter:['class']})
  document.addEventListener('visibilitychange',syncPreview)
  window.addEventListener('beforeunload',()=>{
    changes.disconnect()
    document.removeEventListener('visibilitychange',syncPreview)
  })
}
function setStatusText(node, text) {
  if (node.textContent !== text) node.textContent = text
}

function connectWebcam() {
  if (shuttingDown) return

  if (
    socket &&
    (
      socket.readyState === WebSocket.OPEN ||
      socket.readyState === WebSocket.CONNECTING
    )
  ) {
    return
  }

  connectionStatus.textContent =
    'WEBCAM: CONNECTING...'

  socket = new WebSocket('ws://127.0.0.1:8765/game')

  socket.onopen = () => {
    syncPreview()
    queueMicrotask(()=>shell?.status())
    connectionStatus.textContent =
      'WEBCAM: CONNECTED'

    connectionStatus.style.color = '#66ff99'
    cameraCaption.textContent = 'CAMERA  ·  Waiting for video'

  }

  socket.onmessage = event => {
    if (typeof event.data !== 'string') {
      if (previewURL && !cameraImage.complete) return
      if (previewURL) URL.revokeObjectURL(previewURL)
      previewURL = URL.createObjectURL(event.data.slice(0, event.data.size, 'image/jpeg'))
      cameraImage.src = previewURL
      setStatusText(cameraCaption, 'LIVE CAMERA  ·  R to reset tracking')
      return
    }
    const receipt = performance.now()
    const wallTime = Date.now()
    try {
      const data = JSON.parse(event.data)
      handleWebcamInput(data, receipt, wallTime)
      if(data.swing_detected&&data.swing_id!=null&&!document.body.classList.contains('reduce'))
        preview.animate?.([{borderColor:'#00e5ff',boxShadow:'0 0 18px #00e5ff'},{borderColor:'#54728a'}],{duration:450})

      setStatusText(penStatus, data.selected
        ? 'PEN: DETECTED'
        : 'PEN: NOT DETECTED')

      penStatus.style.color = data.selected
        ? '#66ff99'
        : '#ff7777'

      setStatusText(speedStatus, `SPEED: ${Shot.speed(data.speed).toFixed(1)} px/s`)

      if (data.direction) {
        setStatusText(directionStatus, `PEN DIRECTION: ${String(data.direction).toUpperCase()}`)
      }

    } catch (error) {
      console.error('Invalid webcam data:', error)
    }
  }

  socket.onerror = error => {
    console.error('WebSocket error:', error)
  }

  socket.onclose = () => {
    queueMicrotask(()=>shell?.status())
    clearPreview()
    connectionStatus.textContent =
      'WEBCAM: DISCONNECTED'

    connectionStatus.style.color = '#ff7777'

    penStatus.textContent = 'PEN: WAITING'

    cueBaseline = null
    averageFrameAge = recognitionEstimate = null
    cameraFps = 0
    previousSwingState = false

    if (!shuttingDown) {
      reconnectTimer = setTimeout(
        connectWebcam,
        2000
      )
    }
  }
}

// ========================================
// ANIMATION LOOP
// ========================================

// Helpers live in world space, outside the bat and ball collision meshes.
const panel = document.createElement('div')
panel.className = 'diagnostics'
const diagnostics = document.createElement('pre')
Object.assign(panel.style, {
  display: 'none', position: 'absolute', right: '20px', top: '185px',
  background: '#000c', color: '#fff', padding: '10px', zIndex: '20',
  maxHeight: 'calc(100vh - 270px)', overflow: 'auto', fontSize: '12px'
})
app.appendChild(panel)
const linePicker = document.createElement('select')
const lineLabel = document.createElement('label')
lineLabel.textContent = 'Next delivery (L) '
lineLabel.appendChild(linePicker)
panel.appendChild(lineLabel)
const activeLine = document.createElement('div')
const cue = document.createElement('div')
panel.appendChild(activeLine)
const manualCue = document.createElement('div')
manualCue.className=cue.className='cue6'
status.appendChild(manualCue)
status.appendChild(cue)
const calibration = document.createElement('input')
const calibrationLabel = document.createElement('label')
const offsetValue = document.createElement('span')
calibrationLabel.textContent = 'Webcam offset '
Object.assign(calibration, {type:'range', min:'-150', max:'150', step:'5', value:'0'})
offsetValue.textContent = ' 0 ms'
calibration.addEventListener('input', () => {
  webcamCalibration.offsetMs = Number(calibration.value)
  offsetValue.textContent = ' ' + calibration.value + ' ms'
})
calibrationLabel.appendChild(calibration)
calibrationLabel.appendChild(offsetValue)
panel.appendChild(calibrationLabel)
function powerControl(label, key, min, max, slider = false) {
  const row = document.createElement('label')
  row.style.display = 'block'
  row.textContent = label + ' '
  const input = document.createElement('input')
  const scale = slider ? 100 : 1
  Object.assign(input, {type: slider ? 'range' : 'number', min, max, step: 1,
    value: Shot.settings[key] * scale})
  input.style.width = slider ? '110px' : '70px'
  const output = document.createElement('span')
  function refresh() {
    input.value = Math.round(Shot.settings[key] * scale)
    output.textContent = slider ? ' ' + input.value + '%' : ' px/s'
  }
  input.addEventListener(slider ? 'input' : 'change', () => {
    const n = Number(input.value)
    if (input.value !== '' && Number.isFinite(n) && n >= min && n <= max &&
        (key !== 'minSpeed' || n < Shot.settings.maxSpeed) &&
        (key !== 'maxSpeed' || n > Shot.settings.minSpeed)) Shot.settings[key] = n / scale
    refresh()
  })
  refresh()
  row.appendChild(input)
  row.appendChild(output)
  panel.appendChild(row)
  return input
}
const minimumControl = powerControl('Minimum', 'minSpeed', 0, 4999)
const maximumControl = powerControl('Maximum', 'maxSpeed', 1, 5000)
const manualControl = powerControl('Test swing', 'manual', 0, 100, true)
const copyButton = document.createElement('button')
copyButton.style.display = 'block'
copyButton.textContent = 'COPY SHOT DIAGNOSTICS'
const copyStatus = document.createElement('div')
const copyFallback = document.createElement('textarea')
copyFallback.readOnly = true
copyFallback.style.display = 'none'
panel.appendChild(copyButton)
panel.appendChild(copyStatus)
panel.appendChild(copyFallback)
function shotReport() {
  return JSON.stringify({
    deliveryId, line: deliveryLine, attempts, capturedInput, shotResult,
    delivery, prediction, incoming, outcome, impact, steps:simulation.steps, fps,
    physics:Bowl.physics, outgoing:shotResult ? outgoing : null,
    result: deliveryCompleted ? lastResult : null
  }, null, 2)
}
copyButton.addEventListener('click', async () => {
  if (!attempts.length && !deliveryCompleted) {
    copyStatus.textContent = 'No swing recorded yet'
    return
  }
  const report = shotReport()
  try {
    await navigator.clipboard.writeText(report)
    copyStatus.textContent = 'Copied'
    copyFallback.style.display = 'none'
  } catch {
    copyFallback.value = report
    copyFallback.style.display = 'block'
    copyFallback.select()
    copyStatus.textContent = 'Press Ctrl+C to copy'
  }
})
panel.appendChild(diagnostics)
const helpers = new THREE.Group()
helpers.visible = false
scene.add(helpers)
function outline(geometry, color) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color, wireframe: true, depthTest: false, depthWrite: false, transparent: true
  }))
  helpers.add(mesh)
  return mesh
}
const bladeOutline = outline(new THREE.BoxGeometry(), 0x00ffff)
const ballOutline = outline(new THREE.SphereGeometry(BALL_COLLISION_RADIUS, 12, 8), 0xffff00)
const region = outline(new THREE.BoxGeometry(0.65, 0.65, 0.7), 0x66ff99)
const bounceMarker = outline(new THREE.SphereGeometry(.16,8,6),0xf9a83a)
function tracePath(color) {
  const geometry = new THREE.BufferGeometry()
  const points = new THREE.BufferAttribute(new Float32Array(384*3),3)
  geometry.setAttribute('position',points)
  geometry.setDrawRange(0,0)
  const line = new THREE.Line(geometry,new THREE.LineBasicMaterial({color}))
  line.frustumCulled = false
  helpers.add(line)
  let count=0
  return {
    reset() { count=0; geometry.setDrawRange(0,0) },
    add(p) {
      if (count>=points.count) return
      points.setXYZ(count++,p.x,p.y,p.z)
      points.needsUpdate = true
      geometry.setDrawRange(0,count)
    }
  }
}
const predictedPath=tracePath(0xffd955), actualPath=tracePath(0x55dfff), shotPath=tracePath(0xffffff)
const paths=[predictedPath,actualPath,shotPath]
const settingsBox = document.createElement('div')
settingsBox.className = 'bowling-settings'
const activeSummary = document.createElement('div')
const settingsMenu = document.createElement('details')
const nextSummary = document.createElement('summary')
settingsBox.appendChild(activeSummary)
settingsBox.appendChild(settingsMenu)
settingsMenu.appendChild(nextSummary)
app.appendChild(settingsBox)
const names = {FULL:'Full length', GOOD:'Good length', SHORT:'Short length', TOSS:'Full toss',
  IN:'Inswing', OUT:'Outswing', BATTING:'Batting aligned', OFF:'Off stump',
  STUMPS:'Middle stump', LEG:'Leg practice', INNER:'Inside channel', OUTER:'Outside channel'}
function pretty(name) {
  return names[name] ?? name.replaceAll('_',' ').toLowerCase()
}
function menuRow(label,control) {
  const row=document.createElement('label')
  row.textContent=label
  row.appendChild(control)
  settingsMenu.appendChild(row)
}
function menuSelect(label, choices, change) {
  const input=document.createElement('select')
  for (const choice of choices) {
    const option=document.createElement('option')
    option.value=choice
    option.textContent=pretty(choice)
    input.appendChild(option)
  }
  input.addEventListener('change',()=>{change(input.value);refreshBowling()})
  menuRow(label,input)
  return input
}
function customize(key,value) {
  if (difficulty==='MEDIUM' || difficulty==='HARD') Object.assign(nextBowling,queuedDelivery())
  difficulty='CUSTOM'
  nextBowling[key]=value
}
const presetPicker=menuSelect('Difficulty',['EASY','MEDIUM','HARD','CUSTOM'],value=>{
  difficulty=value
  selectedLine='BATTING'
  Object.assign(nextBowling,Bowl.defaults)
  highToss.checked=false
})
const speedPicker=menuSelect('Speed',Object.keys(Bowl.physics.speed),v=>customize('speed',v))
const lengthPicker=menuSelect('Length',Object.keys(Bowl.lengths),v=>{
  customize('length',v)
  if (v!=='TOSS') nextBowling.high=highToss.checked=false
})
const channelPicker=menuSelect('Line',['BATTING','INNER','OUTER'],v=>{
  selectedLine='BATTING'
  customize('offset',v==='INNER'?-.04:v==='OUTER'?.04:0)
})
const typePicker=menuSelect('Style',['STRAIGHT','IN','OUT','OFF_SPIN','LEG_SPIN'],v=>customize('type',v))
const strengthPicker=document.createElement('input')
Object.assign(strengthPicker,{type:'range',min:0,max:100,step:5})
strengthPicker.addEventListener('input',()=>{
  customize('strength',Number(strengthPicker.value)/100)
  refreshBowling()
})
menuRow('Movement',strengthPicker)
const highToss=document.createElement('input')
highToss.type='checkbox'
highToss.addEventListener('change',()=>{
  customize('length','TOSS')
  nextBowling.high=highToss.checked
  refreshBowling()
})
const highLabel=document.createElement('label')
highLabel.textContent='High full toss (no-ball test) '
highLabel.appendChild(highToss)
panel.appendChild(highLabel)
function describe(d) {
  const line=d.offset ? (d.offset>0?'OUTER':'INNER') : d.line
  return [d.speed,d.length,d.type,line].map(pretty).join(' · ') + (d.high?' · high':'')
}
function refreshBowling() {
  const next=queuedDelivery()
  activeSummary.textContent=bowlingActive ? 'Active · '+describe(delivery) : 'Bowling · '+pretty(difficulty)
  nextSummary.textContent='Next · '+describe(next)
  presetPicker.value=difficulty
  speedPicker.value=next.speed
  lengthPicker.value=next.length
  typePicker.value=next.type
  strengthPicker.value=Math.round(next.strength*100)
  channelPicker.value=next.offset>0?'OUTER':next.offset<0?'INNER':'BATTING'
  linePicker.value=selectedLine
}
const lineNames = Object.keys(lines)
for (const name of lineNames) {
  const option = document.createElement('option')
  option.value = name
  option.textContent = pretty(name) + '  X=' + lines[name].toFixed(2)
  linePicker.appendChild(option)
}
function selectLine(name) {
  if (!lineNames.includes(name)) return
  selectedLine = name
  nextBowling.offset=0
  if (name!=='BATTING') difficulty='CUSTOM'
  refreshBowling()
  linePicker.value = name
  activeLine.textContent = 'Active: ' + (bowlingActive && !deliveryCompleted ? deliveryLine : '-')
}
linePicker.addEventListener('change', () => selectLine(linePicker.value))
selectLine(selectedLine)
let fps = 0
window.addEventListener('keydown', event => {
  if (show?.replaying) return
  if(shell && !shell.flow.accepts())return
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
  if (event.target?.matches?.('input,select,textarea,[contenteditable]')) return
  const key = event.key?.toLowerCase()
  if (key === 'r' && socket?.readyState === WebSocket.OPEN) {
    socket.send('reset')
  } else if (key === 'd' || event.code === 'KeyD') {
    debugEnabled = !debugEnabled
    panel.style.display = debugEnabled ? 'block' : 'none'
    helpers.visible = debugEnabled
    if (debugEnabled) updateDebug(0)
  } else if (debugEnabled && (key === 'l' || event.code === 'KeyL')) {
    event.preventDefault?.()
    selectLine(lineNames[(lineNames.indexOf(selectedLine)+1) % 4])
  }
}, true)

function cueLatency() {
  if (cueBaseline !== null) return estimatedLatency(cueBaseline, 0)
  // Before the first swing, allow for sampling and confirmation at camera FPS.
  const samples = cameraFps > 0 ? Math.min(batting.staleMs, 1500 / cameraFps) : 0
  return estimatedLatency(averageFrameAge ?? 0, recognitionEstimate ?? samples)
}

function updateGuidance() {
  const arrival = arrivalSeconds()
  const visible = Number.isFinite(arrival) && !attempted && Bowl.reachable(delivery,prediction?.arrival)
  manualCue.style.display = cue.style.display = visible ? 'block' : 'none'
  if (!visible) return
  // Signal before the required activation time so the player can react.
  const reaction = 0.235
  if (cueBaseline === null && cameraFps > 0 && validDelay(averageFrameAge)) {
    const recognition = recognitionEstimate ?? 1500 / cameraFps
    cueBaseline = Math.min(batting.staleMs, averageFrameAge + recognition)
  }
  const latency = cueLatency()
  function guidance(element, label, lead) {
    const wait = arrival - lead - reaction
    const message = wait > 0 ? 'In ' + wait.toFixed(2) + ' s' :
      wait >= -reaction ? 'SWING NOW' : 'Late'
    setStatusText(element, label + ': ' + message)
    element.style.color = message === 'SWING NOW' ? '#66ff99' : '#ffe45e'
  }
  guidance(manualCue, 'TEST SWING', batting.center / batting.approachRate)
  guidance(cue, 'Webcam', latency/1000 + clipSeconds(batting.center, preparationRate(latency)))
}

function updateDebug(delta) {
  if (delta > 0) fps = fps ? fps*0.9 + 0.1/delta : 1/delta
  bladeOutline.visible = !!cricketBat
  if (cricketBat) {
    bladeOutline.position.copy(bladeCenter).applyMatrix4(cricketBat.matrixWorld)
    bladeOutline.quaternion.copy(current.q)
    bladeOutline.scale.copy(bladeSize).multiply(current.s)
  }
  ballOutline.position.copy(ball.position)
  const expected = prediction?.arrival
  const estimate = prediction?.bounce
  const landed = incoming?.firstBounce
  bounceMarker.visible=!!(estimate || landed)
  if (bounceMarker.visible) bounceMarker.position.copy(landed ?? estimate)
  region.position.set(BALL_X, expected?.y ?? .94, batting.contactZ)
  const t = swingAction?.time ?? 0
  const open = swingWindowActive && t >= batting.open && t <= batting.close
  const arrival = arrivalSeconds()
  const lead = batting.center / batting.approachRate
  const latency = cueLatency()
  activeLine.textContent = 'Active: ' + (bowlingActive && !deliveryCompleted ? deliveryLine : '-')
  const shot = shotResult
  const input = capturedInput
  const fmt = n => Number.isFinite(n) ? n.toFixed(2) : '-'
  const pos = p => [p?.x,p?.y,p?.z].map(fmt).join(', ')
  const state = shot ? outgoing : incoming
  diagnostics.textContent = [
    'D hide | L line | ' + fps.toFixed(0) + ' FPS',
    'Model '+fmt(loadMs)+' ms | Frame '+fmt(1000/fps)+' ms',
    'Draws '+(renderer.info?.render.calls??'-')+' | Triangles '+(renderer.info?.render.triangles??'-'),
    'Geometry '+(renderer.info?.memory.geometries??'-')+' | Textures '+(renderer.info?.memory.textures??'-'),
    'Visuals '+([...visualWarnings].join(', ')||'ready'),
    (selectedStroke?.name??'Default')+' / '+Motion.phase(swingAction,recoveryActive,!!outcome?.boundary,batting),
    'Bowler '+Motion.bowlingStyle(delivery.type)+' / '+Motion.bowlerPhases[bowlerState],
    describe(delivery) + ' | ' + Bowl.physics.speed[delivery.speed] + ' u/s',
    'Release ' + pos(deliveryStartPosition) + ' | Target X ' + fmt(incoming?.targetX),
    'Position ' + pos(ball.position) + ' | Steps ' + simulation.steps,
    'Velocity ' + [state?.vx,state?.vy,state?.vz].map(fmt).join(', '),
    'Bounce predicted ' + pos(estimate) + ' | Actual ' + pos(landed),
    'Arrival predicted ' + fmt(expected?.time) + ' s | Actual ' + fmt(incoming?.arrival?.time) + ' s',
    expected && !Bowl.reachable(delivery,expected) ? 'Outside tested blade region' : contactReason,
    'Swing accel ' + fmt(incoming?.ax) + ' | Spin ' + fmt(state?.spin),
    'Pitch restitution ' + fmt(Bowl.physics.pitchRestitution*(incoming?.response ?? 1)) +
      ' | Outfield friction ' + fmt(Bowl.physics.outfieldFriction),
    'Outcome ' + (outcome?.result ?? '-') + ' | Extras ' + (outcome?.extras ?? 0),
    (input?.source ?? '-') + ' #' + (input?.swingId ?? '-') + ' | ' + fmt(input?.capturedSpeed) + ' px/s',
    'Range ' + (input?.minSpeed ?? Shot.settings.minSpeed) + '–' + (input?.maxSpeed ?? Shot.settings.maxSpeed) +
      ' | Normalized ' + fmt(input?.normalized),
    'Timing ×' + fmt(shot?.timingMultiplier) + ' | Contact ×' + fmt(shot?.contactMultiplier) +
      ' | Power ' + fmt(shot?.finalPower),
    'Velocity ' + ['x','y','z'].map(k => fmt(shot?.velocity?.[k])).join(', ') +
      ' | Elevation ' + fmt(shot?.elevation) + '°',
    'Travel ' + fmt(shot?.maxDistance) + ' | First bounce ' + fmt(shot?.firstGround?.distance),
    'Boundary ' + (shot?.crossed ? 'YES' : 'NO') + ' | Result ' + (deliveryCompleted ? lastResult : '-'),
    'Distance Z: ' + (arrival === null ? '-' : (ball.position.z - batting.contactZ).toFixed(2)),
    'Arrival: ' + (arrival === null ? '-' : Math.round(arrival*1000)) + ' ms | Lead: ' + Math.round(lead*1000) + ' ms',
    'Input estimate: ' + Math.round(latency) + ' ms | Prep: ' + prepRate.toFixed(2) + 'x',
    'Delivery ' + deliveryId + ' | Attempts ' + attempts.length,
    'Clip ' + t.toFixed(3) + ' s  ' + (open ? 'OPEN' : 'CLOSED'),
    'Window ' + batting.open + ' - ' + batting.close + ' s',
    'Swing ' + eventLabel + '  Frame ' + lastFrame,
    eventReason + ' | ' + detectionSpeed + ' px/s',
    open ? 'CONTACT WINDOW OPEN' : contactReason,
    'Min gap: ' + (Number.isFinite(minGap) ? minGap.toFixed(3) : '-'),
    'Timing error: ' + (timingError === null ? '-' : Math.round(timingError*1000)) + ' ms',
    timing + ' | ' + quality,
    'Camera: ' + cameraFps + ' FPS | Armed: ' + (armed ?? '-'),
    'Inference: ' + inferenceMs + ' ms | WS (est): ' + (transitMs ?? '-') + ' ms',
    'Processing: ' + processingMs.toFixed(1) + ' ms',
    'Capture to receipt (est): ' + frameAge + ' ms',
    'Detection to receipt (est): ' + (detectionAge ?? '-') + ' ms',
    'Receipt to render: ' + (renderDelay?.toFixed(1) ?? '-') + ' ms'
  ].join('\n')
}

function advanceGame(delta) {
  if(shell && !shell.flow.accepts())return
  previousClip = swingAction?.time ?? 0
  if (cricketBat) readPose(prior)
  if (mixer) {
    if (swingAction && swingAction.isRunning()) {
      // Split a frame crossing the preparation boundary without skipping poses.
      const prepLeft = Math.max(0, webcamCalibration.prepEnd - previousClip) / prepRate
      if (prepLeft > 0 && prepLeft < delta && prepRate !== batting.approachRate) {
        mixer.update(prepLeft)
        swingAction.setEffectiveTimeScale(batting.approachRate)
        mixer.update(delta - prepLeft)
      } else {
        swingAction.setEffectiveTimeScale(previousClip >= batting.close ? 1 :
          prepLeft > 0 ? prepRate : batting.approachRate)
        mixer.update(delta)
      }
    } else {
      mixer.update(delta)
    }
    if (interruptedPose) {
      const remaining = 1 - smoothStep(Math.min(1, clipSeconds(swingAction.time) / SWING_FADE_DURATION))
      for (const item of interruptedPose) {
        item.object.position.lerp(item.position, remaining)
        item.object.quaternion.slerp(item.quaternion, remaining)
        item.object.scale.lerp(item.scale, remaining)
      }
      if (remaining <= 0) interruptedPose = null
    }
  }
  updateBowler(delta)
  updateRecovery(delta)
  updateBatAttachment()
  if (cricketBat) readPose(current)

  if (attempted && ballMoving && swingWindowActive && timing === 'MISS') {
    evaluateAttempt(previousClip)
  }
  updateBall(delta)
  if (swingWindowActive && swingAction.time > batting.close) {
    swingWindowActive = false
    if (!deliveryCompleted) finishMiss()
  }
}

const simulation = { remainder: 0, steps: 0 }
function fixedStep(delta) {
  // Resolve curved skeletal motion near impact even on slow render frames.
  const time = swingAction?.time ?? 0
  const nearContact = swingWindowActive && time <= batting.close &&
    time + delta * prepRate >= batting.open
  const steps = nearContact ? 2 : 1
  for (let i=0; i<steps; i++) advanceGame(delta/steps)
}

function stepGame(delta) {
  if (show?.replaying||live?.m.break) return
  simulation.steps = Bowl.tick(simulation, delta, fixedStep)
}

let nextRenderAt = 0
function animate() {
  requestAnimationFrame(animate)
  const elapsed = clock.getDelta()
  if(shell && !shell.flow.accepts())return
  if (!debugEnabled && elapsed > 0) fps = fps ? fps*0.9 + 0.1/elapsed : 1/elapsed
  if(remote)replica.apply(live,ball,bowler,netRig)
  else stepGame(Math.min(elapsed, 0.15))
  if(live&&!show?.replaying)fieldView.pose(live)
  if(show) {
    try { show.frame(Math.min(elapsed,.15),ballMoving,ballWasHit,ballCooldown,deliveryCompleted) }
    catch(error) {
      optional('Replay reset',()=>show.stop())
      show=null
      visualWarnings.add('Presentation')
      console.warn('Presentation disabled',error)
    }
  }
  if (receivedAt !== null) {
    renderDelay = performance.now() - receivedAt
    if (activeAttempt?.source === 'WEBCAM') activeAttempt.receiptToRenderMs = renderDelay
    receivedAt = null
  }
  try {
    updateGuidance()
    if (debugEnabled) updateDebug(elapsed)
  } catch (error) {
    console.warn('Timing display unavailable', error)
  }
  if(live)live.bowler=bowler.position
  if(live)fieldView.frame(live,ball.position,batter,camera,elapsed,show?.config,deliveryCompleted,renderer,show?.replaying)
  // Desktop limits presentation only. Simulation and inputs still run every frame.
  const limit = window.sixaroRenderLimit
  const now = performance.now()
  if (!document.hidden && (!limit || now >= nextRenderAt)) {
    renderer.render(scene, camera)
    nextRenderAt = limit ? (now-nextRenderAt >= 1000/limit ? now : nextRenderAt) + 1000/limit : 0
  }
  if(shell&&matchOver&&!show?.replaying&&(resultTimer-=Math.min(.15,elapsed))<=0)shell.finish()
}

// ========================================
// START GAME
// ========================================

if (renderer.domElement) optional('Stadium',()=>{
  arena=Venue.venue({scene,ground,pitch,stadium,sunlight,stumps,ball,boundaryLine,renderer})
})
if (renderer.domElement) {
  classicField=optional('Visual fielders',()=>Venue.fielders(scene))
  fieldView=new FieldView(app,scene,()=>live,()=>shell?.flow.accepts()&&!show?.replaying,()=>{
    if(remote)remote.input('meter')
    else if(live?.release())beginBowlerDelivery()
  })
  optional('Bowler kit',()=>Venue.dressBowler(bowlerBody,bowlerMaterials))
  show=optional('Presentation',()=>new Matchday({app,scene,arena,camera,ball,bowler,controls,scorePopup,warn:optional}))
}
if(renderer.domElement){
 feedback.id='contact6'
 preview.append(connectionStatus,penStatus,speedStatus,swingDirectionStatus)
 shell=mount({
  musicScreen:screen=>show?.audio.music?.sync(screen),
  config:show?.config??{},set(k,v){
   const input=show?.menu.querySelector('[name='+k+']')
   if(!input)return
   if(input.type==='checkbox')input.checked=v
   else input.value=v
   input.onchange()
  },
  offset(n){if(n!=null){calibration.value=n;calibration.dispatchEvent(new Event('input'))}return webcamCalibration.offsetMs},
  resetTrack(){if(socket?.readyState===WebSocket.OPEN)socket.send('reset')},
  app,controls,preview,view:()=>({quality:show?.config.quality??'MEDIUM',light:show?.config.light??'DAY'}),status:()=>connectionStatus.textContent,
  sound:name=>optional('Audio',()=>{show?.audio.wake();show?.audio.play(name)}),
  replay:()=>show?.replaying,
  resume(){clock.getDelta()},
  sync(s){
   const first=replica.latest?.cards.length!==s.cards.length
   const previous=replica.latest
   replica.push(s)
   live.waiting=s.waiting;live.power=s.power;live.choice={...s.choice};live.plan=s.plan;live.powerplay=s.pp
   live.message=s.message;live.age+=.05;live.returning=s.throwing
   live.auto=modeConfig.running!=='Manual';live.pos.state=s.phase
   if(first){
    fieldView.setup(live,batter)
    batter.userData.jerseyTint?.set(fieldView.colors[1])
    bowlerMaterials.shirt.color.set(fieldView.colors[0])
   }
   if(s.id!==previous?.id||first){
    show?.begin(s.delivery.line==='BATTING'?.72:s.delivery.line==='OFF'?.25:s.delivery.line==='LEG_STUMP'?-.25:0,s.delivery.line==='BATTING'?.024:0)
   }
   const card=s.cards.at(-1)
   totalRuns=card.runs;totalBalls=card.balls;totalWickets=card.wickets
   lastResult=s.result;deliveryId=s.id;delivery=s.delivery
   ballMoving=s.moving;ballWasHit=s.hit;deliveryCompleted=s.done;attempted=false
   if(s.done&&!previous?.done){
    show?.event(card.wickets>(previous?.cards.at(-1)?.wickets??0)?'wicket':'dot',s.id)
    showScorePopup(lastResult,totalRuns+'/'+totalWickets+' | '+getOvers()+' OVERS')
   }
   if(s.contact&&!previous?.contact)show?.event('hit',s.id)
   if(s.batTime!=null){
    swingAction.enabled=true;swingAction.play();swingAction.time=s.batTime;mixer.update(0)
   }else if(previous?.batTime!=null){swingAction.stop();restoreBattingStance()}
   updateBatAttachment()
   ballStatus.textContent='BALL: '+(s.hit?'IN PLAY':s.moving?'RELEASED':s.done?'DELIVERED':'READY')
   bowlerStatus.textContent='BOWLER: '+s.status
   shotStatus.textContent='SHOT: '+(s.contact?'CONTACT '+Math.round(100*s.shot)+'%':s.result)
   if(first||previous.id!==s.id||previous.done!==s.done)updateScoreboard()
  },
  leave(){remote=null;live=null;fieldView.hide(batter);if(classicField)classicField.visible=true;bowlingButton.hidden=false;if(batter){stopBowling();show?.stop(true);hideScorePopup()}},
  start(config,color,match){
   remote=config.network??null
   live=match?new Live(match):null
   if(remote){
    live.net=remote;replica=new Replica();netRig=[]
    bowler.traverse(p=>{if(p.isGroup)netRig.push(p)})
   }
   if(classicField)classicField.visible=!live
   bowlingButton.hidden=!!live
   fieldView.setup(live,batter)
   bowlerMaterials.shirt.color.set(live?fieldView.colors[0]:0x1769aa)
   batter.userData.jerseyTint?.set(color)
   newMatch()
   if(match)deliveryId=match.last
   configureBowling(config)
   debugEnabled=false
   helpers.visible=false
   panel.style.display='none'
   settingsMenu.open=false
   if(show)show.menu.open=false
   swingDirectionStatus.textContent='SWING: WAITING'
   batStatus.textContent='BAT: ATTACHED'
   resultTimer=0
   if(show)for(const key of ['quality','light']){
    const input=show.menu.querySelector('[name='+key+']')
    if(input.value!==config[key]){input.value=config[key];input.onchange()}
   }
   swingAction.stop()
   interruptedPose=null
   cancelRecovery()
   restoreBattingStance()
   updateBatAttachment()
   simulation.remainder=0
   if(!remote)startBowling()
  }
 })
}
loadBatter()
connectWebcam()
animate()

updateScoreboard()

// ========================================
// RESIZE
// ========================================

window.addEventListener('resize', () => {
  camera.aspect =
    window.innerWidth / window.innerHeight

  camera.updateProjectionMatrix()

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  )
})

// ========================================
// CLEANUP
// ========================================

window.addEventListener('beforeunload', () => {
  show?.audio.music?.dispose()
  arena?.dispose?.()
  assetManager.disposeAll()
  show?.audio.ctx?.close()
  renderer.dispose?.()
  shuttingDown = true
  clearPreview()

  clearTimeout(reconnectTimer)

  if (socket) socket.close()

  if (popupAnimation) popupAnimation.cancel()
})
