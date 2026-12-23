import {validPair,remember} from './duel.js'

export const duelKey='sixaro.duels.1'

// Rebuild the portable records with the game's existing history serializer.
export function portableDuels(rows){
  if(!Array.isArray(rows)||rows.length>200)throw Error('Invalid history')
  let result=[]
  for(const {id,players,cards} of [...rows].reverse()){
    if(typeof id!=='string'||!id||id.length>128||!Array.isArray(players)||!validPair(players)||
       !Array.isArray(cards)||cards.length!==2||cards[0].batting===cards[1].batting||
       !cards.every(c=>typeof c.batting==='boolean'&&[c.runs,c.wickets,c.runouts].every(n=>
         Number.isSafeInteger(n)&&n>=0&&n<=100000)&&c.runouts<=c.wickets&&c.wickets<=10))
      throw Error('Invalid match')
    result=remember(result,id,players,cards)
  }
  if(result.length!==rows.length)throw Error('Duplicate match')
  return result
}

export function mergeDuels(db,rows){
  const current=db.getItem(duelKey)
  const old=portableDuels(JSON.parse(current??'[]'))
  const incoming=portableDuels(rows).filter(r=>!old.some(o=>o.id===r.id))
  if(!incoming.length)return
  if(incoming.length+old.length>200)throw Error('History full')
  db.setItem(duelKey,JSON.stringify([...old,...incoming]))
}
