const test=require('node:test'),assert=require('node:assert/strict'),C=require('../public-event-catalog.js'),S=require('../public-event-sync.js');
const id='12345678-1234-1234-1234-123456789abc';
function state(rev=1){return {planner:{note:'private plan'},bookings:[{note:'private booking'}],eventCatalogRevision:rev,events:{[id]:{eventId:id,url:'https://www.iriam.app/eventportal/events/'+id,rank:'S1〜S3',name:'should not publish name',change:'private free text',startDate:'2026-12-29',endTime:'2027-01-04T23:59+09:00',difficulty:8,type:'ランキング',receivedAt:Date.parse('2026-12-20T00:00+09:00')}}}}
test('allowlisted metadata does not contain any user free text or receipt timestamp',()=>{
 const p=C.build(state(),1);assert.deepEqual(p.events[id],{start:'2026-12-29',end:'2027-01-04',mask:7,type:'ranking',difficulty:8,knownBeforeStart:true});
 assert.equal(C.parse(p).count,1);const s=JSON.stringify(p);for(const forbidden of ['private','name','receivedAt','planner','bookings','url','change'])assert(!s.includes(forbidden));
});
test('only complete official S-rank events enter public share; rank ranges and dates validated',()=>{
 assert.equal(C.maskFor('A1〜S2'),3);assert.equal(C.maskFor('S3'),4);assert.equal(C.maskFor('S3〜S1'),0);assert.equal(C.maskFor('S'),0);
 const s=state();s.events[id].url='https://example.com/'+id;assert.equal(C.project(s.events).count,0);
 const s2=state();s2.events[id].endTime='';assert.equal(C.project(s2.events).count,0);
 const s3=state();s3.events[id].receivedAt=Date.parse('2026-12-30T00:00+09:00');assert.equal(C.project(s3.events).events[id].knownBeforeStart,false);
});
test('public parser rejects unknown child fields, malformed or mismatched records',()=>{
 const p=C.build(state(),123);assert.throws(()=>C.parse({...p,private:'secret'}));assert.throws(()=>C.parse({...p,count:2}));assert.throws(()=>C.parse({...p,events:{[id]:{...p.events[id],note:'private'}}}));
 assert.throws(()=>C.parse({...p,events:{bad:p.events[id]}}));assert.equal(C.parse({schema:1,sourceRevision:1,publishedAt:123,count:0}).count,0);
});
test('explicit first share then automatic incremental publication, stale and same-revision conflicts rejected',async()=>{
 let current=null,writes=0;const db={serverTimestamp:()=>123,get:async()=>({val:()=>current}),runTransaction:async(_,fn)=>{const v=fn(current);if(v===undefined)return {committed:false};current=v;writes++;return {committed:true}}};
 const publish=(s,allowCreate=false)=>S.publish({db,ref:'public',state:s,allowCreate});
 assert.equal((await publish(state())).status,'not-started');assert.equal(writes,0);
 assert.equal((await publish(state(),true)).status,'published');assert.equal(writes,1);
 assert.equal((await publish(state())).status,'unchanged');assert.equal(writes,1);
 const conflicting=state();conflicting.events[id].difficulty=6;assert.equal((await publish(conflicting)).status,'conflict');assert.equal(writes,1);
 const update=state(2);update.events[id].difficulty=9;assert.equal((await publish(update)).status,'published');assert.equal(current.events[id].difficulty,9);assert.equal((await publish(state())).status,'stale');assert.equal(writes,2);
 const cleared=state(3);cleared.events={};await publish(cleared);assert.equal(current.count,0);assert.equal(writes,3);
});
test('superseded private snapshot cannot publish',async()=>{
 let called=false;const db={serverTimestamp:()=>123,get:async()=>({val:()=>null}),runTransaction:async()=>{called=true;return {committed:true}}};
 assert.equal((await S.publish({db,ref:'public',state:state(),allowCreate:true,isCurrent:()=>false})).status,'superseded');assert.equal(called,false);
});
