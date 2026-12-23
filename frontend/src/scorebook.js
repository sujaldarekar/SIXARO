import {overs} from './season.js'
export function options7(play,running){
 const picker=(id,labels,current)=>'<select id="'+id+'">'+Object.entries(labels).map(([v,label])=>'<option value="'+v+'" '+(current===v?'selected':'')+'>'+label+'</option>').join('')+'</select>'
 return '<div class="row format7"><label>Match '+picker('play7',{Classic:'Classic chase',Bat:'Batting only',Bowl:'Bowling only',Full:'Full match'},play)+'</label><label>Running '+picker('run7',{Assisted:'Assisted',Manual:'Manual · N / X'},running)+'</label></div>'
}
export function card7(s,c){
 return '<h3>'+(s.batting?c.a:c.b)+' '+s.runs+'/'+s.wickets+' · '+overs(s.balls)+' OV</h3><p>Extras '+(s.runs-s.batRuns)+' · Fours '+s.fours+' · Sixes '+s.sixes+' · Catches '+s.catches+' · Run-outs '+s.runouts+'</p><details open><summary>Batting XI</summary>'+s.lineup.map((b,i)=>b.balls||b.out?'#'+(i+1)+' '+b.runs+' ('+b.balls+') '+(b.out||'not out'):null).filter(Boolean).join(' · ')+'</details><details open><summary>Bowling</summary>'+s.attack.map((p,i)=>p.balls||p.runs?'#'+(i+7)+' '+p.wickets+'/'+p.runs+' ('+overs(p.balls)+')':null).filter(Boolean).join(' · ')+'</details>'
}
export function stats7(f){
 const ratio=(n,d)=>d?(n/d).toFixed(2):'–'
 return '<section class="pane"><h3>Bowling & fielding</h3>'+f.balls+' balls · '+f.runs+' conceded · '+f.wickets+' wickets · Economy '+ratio(6*f.runs,f.balls)+' · Average '+ratio(f.runs,f.wickets)+' · SR '+ratio(f.balls,f.wickets)+' · '+f.dots+' dots · Best '+(f.spells?f.best+'/'+f.cost:'–')+' · '+f.catches+' catches · '+f.runouts+' run-outs</section>'
}
