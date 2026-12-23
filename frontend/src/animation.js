export const shots = ['STRAIGHT DRIVE','COVER DRIVE','ON DRIVE','PULL SHOT','CUT SHOT',
  'DEFENSIVE SHOT','LOFTED DRIVE']
export const bowlerPhases = { IDLE:'IDLE', RUNUP:'RUN UP', DELIVERY:'DELIVERY', FOLLOW:'FOLLOW THROUGH' }
export const bowlingStyle = type => type.endsWith('SPIN') ? 'SPIN' : 'PACE'

// Only opt in measured, rig-compatible strokes. Names alone cannot establish reach.
export class StrokeBook {
  entries = new Map()
  register(name, clip, measurement) {
    const {open,center,close,prepEnd,low,high} = measurement
    if (!shots.includes(name) || !clip?.tracks?.length ||
        !(0<prepEnd && prepEnd<=open && open<center && center<close &&
          close<=clip.duration && low<high)) return false
    this.entries.set(name,{name,clip,...measurement})
    return true
  }
  select(direction, delivery, height) {
    const preferred = delivery.length==='SHORT' ? ['PULL SHOT','CUT SHOT'] :
      delivery.length==='YORKER' ? ['DEFENSIVE SHOT'] :
      delivery.length==='TOSS' ? ['LOFTED DRIVE'] :
      direction==='LEFT' ? ['ON DRIVE'] : direction==='RIGHT' ? ['COVER DRIVE'] : []
    for (const name of preferred) {
      const item=this.entries.get(name)
      if (item && height>=item.low && height<=item.high &&
          item.lines?.includes(delivery.line) && item.directions?.includes(direction)) return item
    }
    return this.entries.get('STRAIGHT DRIVE')
  }
}

export function phase(action, recovery, celebrating, config) {
  if (recovery) return 'RECOVERY'
  if (!action?.isRunning()) return celebrating ? 'CELEBRATION' : 'BATTING_IDLE'
  if (action.time<config.open) return 'PREPARATION'
  return action.time<=config.close ? 'SHOT' : 'FOLLOW_THROUGH'
}
