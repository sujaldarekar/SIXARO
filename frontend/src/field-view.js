import * as T from 'three'
import {fielders,positions} from './venue.js'
import {plans,centre,dist} from './field.js'
import {target,lanes,depths,meter} from './bowling.js'
import {team,choices} from './season.js'
import './field.css'

const select=(key,options)=>'<label>'+key+'<select name="'+key+'">'+options.map(v=>'<option>'+v+'</option>').join('')+'</select></label>'
export class FieldView{
 constructor(app,scene,current,accept,release){
 this.poses=Array.from({length:12},()=>new T.Object3D())
 this.focus=new T.Vector3()
 this.eye=new T.Vector3()
 const initial={...positions,striker:[1,-15],partner:[-1,5]}
 this.group=fielders(scene,initial)
 this.group.visible=false
 this.parts=this.group.children.map(mesh=>{
 const count=mesh.count/12
 mesh.frustumCulled=false
 const locals=Object.values(initial).map(([x,z],i)=>{
 const base=new T.Matrix4().makeRotationY(Math.atan2(-x,-12-z)).setPosition(x,0,z).invert()
 return Array.from({length:count},(_,j)=>{
 const matrix=new T.Matrix4()
 mesh.getMatrixAt(i*count+j,matrix)
 return matrix.premultiply(base)
 })
 })
 return {mesh,count,locals}
 })
 this.mark=new T.Mesh(new T.RingGeometry(.38,.5,32),new T.MeshBasicMaterial({color:0x00ffff,side:T.DoubleSide}))
 this.wickets=new T.Group()
 const timber=new T.CylinderGeometry(.06,.06,1.1,8)
 const wood=new T.MeshStandardMaterial({color:0xffe7b8})
 for(const x of [-.25,0,.25]){
  const stump=new T.Mesh(timber,wood)
  stump.position.set(x,.65,6);this.wickets.add(stump)
 }
 this.wickets.visible=false;scene.add(this.wickets)
 this.mark.rotation.x=-Math.PI/2
 this.mark.visible=false
 scene.add(this.mark)
 const box=document.createElement('aside')
 this.box=box
 box.className='field7'
 box.hidden=true
 box.innerHTML='<canvas width="240" height="240"></canvas><div><strong></strong><section>'+select('plan',Object.keys(plans))+select('line',lanes)+select('length',depths)+select('speed',choices.speed)+select('type',choices.type)+'<label>Break<input name="strength" type="range" min="0" max="1" step=".05"></label><progress max="1"></progress><button>Space · Start</button></section><footer></footer></div>'
 app.append(box)
 this.ctx=box.querySelector('canvas').getContext('2d')
 this.label=box.querySelector('strong')
 this.note=box.querySelector('footer')
 this.panel=box.querySelector('section')
 this.meter=box.querySelector('progress')
 this.action=box.querySelector('button')
 this.action.onclick=()=>{if(accept())release();this.action.blur()}
 box.onchange=e=>{
 const l=current(),{name,value}=e.target
 if(!l?.waiting||!accept())return
 if(l.net){l.net.input('aim',{key:name,value:name==='strength'?Number(value):value});e.target.blur();return}
 if(name==='plan'){l.plan=value;l.arrange()}
 else l.choice[name]=name==='strength'?Number(value):value
 e.target.blur()
 }
 window.addEventListener('keydown',e=>{
 const l=current()
 if(!l||e.repeat||!accept()||l.m.break||e.target.closest?.('select,input,button,textarea'))return
 if(l.waiting){
 if(l.net?.batting)return
 if(e.code==='Space'){e.preventDefault();release();return}
 const a={ArrowLeft:['line',-1,lanes],ArrowRight:['line',1,lanes],ArrowUp:['length',-1,depths],ArrowDown:['length',1,depths]}[e.key]
 if(!a)return
 e.preventDefault()
 const [k,n,list]=a
 l.choice[k]=list[Math.max(0,Math.min(list.length-1,list.indexOf(l.choice[k])+n))]
 box.querySelector('[name='+k+']').value=l.choice[k]
 l.net?.input('aim',{key:k,value:l.choice[k]})
 }else if(l.primary&&!l.finish&&!l.auto){
 if(l.net){
 if(e.code==='KeyN')l.net.input('run')
 if(e.code==='KeyX')l.net.input('cancel')
 return
 }
 if(e.code==='KeyN')l.running.request()
 if(e.code==='KeyX')l.running.cancel()
 }
 })
 }
 hide(batter){
 this.box.hidden=true;this.wickets.visible=this.group.visible=this.mark.visible=false
 if(batter)batter.visible=true
 }
 setup(l,batter){
 this.hide(batter)
 if(!l)return
 this.box.hidden=false;this.wickets.visible=this.group.visible=true
 for(const el of this.panel.querySelectorAll('[name]'))el.value=el.name==='plan'?l.plan:l.choice[el.name]
 const c=l.m.c
 this.colors=[team(l.bowling?c.a:c.b),team(l.bowling?c.b:c.a)].map(t=>new T.Color(t.color))
 for(const {mesh,count} of this.parts){
 for(let i=0;i<12;i++)for(const j of count===10?[0,2,5,6,9]:[1])mesh.setColorAt(i*count+j,this.colors[+(i>=10)])
 mesh.instanceColor.needsUpdate=true
 }
 }
 // Twelve transform proxies share the existing replay clock and ring buffer.
 pose(l){
 const r=l.running
 for(let i=0;i<12;i++){
 const p=i<10?l.field[i]:r.players[i-10],u=this.poses[i]
 const speed=i>=10?r.active?r.speed:0:p.target?p.speed:0
 const pulse=Math.sin(l.age*16+i)*speed*.009
 u.position.set(p.x,i===10&&!r.active&&!r.runs?-10:Math.abs(pulse),p.z)
 u.rotation.set(p.state==='DIVING'?1.15:p.state==='PICKING_UP'?.65:0,p.yaw??(p.to?0:Math.PI),pulse,'YXZ')
 }
 }
 frame(l,b,batter,cam,dt,config,completed,renderer,replay){
 const r=l.running,run=r.active||r.runs>0,aim=target(l.choice)
 batter.visible=replay?this.poses[10].position.y<0:!run
 this.mark.visible=l.waiting&&!replay
 this.mark.position.set(aim.x,.16,aim.z)
 this.panel.hidden=!l.waiting||replay||!!l.net?.batting
 if(l.net&&l.waiting)for(const el of this.panel.querySelectorAll('[name]')){
 if(document.activeElement!==el)el.value=el.name==='plan'?l.plan:l.choice[el.name]
 }
 this.panel.querySelector('[name=plan]').disabled=l.powerplay
 if(!replay&&l.waiting&&!document.body.classList.contains('reduce')){
  cam.position.set(0,9,20)
  cam.lookAt(0,2,-6)
 }
 if(l.waiting){
 this.action.textContent=l.power==null?'Space · Start':'Space · Release'
 this.meter.value=meter(l.power??0).power
 }
 const state=l.m.break?'Innings break':l.waiting?(l.net?.batting?'Waiting for bowler':'Aim · arrows · release at 85%'):l.message|| (l.bowling?'Bowling':'Batting')
 this.wickets.visible=!!l.primary
 this.label.textContent=replay?'Replay':state
 this.box.dataset.running=String(!!r.active)
 this.note.textContent=(l.powerplay?'Powerplay · ':'')+(l.bowling&&!l.m.c.duel?'CPU batting':l.m.c.running==='Manual'?'N run · X return':'Assisted running')+' · '+r.runs+' completed'+(r.active?(l.pos.state!=='FREE'?' · Danger':' · Running'):'')
 const people=[...l.field,...r.players]
 for(let i=0;i<people.length;i++){
 const p=people[i],u=this.poses[i]
 const pulse=u.rotation.z,speed=pulse!==0
 u.updateMatrix()
 if(!replay&&i<10&&this.lastField===l.field&&!speed&&p.state==='READY'&&p.drawn)continue
 p.drawn=p.state==='READY'
 for(const {mesh,count,locals} of this.parts){
 for(let j=0;j<count;j++){
 const m=this.matrix??=new T.Matrix4()
 m.multiplyMatrices(u.matrix,locals[i][j])
 if(count===10&&speed&&[2,3,6,7].includes(j)&&dist(p,centre)<22)m.elements[14]+=pulse*(j<6?2:-2)
 if(count===10&&j>=2&&p.state==='THROWING'&&(j===8||j===9))m.elements[13]+=1
 mesh.setMatrixAt(i*count+j,m)
 }
 mesh.instanceMatrix.needsUpdate=true
 }
 }
 this.lastField=replay?null:l.field
 const ctx=this.ctx
 ctx.clearRect(0,0,240,240)
 const dot=(p,color,size)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(120+p.x*3.8,120+(p.z-centre.z)*3.8,size,0,7);ctx.fill()}
 dot(centre,'#22664e',115);ctx.fillStyle='#bf9e6c';ctx.fillRect(112,102,16,95)
 for(const [i,p] of people.entries())dot(replay?this.poses[i].position:p,p.to!=null?'#ffda4e':p===l.primary?.p?'cyan':'white',5)
 dot(l.bowler??{x:0,z:8},'white',5)
 if(l.waiting)dot(aim,'cyan',6)
 dot(b,'#ff425c',7)
 if(!replay&&l.primary&&!completed&&config?.cinematic&&!document.body.classList.contains('reduce')){
 const close=l.pos.owner||l.returning
 this.eye.set(b.x*.65+7,close?6:12,b.z+17)
 cam.position.lerp(this.eye,1-Math.exp(-4*dt))
 this.focus.set(b.x,b.y,b.z)
 cam.lookAt(this.focus)
 }
 this.box.dataset.phase=l.m.break?'break':l.waiting?'aim':l.returning?'throw':l.pos.owner?'take':l.primary?'chase':l.intent?'bat':'runup'
 this.box.dataset.calls=renderer.info.render.calls
 this.box.dataset.triangles=renderer.info.render.triangles
 }
}
