import {innings,record} from './season.js'
export function toss(win,choice){return win?choice:choice==='Bat'?'Bowl':'Bat'}
function card(batting,target){
 return {...innings(),batting,target,pair:[0,1],stand:0,bowler:0,
 lineup:Array.from({length:11},()=>({runs:0,balls:0,out:''})),
 attack:Array.from({length:5},()=>({balls:0,runs:0,wickets:0,dots:0})),catches:0,runouts:0}
}
export class Match{
 last=0
 constructor(c){
 this.c=c
 this.full=c.play==='Full'
 this.current=card(this.full?c.first==='Bat':c.play!=='Bowl',this.full?0:c.target)
 this.cards=[this.current]
 }
 record(o,shot){
 const s=this.current
 if(this.done||this.break||o.deliveryId<=this.last||!record(s,o,shot))return false
 this.last=o.deliveryId
 const b=s.lineup[s.pair[0]],p=s.attack[s.bowler]
 b.balls+=+o.legal;b.runs+=o.battingRuns;s.stand+=o.totalRuns
 p.balls+=+o.legal;p.runs+=o.totalRuns;p.dots+=+(o.totalRuns===0&&o.legal)
 if(!o.boundary&&o.battingRuns%2)s.pair.reverse()
 if(o.wicket){
 const slot=o.dismissal==='Run out'?(o.slot??0):0
 s.lineup[s.pair[slot]].out=o.dismissal||'Bowled'
 if(slot===0&&o.dismissal!=='Run out')p.wickets++
 if(o.dismissal==='Caught')s.catches++
 if(o.dismissal==='Run out')s.runouts++
 s.pair[slot]=Math.min(10,s.wickets+1);s.stand=0
 }
 if(o.legal&&s.balls%6===0){s.pair.reverse();s.bowler=(s.bowler+1)%5}
 if(this.c.mode==='Practice'){
 if(s.wickets>=10)s.pair=[0,1]
 return true
 }
 const chased=s.target>0&&s.runs>=s.target
 if(!chased&&s.balls<this.c.overs*6&&s.wickets<10)return true
 if(!s.target){this.break=true;return true}
 const tie=s.runs===s.target-1
 this.done=tie?'Tie':chased===s.batting?'Victory':'Defeat'
 this.margin=tie?'Level scores':chased?(10-s.wickets)+' wickets':(s.target-1-s.runs)+(s.target-s.runs===2?' run':' runs')
 return true
 }
 resume(){
 if(!this.break)return false
 this.break=false
 this.current=card(!this.current.batting,this.current.runs+1)
 this.cards.push(this.current)
 return true
 }
}
