export const audioDefaults={
  musicEnabled:true,masterVolume:100,musicVolume:50,gameplayVolume:15,
  volume:35,crowdVolume:20,muted:false
}

export function musicLevel(c,screen){
  if(!c.musicEnabled||c.muted)return 0
  const level=screen==='GAMEPLAY'?c.gameplayVolume:
    screen==='PAUSED'?c.musicVolume*.6:c.musicVolume
  return c.masterVolume*level/10000
}

// One media element for the application lifetime. Only animate during a fade.
export class Soundtrack {
  constructor(config,track=new Audio()){
    this.config=config
    this.screen='LOADING'
    this.track=track
    track.volume=0
    track.loop=true
    track.preload='none'
    track.onerror=()=>{
      this.failed=true
      console.warn('SIXARO soundtrack unavailable',track.error?.code)
    }
    track.src=new URL('../../music/ikoliks_aj-baseball-rugby-cricket-hockey-golf-music-400862.mp3',import.meta.url).href
    this.sync()
  }
  wake(){
    const t=this.track
    if(!t||!this.target||!t.paused||this.starting||this.failed)return
    this.starting=true
    t.play().then(()=>{
      if(this.track&&this.target)this.fade()
    }).catch(e=>{
      if(!['NotAllowedError','AbortError'].includes(e.name)){
        this.failed=true
        console.warn('SIXARO soundtrack playback failed',e.name)
      }
    }).finally(()=>{this.starting=false})
  }
  sync(screen=this.screen){
    this.screen=screen
    const level=musicLevel(this.config,screen)
    if(!this.track||this.target===level)return
    this.target=level
    if(level&&this.track.paused)this.wake()
    else this.fade()
  }
  fade(){
    clearTimeout(this.timer)
    const t=this.track,start=performance.now(),from=t.volume,to=this.target
    const tick=()=>{
      const u=Math.min(1,(performance.now()-start)/450)
      t.volume=u===1?to:from+(to-from)*u*u*(3-2*u)
      if(u<1)this.timer=setTimeout(tick,20)
      else if(!to)t.pause()
    }
    tick()
  }
  dispose(){
    clearTimeout(this.timer)
    const t=this.track
    if(!t)return
    this.track=null
    t.onerror=null
    t.pause()
    t.removeAttribute('src')
    t.load()
  }
}
