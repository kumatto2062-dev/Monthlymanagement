const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {ref,get,set,runTransaction,serverTimestamp}=require('firebase/database');
const C=require('../public-event-catalog.js'),S=require('../public-event-sync.js'),assert=require('node:assert/strict');
(async()=>{
 console.log('init test env');const env=await initializeTestEnvironment({projectId:'demo-eventlink',database:{host:'127.0.0.1',port:9019,rules:JSON.stringify({rules:{'.read':false,'.write':false,eventPlannerV06:{'$uid':{'.read':'auth != null && auth.uid === $uid','.write':'auth != null && auth.uid === $uid'}},borderNote:{records:{'.read':true}},...JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'../public-event-rules-fragment.json'),'utf8').replace('REPLACE_WITH_VERIFIED_OWNER_UID','test-owner'))}})}});
 console.log('initialized');try{
 const owner=env.authenticatedContext('test-owner').database(),other=env.authenticatedContext('other').database(),anon=env.unauthenticatedContext().database();
 const id='12345678-1234-1234-1234-123456789abc',event={eventId:id,url:'https://www.iriam.app/eventportal/events/'+id,name:'NOT_PUBLIC',rank:'S1〜S3',startDate:'2026-12-29',endTime:'2027-01-04T23:59+09:00',difficulty:7,type:'ランキング',receivedAt:Date.parse('2026-12-20T00:00+09:00')};
 const privateData={planner:{note:'SECRET'},bookings:[{name:'PRIVATE'}],events:{[id]:event},eventCatalogRevision:1};
 console.log('set private');await assertSucceeds(set(ref(owner,'eventPlannerV06/test-owner'),JSON.stringify(privateData)));
 console.log('anon private denied');await assertFails(get(ref(anon,'eventPlannerV06/test-owner')));console.log('other private denied');await assertFails(get(ref(other,'eventPlannerV06/test-owner')));console.log('root denied');await assertFails(get(ref(anon,'/')));
 const adapter={get,runTransaction,serverTimestamp};
 console.log('publish');const first=await S.publish({db:adapter,ref:ref(owner,C.PATH),state:privateData,allowCreate:true});assert.equal(first.status,'published');
 const got=(await assertSucceeds(get(ref(anon,C.PATH)))).val();assert.equal(C.parse(got).count,1);assert(!JSON.stringify(got).includes('SECRET'));assert(!JSON.stringify(got).includes('PRIVATE'));assert(!JSON.stringify(got).includes('NOT_PUBLIC'));
 const next={...C.build({...privateData,eventCatalogRevision:2},serverTimestamp())};
 await assertFails(set(ref(other,C.PATH),next));await assertFails(set(ref(anon,C.PATH),next));
 await assertFails(set(ref(owner,C.PATH),{...next,sourceRevision:1}));await assertFails(set(ref(owner,C.PATH),{...next,privateNotes:'secret'}));await assertFails(set(ref(owner,C.PATH),{...next,events:{[id]:{...next.events[id],name:'private'}}}));
 await assertFails(set(ref(owner,C.PATH),{...next,events:{badid:next.events[id]}}));await assertFails(set(ref(owner,C.PATH),null));
 const update=await S.publish({db:adapter,ref:ref(owner,C.PATH),state:{...privateData,eventCatalogRevision:2,events:{}},allowCreate:false});assert.equal(update.status,'published');assert.equal(C.parse((await get(ref(anon,C.PATH))).val()).count,0);
 assert.equal((await S.publish({db:adapter,ref:ref(owner,C.PATH),state:privateData,allowCreate:false})).status,'stale');
 console.log('RULES EMULATOR PASS: owner writes, public catalog reads, denied private/anon/nonowner writes, rejected unknown fields and stale revision, empty catalog valid, real transactions.');
 }finally{await env.cleanup();}
})().catch(e=>{console.error(e);process.exit(1)});
