/* Public snapshot publishing is a separate transaction; failure never rolls back private saves. */
(function(root){
'use strict';
const C=root.PublicEventCatalog||(typeof require==='function'?require('./public-event-catalog.js'):null);
async function publish({db,ref,state,allowCreate=false,isCurrent=()=>true}){
 const next=C.build(state,db.serverTimestamp());
 const initial=await db.get(ref);
 if(!isCurrent())return {status:'superseded'};
 const observed=initial.val();let status=C.compare(observed,next,allowCreate);
 if(status!=='write')return {status,count:next.count};
 const result=await db.runTransaction(ref,current=>{
  if(!isCurrent()){status='superseded';return;}
  // Firebase may invoke the first transaction callback with a provisional null
  // even after a successful server read. Only proceed if creation was explicitly
  // requested or the shared path was just observed to exist. The server rules
  // and transaction's compare-and-retry protect against later revisions.
  status=C.compare(current,next,allowCreate||observed!==null);if(status!=='write')return;
  // Never write from a stale private snapshot. Rules also enforce increasing revision.
  return next;
 },{applyLocally:false});
 return {status:result.committed?'published':status==='write'?'conflict':status,count:next.count};
}
const api={publish};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PublicEventSync=api;
})(globalThis);
