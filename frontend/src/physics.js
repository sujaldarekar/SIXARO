// World units and simulation seconds. The visible pitch top is at y=.09.
export const physics = {
  dt: 1 / 120, maxSteps: 18, gravity: 12, radius: .25,
  speed: { SLOW: 9.2, MEDIUM: 10.65, FAST: 12.7 },
  pitchRestitution: .74, groundRestitution: .42,
  pitchFriction: .045, outfieldFriction: .18, rolling: 5,
  drag: .012, swing: .55, spin: 1.25, spinDecay: .65,
  maxVelocity: 28, maxDelivery: 5, maxFlight: 8,
  contactZ: -12.9, creaseZ: -15, waist: 1.55, wide: 2.85
}

export const lengths = {
  // Effective vertical acceleration for the stretched batting reaction time.
  // Outgoing shots still use the original game gravity.
  YORKER: { ahead: .65, response: 1.14, gravity: 1.55 },
  FULL: { ahead: 2, response: 1.13, gravity: 1.9 },
  GOOD: { ahead: 8, response: .7322, gravity: 2.2 },
  SHORT: { ahead: 10, response: .97, gravity: 2.2 },
  TOSS: { height: 1.16, gravity: .6 }
}
export const lines = { BATTING: 0, STUMPS: 0, OFF: .25, LEG: -.9,
  LEG_STUMP: -.25, OUTSIDE_OFF: 3.15, OUTSIDE_LEG: -3.15 }
export const defaults = { speed:'MEDIUM', length:'GOOD', line:'BATTING',
  type:'STRAIGHT', strength:.35, offset:0, high:false }

// Curated combinations tested with the current GLB, all on the blade side.
export const presets = {
  MEDIUM: [
    ['SLOW','FULL','OUT',.35,.025],
    ['MEDIUM','GOOD','LEG_SPIN',.4,.035],
    ['SLOW','GOOD','IN',.35,-.02],
    ['MEDIUM','FULL','STRAIGHT',0,.05]
  ],
  HARD: [
    ['FAST','SHORT','OFF_SPIN',.85,-.04],
    ['MEDIUM','YORKER','LEG_SPIN',.8,.055],
    ['FAST','GOOD','OUT',.95,.06],
    ['SLOW','FULL','IN',.8,.035],
    ['FAST','TOSS','IN',.75,-.025],
    ['MEDIUM','SHORT','OUT',.75,-.04]
  ]
}
export function preset(mode,id,seed=5173) {
  const list = presets[mode]
  if (!list) return { ...defaults }
  let x = Math.imul(id+seed,0x9e3779b1)
  x ^= x >>> 16
  x = Math.imul(x,0x85ebca6b)
  const [speed,length,type,strength,offset] = list[(x>>>0)%list.length]
  return { ...defaults, speed, length, type, strength, offset }
}

export function reachable(cfg,arrival) {
  return cfg.line==='BATTING' && !cfg.high && !!arrival &&
    Math.abs(arrival.x-lines.BATTING)<.24 && arrival.y>=.43 && arrival.y<=1.9
}

const travelTime = (distance, speed) => physics.drag
  ? -Math.log1p(-physics.drag * distance / speed) / physics.drag : distance / speed
