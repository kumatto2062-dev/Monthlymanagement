const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),assert=require('node:assert/strict');
const blank={planner:{base:{date:"2027-01-01",rank:"S2",sum:0,left:6,pass:0},entries:{"2027-01-02":{plan:2,note:"private fixture"}}},bookings:[],events:{}};
let saved=JSON.stringify(blank),publicData=null,writes=0,publicWrites=0;
const fixture=(name,start="2027-01-05",end="2027-01-11",type="ランキング",rank="S1～S3")=>({name,rank,type,startDate:start,endDate:end,source:"ocr",confirmed:true});
const official=(name,start,end,type,id)=>({name,rank:"S1～S3",type,startTime:start+"T19:00+09:00",endTime:end+"T23:59+09:00",startDate:start,difficulty:4,url:"https://www.iriam.app/eventportal/events/"+id});
const html=fs.readFileSync("index.html","utf8").replace(/<script src="https:\/\/cdn.jsdelivr.net[^"]+"><\/script>/,'').replace('const [app,auth,db]=await Promise.all(["app","auth","database"].map(name=>import(cdn+"firebase-"+name+".js")));','const {app,auth,db}=window.fixtureFirebase;').replace('<script src="ocr-sync.js"></script>','<script src="ocr-sync.js"></script><script src="mock.js"></script>').replace(/function checkBorders\(\)\{[\s\S]*?\n      \}/,'function checkBorders(){}');
const mock=`
const snap=v=>({val:()=>v,exists:()=>v!==null}),get=async path=>snap(await (await fetch("/state?path="+encodeURIComponent(path))).json());
window.fixtureFirebase={
 app:{getApps:()=>[{}],initializeApp:()=>({})},
 auth:{getAuth:()=>({authStateReady:async()=>{},currentUser:{uid:"fake-owner",email:"fake@example.test"}}),onAuthStateChanged:()=>()=>{}},
 db:{getDatabase:()=>({}),ref:(_,p)=>p,get,
 onValue:(path,cb)=>{let last="";const tick=async()=>{const s=path===".info/connected"?snap(true):await get(path),v=JSON.stringify(s.val());if(v!==last){last=v;cb(s)}};let timer=setInterval(tick,180);tick();return ()=>clearInterval(timer)},
 runTransaction:async(path,update)=>{const previous=await get(path),v=update(previous.val());if(v===undefined)return {committed:false,snapshot:previous};await fetch("/state?path="+encodeURIComponent(path),{method:"POST",body:JSON.stringify(v)});return {committed:true,snapshot:snap(v)}}
 }
};
`;
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,"http://localhost");if(u.pathname==="/state"){
 const pub=u.searchParams.get("path")==="publicEventCatalogV1";
 res.setHeader("content-type","application/json");
 if(req.method==="POST"){let b="";for await(const c of req)b+=c;if(pub){publicData=JSON.parse(b);publicWrites++}else{saved=JSON.parse(b);writes++}res.end("{}");return}
 res.end(JSON.stringify(pub?publicData:saved));return}
 if(u.pathname==="/mock.js"){res.setHeader("content-type","application/javascript");res.end(mock);return}
 if(u.pathname==="/"){res.setHeader("content-type","text/html");res.end(html);return}
 if(["/ocr-sync.js","/public-event-catalog.js","/public-event-sync.js","/rank-progress.js"].includes(u.pathname)){res.setHeader("content-type","application/javascript");res.end(fs.readFileSync("."+u.pathname));return}
 res.statusCode=404;res.end();
});
(async()=>{await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port,c=(await import(process.env.CHROMIUM_PACKAGE||'@sparticuz/chromium')).default;
const br=await chromium.launch({executablePath:await c.executablePath(),headless:true,args:c.args});
const errors=[];try{
 const pc=await br.newContext({viewport:{width:1280,height:900}}),mobile=await br.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const entries={"2027-01/S1～S3":[fixture("IRIAM×???"),fixture("画像だけの別イベント","2027-01-12","2027-01-18"),fixture("未発表の別週","2027-01-19","2027-01-25")],"2026-12/S1～S3":[fixture("12月分","2026-12-01","2026-12-07")]};
 await pc.addInitScript(entries=>{if(!localStorage.getItem("seeded")){for(const [k,rows] of Object.entries(entries)){localStorage.setItem("iriam-event-collector:draft:v0.2/"+k,JSON.stringify({rows,unparsed:[],source:"ocr",ocrText:"ORIGINAL TEXT",raw:"ORIGINAL TEXT",month:k.slice(0,7),group:k.slice(8),filter:"all"}));}localStorage.setItem("iriam-event-collector:draft:v0.2/active","2027-01/S1～S3");localStorage.setItem("seeded","1");}},entries);
 for(const ctx of [pc,mobile])await ctx.route("**/*",route=>route.request().url().startsWith(url)?route.continue():route.abort());
 const p=await pc.newPage(),m=await mobile.newPage();
 for(const pg of [p,m]){pg.on("pageerror",e=>{errors.push(e.message);console.log("PAGEERROR",e.message)});pg.on("dialog",d=>d.accept());await pg.goto(url);await pg.waitForFunction(()=>document.querySelector("#syncLabel").textContent==="同期済み");}
 await p.evaluate(()=>document.querySelector("#cloudDetails").open=true);await p.locator("#ocrSyncNow").click();
 await p.waitForFunction(()=>document.querySelector("#ocrSyncStatus").textContent.includes("4件 同期済み"));
 await m.waitForFunction(()=>document.querySelector("#ocrSyncStatus").textContent.includes("4件 同期済み"));
 assert.equal(JSON.parse(saved).ocrSyncV1.scopes["2026-12/S1～S3"].length,1);assert.equal(JSON.parse(saved).planner.entries["2027-01-02"].note,"private fixture");assert(!saved.includes("ORIGINAL TEXT"));assert.equal(publicWrites,0);
 await m.waitForFunction(()=>collectMonthEvents().some(x=>x.row.name==="IRIAM×???"));
 // Real official ingestion, not a fabricated replacement row.
 const officialRows=[official("正式コラボイベント","2027-01-05","2027-01-11","ランキング","10000000-0000-0000-0000-000000000001"),official("正式企画イベント","2027-01-12","2027-01-18","ランキング","10000000-0000-0000-0000-000000000002")];
 await p.evaluate(async data=>{await receive.official(data,{keepScope:true})},officialRows);
 await m.waitForFunction(()=>collectMonthEvents().some(x=>x.row.name==="正式コラボイベント"));
 assert(await m.evaluate(()=>collectMonthEvents().some(x=>x.row.name==="IRIAM×???")));
 await m.evaluate(()=>{setView("import");document.querySelector("#review85").open=true;document.querySelector("#filter84").value="all";render84()});
 await m.locator("#ocrWeekSelect").selectOption("2027-01-05");
 await m.locator("#ocrWeekComplete").click();
 await m.waitForFunction(()=>!collectMonthEvents().some(x=>x.row.name==="IRIAM×???"));
 await p.waitForFunction(()=>!collectMonthEvents().some(x=>x.row.name==="IRIAM×???"));
 assert(await m.evaluate(()=>collectMonthEvents().some(x=>x.row.name==="画像だけの別イベント")));
 assert(await m.evaluate(()=>collectMonthEvents().some(x=>x.row.name==="未発表の別週")));
 await m.locator("#ocrWeekSelect").selectOption("2027-01-12");
 await m.locator("#ocrWeekComplete").click();
 await m.waitForFunction(()=>!collectMonthEvents().some(x=>x.row.name==="画像だけの別イベント"));
 await p.waitForFunction(()=>!collectMonthEvents().some(x=>x.row.name==="画像だけの別イベント"));
 await m.evaluate(()=>{document.querySelector("#ocrRestoreList details").open=true});
 await m.locator("#ocrRestoreList p").filter({hasText:"画像だけの別イベント"}).getByRole("button",{name:"復元"}).click();
 await p.waitForFunction(()=>collectMonthEvents().some(x=>x.row.name==="画像だけの別イベント"));
 await m.locator("#ocrWeekSelect").selectOption("2027-01-05");
 await m.locator("#ocrWeekComplete").click();
 await m.waitForFunction(()=>collectMonthEvents().some(x=>x.row.name==="IRIAM×???"));
 await m.locator("#ocrWeekComplete").click();
 await m.waitForFunction(()=>!collectMonthEvents().some(x=>x.row.name==="IRIAM×???"));
 // Unannounced week cannot be marked accidentally.
 await m.locator("#ocrWeekSelect").selectOption("2027-01-19");
 assert(await m.locator("#ocrWeekComplete").isDisabled());
 // Add new event and confirm auto sync to both devices without touching old scope.
 await p.evaluate(row=>{rows.push(row);saveDraft();render()},fixture("追加イベント","2027-01-26","2027-02-01"));
 await m.waitForFunction(()=>collectMonthEvents().some(x=>x.row.name==="追加イベント"));
 await m.reload();await m.waitForFunction(()=>collectMonthEvents().some(x=>x.row.name==="追加イベント"));
 assert.equal(JSON.parse(saved).ocrSyncV1.scopes["2026-12/S1～S3"].length,1);
 assert.equal(JSON.parse(saved).events["10000000-0000-0000-0000-000000000001"].name,"正式コラボイベント");
 assert.equal(publicWrites,0);assert.deepEqual(errors,[]);
 // A completed week removes all unmatched image rows, regardless of name, but preserves bookings and unknown dates.
 assert(await p.evaluate(()=>{const placeholder=rows.find(r=>r.name==="IRIAM×???");const competing={...placeholder,name:"同期間の別イベント"};const hidden=ocrDisposition(competing,activeGroup).hidden;return hidden&&!ocrDisposition({...competing,startDate:""},activeGroup).hidden}));
 assert(await p.evaluate(()=>{const placeholder=rows.find(r=>r.name==="IRIAM×???");cloudState.bookings.push({key:eventKey(placeholder),name:placeholder.name,startDate:placeholder.startDate,endDate:placeholder.endDate});const visible=!ocrDisposition(placeholder,activeGroup).hidden;cloudState.bookings.pop();return visible}));
 // Delete one newly entered row and ensure only that row is synced away.
 await p.evaluate(()=>{rows=rows.filter(r=>r.name!=="追加イベント");saveDraft();render()});
 await m.waitForFunction(()=>!collectMonthEvents().some(x=>x.row.name==="追加イベント"));
 assert.equal(JSON.parse(saved).ocrSyncV1.scopes["2026-12/S1～S3"].length,1);
 assert.deepEqual(errors,[]);
 console.log("PASS: PC 4 rows (2 months) -> mobile, official import, completed-week automatic cleanup, unmarked week preserved, reopen and individual restore, new row auto sync and reload, planner and public catalog unchanged", {writes});
 }finally{await br.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exit(1)});
