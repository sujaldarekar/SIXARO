import {teams} from './season.js'
export const version=1
export const validName=s=>typeof s==='string'&&/^[A-Za-z0-9 _-]{1,20}$/.test(s)&&s.trim().length>0
export function validPair(players){
 return players.length===2&&players.every(p=>validName(p.name)&&teams.some(t=>t.id===p.team))&&players[0].team!==players[1].team&&players[0].name.trim().toLowerCase()!==players[1].name.trim().toLowerCase()
}
export function role(card,seat){
 return card.batting===(seat===0)?'bat':'bowl'
}
export function standings(rows){
 const board=new Map()
 for(const {players,cards} of rows)for(const [i,p] of players.entries()){
  const s=board.get(p.name)??{matches:0,wins:0,losses:0,ties:0,runs:0,wickets:0,best:0,spell:null,versus:new Map()}
  const own=cards.find(c=>role(c,i)==='bat'),opp=cards.find(c=>role(c,i)==='bowl')
  const k=own.runs===opp.runs?'ties':own.runs>opp.runs?'wins':'losses'
  const w=opp.wickets-opp.runouts
  s.matches++;s[k]++;s.runs+=own.runs;s.wickets+=w;s.best=Math.max(s.best,own.runs)
  if(!s.spell||s.spell.w<w||s.spell.w===w&&s.spell.cost>opp.runs)s.spell={w,cost:opp.runs}
  const name=players[1-i].name,h=s.versus.get(name)??{wins:0,losses:0,ties:0}
  h[k]++;s.versus.set(name,h)
  board.set(p.name,s)
 }
 return board
}
export function remember(rows,id,players,cards){
 if(!validPair(players)||cards.length!==2||rows.some(r=>r.id===id))return rows
 return [{id,players:players.map(({name,team})=>({name,team})),cards:cards.map(({batting,runs,wickets,runouts})=>({batting,runs,wickets,runouts}))},...rows].slice(0,200)
}