const travelFactor = t => physics.drag ? -Math.expm1(-physics.drag*t)/physics.drag : t
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export function release(hand, options = defaults) {
  const cfg = { ...defaults, ...options }
  const profile = cfg.bouncer ? {...lengths.SHORT,ahead:11,response:1.11} : lengths[cfg.length]
  const targetX = lines[cfg.line] + cfg.offset
  const speed = Math.min(physics.speed[cfg.speed],physics.maxVelocity*.8)
  const distance = hand.z - physics.contactZ
  const duration = travelTime(distance - (profile.ahead ?? 0), speed)
  const height = profile.ahead ? physics.radius + .09 : cfg.high ? 2 : profile.height
  const gravity = profile.gravity
  const vy = (height - hand.y)/duration + gravity*duration/2
  // +X is the off side. Aim against part of the expected break at release.
  const strength = clamp(cfg.strength,0,1)
  const ax = (cfg.type==='IN' ? -1 : cfg.type==='OUT' ? 1 : 0)*physics.swing*strength
  const spin = (cfg.type==='OFF_SPIN' ? -1 : cfg.type==='LEG_SPIN' ? 1 : 0)*strength*20
  const airTime = travelTime(distance,speed)
  const bend = ax*duration*(airTime-duration/2)
  const turn = spin/20*Math.exp(-physics.spinDecay*duration)*physics.spin*(airTime-duration)
  const aim = ['STUMPS','OFF','LEG_STUMP'].includes(cfg.line) ? hand.z+16 : distance
  const vx = (targetX-hand.x-.91*bend-.72*turn)*speed/aim
  const state = { x:hand.x, y:hand.y, z:hand.z, vx, vy, vz:-speed, cfg,
    time:0, firstBounce:null, rolling:false, arrival:null, creaseX:null,
    spin, ax, gravity, response:profile.response ?? 1, targetX,
    targetZ:profile.ahead ? physics.contactZ+profile.ahead : null }
  limitSpeed(state)
  return state
}

function limitSpeed(s) {
  const square = s.vx*s.vx + s.vy*s.vy + s.vz*s.vz
  if (square <= physics.maxVelocity**2) return
  const scale = physics.maxVelocity / Math.sqrt(square)
  s.vx *= scale
  s.vy *= scale
  s.vz *= scale
}

function floorAt(x,z) {
  return physics.radius + (Math.abs(x)<=2 && Math.abs(z+5)<=12.5 ? .09 : 0)
}

// A linear horizontal drag term has an exact integral. Split at the descending
// root of the vertical parabola so a bounce consumes only part of a tick.
export function advance(s, dt) {
  const g = s.gravity
  let left = dt
  for (let n=0; n<4 && left>1e-10; n++) {
    const floor = floorAt(s.x,s.z)
    const root = s.rolling ? Infinity :
      (s.vy + Math.sqrt(s.vy*s.vy + 2*g*Math.max(0,s.y-floor)))/g
    const t = Math.min(left,root)
    const factor = travelFactor(t)
    const oldZ = s.z, oldX = s.x, oldY = s.y
    const decay = Math.exp(-physics.drag*t)
    const curvature = physics.drag ? (t-factor)/physics.drag : t*t/2
    s.x += s.vx*factor + s.ax*curvature
    s.z += s.vz*factor
    s.vx = s.vx*decay + s.ax*factor
    s.spin *= Math.exp(-physics.spinDecay*t)
    s.vz *= decay
    s.y = s.rolling ? floor : s.y + s.vy*t - g*t*t/2
    if (!s.rolling) s.vy -= g*t
    if (oldZ > physics.contactZ && s.z <= physics.contactZ) {
      const f = (oldZ-physics.contactZ)/(oldZ-s.z)
      s.arrival = { time:s.time+t*f, x:oldX+(s.x-oldX)*f, y:oldY+(s.y-oldY)*f,
        bounced:!!s.firstBounce }
    }
    if (oldZ > physics.creaseZ && s.z <= physics.creaseZ)
      s.creaseX = oldX + (s.x-oldX)*(oldZ-physics.creaseZ)/(oldZ-s.z)
    s.time += t
    left -= t
    const surface = floorAt(s.x,s.z)
    if (s.rolling) {
      const retention = Math.max(0,1-physics.rolling*t/Math.max(.001,Math.hypot(s.vx,s.vz)))
      s.vx *= retention
      s.vz *= retention
      s.y = surface
    } else if (root <= t || s.y < surface) {
      const pitch = surface > physics.radius
      const e = pitch ? physics.pitchRestitution*s.response : physics.groundRestitution
      const retention = 1 - (pitch ? physics.pitchFriction : physics.outfieldFriction)
      s.y = surface
      const turn = s.firstBounce ? 0 : s.spin/20
      s.ax = 0
      s.vy = Math.abs(s.vy)*clamp(e*(1+.06*Math.abs(turn)),0,.85)
      s.vx = s.vx*retention + physics.spin*turn
      s.vz *= retention
      if (!s.firstBounce) s.firstBounce = { x:s.x, y:s.y, z:s.z, time:s.time }
      if (s.vy < .55) { s.rolling = true; s.vy = 0 }
    }
    limitSpeed(s)
  }
}

