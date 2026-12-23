import test from 'node:test'
import assert from 'node:assert/strict'
import {Soundtrack,musicLevel,audioDefaults} from '../src/music.js'
import {preferences,defaults} from '../src/presentation.js'

test('music mix is screen-specific and respects master, mute and independent effects',()=>{
 const c={...audioDefaults,volume:0}
 for(const state of ['MAIN_MENU','CAREER','TOURNAMENT','SETTINGS','MATCH_RESULT','PRACTICE_SETUP'])
   assert.equal(musicLevel(c,state),.5)
 assert.equal(musicLevel(c,'GAMEPLAY'),.15)
 assert.equal(musicLevel(c,'PAUSED'),.3)
 c.masterVolume=50
 c.gameplayVolume=80
 assert.equal(musicLevel(c,'GAMEPLAY'),.4)
 c.musicVolume=20
 assert.equal(musicLevel(c,'PAUSED'),.06)
 c.muted=true
 assert.equal(musicLevel(c,'MAIN_MENU'),0)
})
test('legacy settings retain existing gains, validate new values and round trip zero',()=>{
 const read=c=>preferences({getItem:()=>JSON.stringify(c)})
 assert.deepEqual(read({volume:27,musicVolume:101,musicEnabled:'on',masterVolume:-1}),{...defaults,volume:27})
 const c={...defaults,masterVolume:0,musicEnabled:false,gameplayVolume:100}
 assert.deepEqual(read(c),c)
})
test('one track survives blocked start, fades, pause and rapid state changes',async()=>{
 let plays=0
 const track={paused:true,currentTime:8,async play(){
  if(++plays===1)throw Object.assign(Error(),{name:'NotAllowedError'})
  this.paused=false
 },pause(){this.paused=true},removeAttribute(){this.src=''},load(){}}
 const cfg={...audioDefaults}
 const music=new Soundtrack(cfg,track)
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 await sleep(10)
 music.wake();music.wake()
 await sleep(150)
 assert.ok(track.volume>0&&track.volume<.5)
 music.sync('PAUSED');music.sync('GAMEPLAY')
 await sleep(510)
 assert.equal(track.volume,.15)
 assert.equal(plays,2)
 assert.equal(track.loop,true)
 cfg.musicEnabled=false
 music.sync()
 await sleep(510)
 assert.ok(track.paused)
 cfg.musicEnabled=true
 music.sync()
 await sleep(10)
 assert.equal(track.currentTime,8)
 assert.equal(plays,3)
 music.dispose()
 assert.ok(track.paused&&!track.src)
})
