import { physics } from './physics.js'

export const settings = {
  minSpeed: 220, maxSpeed: 340, manual: 0.60, minBase: 0.20,
  webcamExponent: .5,
  timing: { PERFECT: 1, EARLY: .8, LATE: .8, 'TOO EARLY': .45, 'TOO LATE': .45 },
  contact: { 'SWEET SPOT': 1, 'GOOD CONTACT': .85, EDGE: .45, 'TOE END': .55 },
  secondaryStart: 1.09, secondaryFloor: .8,
  horizontal: [2, 22], vertical: [1, 13], sideRatio: 13 / 17,
  get gravity() { return physics.gravity },
  get groundY() { return physics.radius },
  get bounceRestitution() { return physics.groundRestitution },
  get groundFriction() { return 1-physics.outfieldFriction },
  get rollDeceleration() { return physics.rolling },
  get maxFlightTime() { return physics.maxFlight },
  get drag() { return physics.drag },
  impact: { enabled:true, pace:.006, bat:.001, maxTurn:.09, toe:.94, edge:.96 },
  boundary: { x: 0, z: -12.9, radius: 30 }, bands: [4, 10, 18]
}

const unit = n => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0
export const speed = n => Number.isFinite(n) && n >= 0 ? n : 0

export function capture(source, swingId, data, config = settings) {
  const { minSpeed, maxSpeed } = config
  const rawSpeed = speed(data.swing_speed ?? data.speed)
  const capturedSpeed = source === 'MANUAL'
    ? minSpeed + unit(config.manual) * (maxSpeed - minSpeed)
    : speed(data.power_speed ?? rawSpeed)
  const fraction = unit((capturedSpeed - minSpeed) / (maxSpeed - minSpeed))
  const normalized = source === 'MANUAL' ? unit(config.manual) : fraction ** config.webcamExponent
  return { source, swingId, session: data.session_id, rawSpeed, capturedSpeed,
    minSpeed, maxSpeed, normalized }
}

export function power(input, timing, quality, clipTime, config = settings) {
  const base = config.minBase + unit(input.normalized) * (1 - config.minBase)
  // The later blade pass is a real opportunity, offset from the primary cue.
  let timingMultiplier = config.timing[timing] ?? 0
  if (timingMultiplier && clipTime >= config.secondaryStart)
    timingMultiplier = Math.max(timingMultiplier, config.secondaryFloor)
  const contactMultiplier = config.contact[quality] ?? 0
  const finalPower = unit(base * timingMultiplier * contactMultiplier)
  return { ...input, timing, quality, clipTime, timingMultiplier, contactMultiplier, finalPower }
}

export function launch(direction, power, config = settings, impact = null) {
  const interpolate = ([low, high]) => low + unit(power) * (high - low)
  let horizontal = interpolate(config.horizontal)
  let y = interpolate(config.vertical)
  const side = direction === 'LEFT' ? -1 : direction === 'RIGHT' ? 1 : 0
  let angle = Math.atan(side * config.sideRatio), spin = 0
  const mod = config.impact
  if (mod?.enabled && impact && [impact.pace,impact.batSpeed,impact.faceX,impact.point?.x].every(Number.isFinite)) {
    const transfer = (impact.pace-10)*mod.pace + (impact.batSpeed-10)*mod.bat
    horizontal *= 1 + Math.max(-.04,Math.min(.04,transfer))
    const deflection = impact.faceX*.06 + impact.point.x*.18
    angle += Math.max(-mod.maxTurn,Math.min(mod.maxTurn,deflection))
    if (impact.quality==='TOE END') y *= mod.toe
    if (impact.quality==='EDGE') y *= mod.edge
    spin = Math.max(-20,Math.min(20,impact.batSpeed*impact.point.x*5))
  }
  const limit = Math.min(1,physics.maxVelocity/Math.hypot(horizontal,y))
  horizontal *= limit
  y *= limit
  const z = horizontal * Math.cos(angle)
  const x = horizontal * Math.sin(angle)
  return { direction, horizontal, velocity: { x, y, z }, spin,
    elevation: Math.atan2(y, horizontal) * 180 / Math.PI }
}

export function distanceRuns(distance, bands = settings.bands) {
  return bands.filter(threshold => distance >= threshold).length
}

// With visual spin but no lateral forces, the ground projection is one ray. Find its
// exit once, then split each ballistic or rolling segment at the first event.
export function trajectory(origin, shot, config = settings) {
  const { gravity, groundY, boundary, rollDeceleration, maxFlightTime } = config
  const dx = shot.velocity.x / shot.horizontal
  const dz = shot.velocity.z / shot.horizontal
  const ox = origin.x - boundary.x, oz = origin.z - boundary.z
  const dot = ox * dx + oz * dz
  const exit = Math.sqrt(Math.max(0, dot*dot + boundary.radius**2 - ox*ox - oz*oz)) - dot
  const point = (d, y) => ({ x: origin.x + d*dx, y: Math.max(groundY, y), z: origin.z + d*dz })
  const segments = []
  let t = 0, d = 0, h = shot.horizontal, v = shot.velocity.y
  let y = Math.max(groundY, origin.y)
  let firstGround = null, crossed = false
  for (let i = 0; i <= 3 && t < maxFlightTime; i++) {
    const rolling = i === 3 || (y === groundY && v < .7)
    const a = rolling ? rollDeceleration : 0
    const g = rolling ? 0 : gravity
    if (rolling) v = 0
    const duration = rolling ? h/a : (v + Math.sqrt(v*v + 2*g*(y-groundY))) / g
    const dt = Math.min(duration, maxFlightTime - t)
    const k = rolling ? 0 : config.drag
    const travel = k ? -h*Math.expm1(-k*dt)/k : h*dt - .5*a*dt*dt
    const remaining = exit - d
    crossed = remaining <= travel + 1e-9
    const span = !crossed ? dt : k ? -Math.log1p(-k*remaining/h)/k :
      2*remaining / (h + Math.sqrt(Math.max(0, h*h - 2*a*remaining)))
    segments.push({ t, end: t + span, d, y, h, v, a, g, k })
    t += span
    d += crossed ? remaining : travel
    if (!rolling && span >= duration - 1e-9 && !firstGround)
      firstGround = { time: t, distance: d, ...point(d, groundY) }
    if (crossed || rolling || dt < duration) break
    y = groundY
    v = (g*duration - v) * config.bounceRestitution
    h *= Math.exp(-k*duration)*config.groundFriction
  }
  function sample(seconds, out = {}) {
    const time = Math.min(t, Math.max(0, seconds))
    let i = 0
    while (i < segments.length-1 && time > segments[i].end) i++
    const s = segments[i]
    const u = time - s.t
    const distance = s.d + (s.k ? -s.h*Math.expm1(-s.k*u)/s.k : s.h*u - .5*s.a*u*u)
    out.distance = distance
    out.x = origin.x + dx*distance
    out.z = origin.z + dz*distance
    out.y = Math.max(groundY, s.y + s.v*u - .5*s.g*u*u)
    out.spin = (shot.spin ?? 0)*Math.exp(-physics.spinDecay*time)
    const speed = time >= t && !crossed ? 0 : s.h*Math.exp(-s.k*u) - s.a*u
    out.vx = dx*speed
    out.vz = dz*speed
    out.vy = s.v - s.g*u
    return out
  }
  return { sample, duration: t, distance: d, firstGround, crossed,
    runs: crossed ? (firstGround ? 4 : 6) : distanceRuns(d, config.bands) }
}