export function predict(state, trace) {
  const s = { ...state }
  const limit = Math.ceil(physics.maxDelivery / physics.dt)
  for (let i=0; i<limit && !s.arrival; i++) {
    if (trace && i%4===0) trace(s)
    advance(s,physics.dt)
  }
  return { arrival:s.arrival, bounce:s.firstBounce }
}

// Squared distance to a convex, flat-ended cylinder is convex along a segment.
// Minimize it first, then bisect the entering half for the earliest touch.
export function stumpTime(a,b,stumps) {
  const r = physics.radius
  let first = Infinity
  for (const stump of stumps) {
    const {x,y,z} = stump.position
    const {radiusTop,height} = stump.geometry.parameters
    const reach = radiusTop+r
    if (Math.min(a.z,b.z)>z+reach || Math.max(a.z,b.z)<z-reach ||
        Math.min(a.x,b.x)>x+reach || Math.max(a.x,b.x)<x-reach) continue
    const gap = t => {
      const radial = Math.hypot(a.x-x+(b.x-a.x)*t,a.z-z+(b.z-a.z)*t)
      const vertical = Math.abs(a.y-y+(b.y-a.y)*t)
      return Math.max(0,radial-radiusTop)**2 + Math.max(0,vertical-height/2)**2
    }
    if (gap(0)<=r*r) return 0
    let lo=0, hi=1
    for (let i=0;i<32;i++) {
      const span=(hi-lo)/3
      if (gap(lo+span)<gap(hi-span)) hi-=span
      else lo+=span
    }
    if (gap(hi)>r*r+1e-12) continue
    lo=0
    for(let i=0;i<24;i++) {
      const mid=(lo+hi)/2
      if(gap(mid)<=r*r) hi=mid
      else lo=mid
    }
    first=Math.min(first,hi)
  }
  return first
}

export function outcome(id,cfg,contact,runs,bowled,arrival,creaseX,batterX) {
  const noBall = !!arrival && !arrival.bounced && arrival.y>physics.waist
  const wide = !noBall && !contact && !bowled && Number.isFinite(creaseX) &&
    Math.abs(creaseX-batterX)>physics.wide
  const extras = noBall || wide ? 1 : 0
  const wicket = bowled && !noBall
  const battingRuns = wicket ? 0 : runs
  const label = ['DOT BALL','SINGLE','DOUBLE','TRIPLE','FOUR!',null,'SIX!'][battingRuns]
  const result = noBall ? (runs ? 'NO BALL + '+label : 'NO BALL') :
    wide ? 'WIDE' : wicket ? 'WICKET!' : label
  return {deliveryId:id, ...cfg, legal:!extras, contact, wicket, wide, noBall, extras,
    battingRuns, totalRuns:battingRuns+extras, boundary:battingRuns>=4, result}
}

export function tick(clock, seconds, step) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0
  const { dt, maxSteps } = physics
  clock.remainder += Math.min(seconds, dt * maxSteps)
  const count = Math.min(maxSteps, Math.floor(clock.remainder / dt + 1e-9))
  clock.remainder = Math.max(0, clock.remainder - count * dt)
  for (let i=0; i<count; i++) step(dt)
  return count
}
