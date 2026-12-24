import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import * as G from '../src/season.js'
import {options as viewOptions,defaults as viewDefaults,preferences} from '../src/presentation.js'

// Minimal DOM for lifecycle wiring. Edge exercises the real controls separately.
function harness(){
 const label={}
 const handlers={},db=new Map(),classes=new Set(),els=new Map()
 const node=()=>({
  classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)},contains:k=>classes.has(k),remove:k=>classes.delete(k),add:k=>classes.add(k)},
  dataset:{},append(){},prepend(){},focus(){},innerHTML:'',
  addEventListener(k,fn){handlers[k]=fn},
  querySelectorAll:()=>[label],
  querySelector(k){if(!els.has(k))els.set(k,node());return els.get(k)},
  showModal(){this.open=true}
 })
 const document={...node(),createElement:node,body:node(),getElementById:()=>null}
 let shown=0,exits=0,starts=0,config
 const engine={app:node(),controls:node(),preview:node(),config:{...viewDefaults},offset(){return 0},
  set(k,v){this.config[k]=v},view(){return {}},sound(){},replay:()=>false,status:()=> 'CONNECTED',
  resume(){shown++},leave(){exits++},start(c){starts++;config=c}}
 const {version}=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))
 const ctx=vm.createContext({document,window:node(),G,engine,version,viewOptions,viewDefaults,preferences,performance,
  setTimeout(){},clearTimeout(){},localStorage:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}})
 const source=readFileSync(new URL('../src/arena.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace('export function mount','function mount')
 const shell=vm.runInContext(source+'\nmount(engine)',ctx)
 const click=a=>handlers.click({target:{closest:()=>({dataset:{action:a}})}})
 shell.ready(true)
 return {label,engine,ctx,shell,click,db,handlers,classes,get:()=>({shown,starts,exits,config})}
}
test('real menu routing suspends controls and returns from settings without match reinitialization',()=>{
 const h=harness()
 h.click('play')
 assert.equal(h.get().starts,1)
 h.shell.pause()
 assert.equal(h.engine.app.inert,true)
 h.click('SETTINGS')
 h.click('presetHIGH')
 assert.equal(h.engine.config.quality,'HIGH')
 h.click('back')
 h.click('resume')
 assert.equal(h.get().starts,1)
 assert.equal(h.get().shown,2)
 assert.equal(h.get().exits,1)
 h.shell.pause()
 h.click('quit')
 assert.equal(h.shell.flow.state,'PAUSED')
})
test('real shell commits result once before result screen and preserves save across duplicate callbacks',()=>{
 const h=harness()
 h.click('play')
 const runs=h.get().config.target
 const o={deliveryId:1,legal:true,contact:true,totalRuns:runs,battingRuns:runs,wicket:false}
 const shot={direction:'RIGHT',timing:'PERFECT',power:.5}
 assert.equal(h.shell.ball(o,shot),'Victory')
 const saved=h.db.get(G.saveKey)
 assert.ok(G.decode(saved).awards[0])
 h.shell.ball(o,shot)
 h.shell.finish();h.shell.finish()
 assert.equal(h.shell.flow.state,'MATCH_RESULT')
 assert.equal(h.db.get(G.saveKey),saved)
})
test('interface changes persist while preview is reused and calibration leaves the engine inactive',async()=>{
 const h=harness()
 h.click('SETTINGS')
 await h.handlers.change({target:{id:'reduce',type:'checkbox',checked:true}})
 assert.ok(h.classes.has('reduce'))
 assert.equal(G.decode(h.db.get(G.saveKey)).settings.reduce,true)
 h.click('calibrate')
 assert.equal(h.shell.flow.state,'PRACTICE_SETUP')
 assert.equal(h.get().starts,0)
 h.click('back')
 assert.equal(h.shell.flow.state,'PRACTICE_SETUP')
})

test('fullscreen updates and unsupported startup recover without starting a second match',async()=>{
 const h=harness(),doc=h.ctx.document
 let toggles=0
 const {label}=h
 doc.documentElement={requestFullscreen(){toggles++;doc.fullscreenElement=this;h.handlers.fullscreenchange()}}
 doc.exitFullscreen=()=>{toggles++;doc.fullscreenElement=null;h.handlers.fullscreenchange()}
 h.click('full')
 assert.equal(label.textContent,'Exit fullscreen')
 h.click('full')
 assert.equal(toggles,2)
 assert.match(label.textContent,/Fullscreen/)
 h.shell.ready(false)
 h.click('play')
 assert.equal(h.get().starts,0)
 h.shell.ready(true);h.click('play')
 assert.equal(h.get().starts,1)
})
test('results ignore paused events, refuse retries and clear overlays on leaving the field',()=>{
 const h=harness()
 h.click('play')
 const o={deliveryId:1,legal:true,wicket:false,battingRuns:0,totalRuns:0}
 h.shell.pause()
 assert.equal(h.shell.ball(o,{}),undefined)
 h.click('resume')
 assert.equal(h.shell.ball(o,{}),null)
 assert.equal(h.shell.ball(o,{}),undefined)
 assert.equal(h.db.size,0)
})
