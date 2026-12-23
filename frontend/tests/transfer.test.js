import test from 'node:test'
import assert from 'node:assert/strict'
import {teams} from '../src/season.js'
import {portableDuels,mergeDuels} from '../src/transfer.js'
const match={id:'test',players:teams.slice(0,2).map(({id},i)=>({name:'P'+i,team:id})),
 cards:[true,false].map(batting=>({batting,runs:6,wickets:1,runouts:0}))}
test('portable history preserves existing records and ignores duplicate imports',()=>{
 let raw=JSON.stringify([match])
 const db={getItem:()=>raw,setItem:(_,v)=>raw=v}
 const extra={...match,id:'new'}
 mergeDuels(db,[extra,match])
 mergeDuels(db,[extra])
 assert.deepEqual(JSON.parse(raw),[match,extra])
})
test('portable history rejects invalid innings and never erases malformed storage',()=>{
 assert.throws(()=>portableDuels([{...match,cards:[match.cards[0],match.cards[0]]}]))
 let writes=0
 assert.throws(()=>mergeDuels({getItem:()=>'{',setItem:()=>writes++},[match]))
 assert.equal(writes,0)
})
