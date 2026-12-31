const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const html=fs.readFileSync("index.html","utf8").replace(/<script src="https:\/\/cdn.jsdelivr.net[^"]+"><\/script>/,'').replace('      connect06();','      /* mock-only: no login, no production DB access */').replace(/function checkBorders\(\)\{[\s\S]*?\n      \}/,'function checkBorders(){}');
const server=http.createServer((req,res)=>{
 const p=new URL(req.url,"http://localhost").pathname;
 if(p==="/"){res.setHeader("content-type","text/html");res.end(html);return;}
 if(["/ocr-sync.js","/public-event-catalog.js","/public-event-sync.js","/rank-progress.js"].includes(p)){res.setHeader("content-type","application/javascript");res.end(fs.readFileSync("."+p));return;}
 res.statusCode=404;res.end();
});
(async()=>{await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port,c=(await import(process.env.CHROMIUM_PACKAGE||'@sparticuz/chromium')).default;
const br=await chromium.launch({executablePath:await c.executablePath(),headless:true,args:c.args});
try{
 const page=await br.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>r.request().url().startsWith(url)?r.continue():r.abort());
 await page.clock.setFixedTime(new Date("2026-12-31T21:00:00Z"));
 await page.addInitScript(()=>{if(!localStorage.getItem("iriam-rank-planner-v1")){localStorage.setItem("iriam-rank-planner-v1",JSON.stringify({base:{date:"2027-01-01",rank:"S2",sum:8,left:3,pass:2},entries:{"2027-01-01":{plan:2,note:"配信計画のサンプル"}}}));}});
 await page.goto(url);await page.locator("#rankStats .rank-progress-number").first().waitFor();
 const numbers=async selector=>page.locator(selector+" .rank-progress-number").allTextContents();
 assert.deepEqual(await numbers("#rankStats"),["4","10"]);
 const daily=(kind)=>page.locator('#month-grid .rankCell.current .daily-goal-chip[data-kind="'+kind+'"] strong');
 assert.equal(await daily("keep").innerText(),"2pt");assert.equal(await daily("up").innerText(),"8pt");
 assert.match(await page.locator("#rankStats .rank-progress-after").innerText(),/あと2pt.*あと8pt/);
 if(process.env.PREVIEW_DIR)await page.locator("#rankStats").screenshot({path:process.env.PREVIEW_DIR+"/rank-summary.png"});
 await page.evaluate(()=>editRank("2027-01-01"));assert.deepEqual(await numbers("#projection"),["2","8"]);
 await page.locator("#planned").selectOption("4");assert.deepEqual(await numbers("#projection"),["6"]);assert.equal(await page.locator("#projection .rank-progress-card[data-kind=keep] .rank-progress-reached").innerText(),"到達見込");
 await page.locator("#actual").selectOption("0");assert.deepEqual(await numbers("#projection"),["4","10"]);
 await page.locator("#actual").selectOption("4");assert.equal(await page.locator("#projection .rank-progress-card[data-kind=keep] .rank-progress-reached").innerText(),"到達");
 if(process.env.PREVIEW_DIR)await page.locator("#projection").screenshot({path:process.env.PREVIEW_DIR+"/rank-editor.png"});
 await page.locator("#saveDay").click();await page.locator("#editor").waitFor({state:"hidden"});
 assert.equal(await page.locator("#rankStats .rank-progress-card[data-kind=keep] .rank-progress-reached").innerText(),"到達");
 assert.deepEqual(await numbers("#rankStats"),["6"]);
 assert.equal(await daily("keep").innerText(),"✓");assert.equal(await daily("up").innerText(),"6pt");
 await page.locator('[data-mode="table"]').click();assert(await page.locator("#rankStats").isVisible());
 assert.equal(await page.locator("#planTable .rank-day").first().locator(".daily-goal-chip[data-kind=keep] strong").innerText(),"到達");
 assert.equal(await page.locator("#planTable .rank-day").first().locator(".daily-goal-chip[data-kind=up] strong").innerText(),"あと6pt");
 await page.locator("#previewRank86").click();assert.equal(await page.locator("#rankShareBody86 .rank-progress-panel,#rankShareBody86 .daily-goals").count(),0);await page.locator("#closeRank86").click();
 await page.locator('[data-mode="public"]').click();assert(!(await page.locator("#rankStats").isVisible()));assert.equal(await page.locator("#month-grid .rank-progress-panel,#month-grid .daily-goals").count(),0);
 await page.locator('[data-mode="calendar"]').click();
 await page.evaluate(()=>{planner.base.rank="S3";refreshMonthView()});
 assert.equal(await page.locator("#rankStats .rank-progress-card[data-kind=up]").count(),0);
 assert.match(await page.locator("#rankStats .rank-progress-top").innerText(),/最高ランク S3/);
 assert.equal(await page.locator("#month-grid .rankCell.current .daily-goal-chip[data-kind=up]").count(),0);
 for(const width of [320,360,390,768,1280]){
   await page.setViewportSize({width,height:844});
   const fit=await page.locator("#rankStats").evaluate(el=>el.scrollWidth<=el.clientWidth+1);
   assert(fit,"summary overflow at "+width);
   const badgesFit=await page.locator("#month-grid .daily-goal-chip").evaluateAll(els=>els.every(el=>el.scrollWidth<=el.clientWidth+1));
   assert(badgesFit,"calendar badge overflow at "+width);
 }
 assert.deepEqual(errors,[]);
 console.log("PASS: rank goal cards, daily calendar/list badges, live editor, actual 0 override, save, S3, shared/public untouched, 320–1280px, no page errors");
 }finally{await br.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exit(1)});
