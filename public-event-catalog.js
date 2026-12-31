/* Public event metadata only. No names, private schedule, notes, bookings, account data,
 * raw import times, drafts or arbitrary text are ever copied into the public database. */
(function(root){
'use strict';
const PATH='publicEventCatalogV1',MAX=5000;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const RANKS=['D','C1','C2','C3','C4','C5','B1','B2','B3','A1','A2','A3','S1','S2','S3'];
const TYPE={ランキング:'ranking',達成:'achievement',複合:'mixed'};
const fields=['start','end','mask','type','difficulty','knownBeforeStart'];
const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const dayOfTime=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\+09:00$/.test(s)&&date(s.slice(0,10))?s.slice(0,10):'';
const jstDay=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(n));
function maskFor(rank){
 const parts=String(rank||'').normalize('NFKC').replace(/\s+/g,'').toUpperCase().split(/[~〜～ー–—-]/);
 if(parts.length>2)return 0;const a=RANKS.indexOf(parts[0]),b=RANKS.indexOf(parts[1]||parts[0]);if(a<0||b<a)return 0;
 let mask=0;for(let i=0;i<3;i++){const n=RANKS.indexOf('S'+(i+1));if(n>=a&&n<=b)mask|=1<<i}return mask;
}
function project(events){
 const out={};let skipped=0;
 for(const [key,e] of Object.entries(events||{}).sort(([a],[b])=>a.localeCompare(b))){
  if(!e||typeof e!=='object'||!UUID.test(key)||e.eventId!==key){skipped++;continue;}
  let u;try{u=new URL(e.url)}catch{skipped++;continue;}
  const path=u.pathname.match(/^\/eventportal\/events\/([a-f0-9-]+)(?:\/lite)?\/?$/i);
  if(u.origin!=='https://www.iriam.app'||!path||path[1].toLowerCase()!==key){skipped++;continue;}
  const start=dayOfTime(e.startTime)||(date(e.startDate)?e.startDate:''),end=dayOfTime(e.endTime),mask=maskFor(e.rank);
  if(!start||!end||end<start||!mask||Date.parse(end)-Date.parse(start)>366*86400000){skipped++;continue;}
  const difficulty=Number.isInteger(e.difficulty)&&e.difficulty>=1&&e.difficulty<=10?e.difficulty:0;
  // Coarse flag only: was the latest official metadata obtained before its start day?
  // Do not expose receipt timestamp, personal notes or names.
  const received=Number.isSafeInteger(e.receivedAt)&&e.receivedAt>0&&e.receivedAt<=Date.now()+300000;
  out[key]={start,end,mask,type:Object.hasOwn(TYPE,e.type)?TYPE[e.type]:'unknown',difficulty,knownBeforeStart:!!(received&&jstDay(e.receivedAt)<start)};
 }
 if(Object.keys(out).length>MAX)throw Error('共有する公式イベントが上限を超えています。');
 return {events:out,skipped,count:Object.keys(out).length};
}
function canonical(events){return JSON.stringify(Object.fromEntries(Object.entries(events||{}).sort(([a],[b])=>a.localeCompare(b)).map(([id,e])=>[id,Object.fromEntries(fields.map(k=>[k,e[k]]))])))}
function revision(state){const n=state?.eventCatalogRevision;return Number.isSafeInteger(n)&&n>=0?n:0}
function build(state,timestamp){
 const p=project(state.events);return {schema:1,sourceRevision:revision(state),publishedAt:timestamp,count:p.count,events:p.events};
}
function parse(raw){
 if(raw==null)return null;
 if(typeof raw!=='object'||Array.isArray(raw)||raw.schema!==1||!Number.isSafeInteger(raw.sourceRevision)||raw.sourceRevision<0||!Number.isSafeInteger(raw.publishedAt)||raw.publishedAt<0||!Number.isSafeInteger(raw.count)||raw.count<0||raw.count>MAX||Object.keys(raw).some(k=>!['schema','sourceRevision','publishedAt','count','events'].includes(k)))throw Error('公開イベントデータ形式が不正です。');
 const events=raw.events??{};
 if(typeof events!=='object'||Array.isArray(events)||Object.keys(events).length!==raw.count)throw Error('公開イベント件数が一致しません。');
 for(const [id,e] of Object.entries(events)){
  if(!UUID.test(id)||!e||typeof e!=='object'||Array.isArray(e)||Object.keys(e).length!==fields.length||Object.keys(e).some(k=>!fields.includes(k))||!date(e.start)||!date(e.end)||e.start>e.end||Date.parse(e.end)-Date.parse(e.start)>366*86400000||!Number.isInteger(e.mask)||e.mask<1||e.mask>7||!['ranking','achievement','mixed','unknown'].includes(e.type)||!Number.isInteger(e.difficulty)||e.difficulty<0||e.difficulty>10||typeof e.knownBeforeStart!=='boolean')throw Error('公開イベントの項目が不正です。');
 }
 return {...raw,events:Object.fromEntries(Object.entries(events).sort(([a],[b])=>a.localeCompare(b)))};
}
function compare(current,next,allowCreate){
 if(current==null)return allowCreate?'write':'not-started';
 const old=parse(current);
 if(old.sourceRevision>next.sourceRevision)return 'stale';
 if(old.sourceRevision===next.sourceRevision)return canonical(old.events)===canonical(next.events)?'unchanged':'conflict';
 return 'write';
}
function forRank(mask,rank){const bit={'S1':1,'S2':2,'S3':4}[rank];return !!(bit&&(mask&bit))}
const api={PATH,MAX,project,parse,canonical,revision,build,compare,forRank,maskFor,date};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PublicEventCatalog=api;
})(globalThis);
