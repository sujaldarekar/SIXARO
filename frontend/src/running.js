import {ends} from './returns.js'
export class Running{
 runs=0
 players=[{x:1.15,z:-15,to:0},{x:-1.15,z:5,to:1}]
 request(){
 if(this.active){this.next=true;return}
 this.active=true;this.speed=0;this.back=false
 for(const p of this.players)p.to=1-p.to
 }
 cancel(){
 this.next=false
 if(!this.active||this.back||Math.abs(this.players[0].z+5)<.01)return
 if(Math.abs(this.players[0].z-ends[this.players[0].to].crease)<10)return
 this.back=true;this.speed=0
 for(const p of this.players)p.to=1-p.to
 }
 step(dt){
 if(!this.active)return
 this.speed=Math.min(10,this.speed+24*dt)
 for(const p of this.players){
 const d=ends[p.to].crease-p.z
 p.z+=Math.sign(d)*Math.min(Math.abs(d),this.speed*dt)
 }
 if(this.players.every(p=>p.z===ends[p.to].crease)){
 this.active=false
 if(!this.back)this.runs++
 if(this.next){this.next=false;this.request()}
 }
 }
}
