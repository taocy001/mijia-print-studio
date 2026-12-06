/* Exercise the real picker, full-size output and an isolated simulated print queue. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'liuying-deck-check-'));
 const server=spawn(process.env.TEST_PYTHON||path.join(root,'build/venv/bin/python'),['-u','-c',[
  'import asyncio,sys','from pathlib import Path','from aiohttp import web','from web.serve import Studio,app',
  'async def run():',' s=Studio(Path(sys.argv[1]),simulate=True)',' runner=web.AppRunner(app(s));await runner.setup()',
  ' site=web.TCPSite(runner,"127.0.0.1",0);await site.start()',' print(site._server.sockets[0].getsockname()[1],flush=True)',
  ' await asyncio.Event().wait()','asyncio.run(run())'].join('\n'),dir],{cwd:root,stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  const [line]=await once(server.stdout,'data');const port=Number(String(line).trim());assert.ok(port);
  browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL||undefined});
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:'+port);await page.waitForFunction(()=>window.PlayCards&&detectedPaper()===5012);
  await page.evaluate(()=>{state.mode='card';PlayCards.openCatalog()});await page.click('[data-play-kind="deck"]');
  const scope=k=>page.click('[data-deck-scope="'+k+'"]');
  const commit=()=>page.click('#deckDone');
  const reopen=()=>page.click('#playPageLabel');
  async function chooseBook(id){await page.click('#deckBrowse');await page.click('[data-deck-book="'+id+'"]');}
  const chooseFace=(index)=>page.click('[data-deck-face="'+index+'"]');
  const view=()=>page.evaluate(async()=>{
   const plan=PlayCards.plan(),slots=plan.pages[0].items;await DeckPrint.ready(slots);
   const finished=compose(),image=physical(finished),c=image.getContext('2d');
   if(finished.width!==1181||finished.height!==1748||image.width!==1216||image.height!==1824)throw Error('incorrect sheet geometry');
   const page=finished.getContext('2d'),left=17,top=38;
   const pixel=(ctx,x,y)=>Array.from(ctx.getImageData(x,y,1,1).data).join();
   // Both ends and the center perforation must survive placement in the wire image.
   for(const y of [0,top-1,top,911,912,1785,1786,1823])for(const x of [0,16,17,610,1197,1198,1215]){
    const insideX=Math.min(1180,Math.max(0,x-left)),insideY=Math.min(1747,Math.max(0,y-top));
    if(pixel(c,x,y)!==pixel(page,insideX,insideY))throw Error('trimmed content or extended edge shifted');
   }
   for(const s of slots){
    const ref=new Image();ref.src=s.item.src;await ref.decode();
    const probe=document.createElement('canvas');probe.width=s.w;probe.height=s.h;
    const t=probe.getContext('2d');t.translate(s.w,0);t.rotate(Math.PI/2);t.drawImage(ref,0,0,s.h,s.w);
    for(const [x,y] of [[0,0],[s.w-1,s.h-1],[s.w/2,s.h/2]])if(pixel(c,left+s.x+x,top+s.y+y)!==pixel(t,x,y))throw Error('wrong panel artwork or placement');
    // Locate pixels painted by the ivory label backgrounds on the final sheet.
    const printed=c.getImageData(left+s.x,top+s.y,s.w,s.h).data,art=t.getImageData(0,0,s.w,s.h).data;
    const inset=[Infinity,Infinity,Infinity,Infinity];
    for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++){
     const i=(y*s.w+x)*4;
     if(printed[i]!==255||printed[i+1]!==244||printed[i+2]!==219)continue;
     if(Math.max(255-art[i],Math.abs(244-art[i+1]),Math.abs(219-art[i+2]))<16)continue;
     inset[0]=Math.min(inset[0],x);inset[1]=Math.min(inset[1],y);
     inset[2]=Math.min(inset[2],s.w-1-x);inset[3]=Math.min(inset[3],s.h-1-y);
    }
    // A 2 mm trim on any edge must still leave about 3 mm of illustration.
    const pxPerMm=300/25.4;
    if(!inset.every(n=>Math.abs(n/pxPerMm-5)<.2&&n/pxPerMm-2>2.8))throw Error('corner trim clearance: '+inset);
   }
   return {cards:plan.totalCards,pages:plan.pages.length,first:slots.map(s=>s.item.deck+':'+s.item.index),
    lower:Array.from(c.getImageData(604,1370,1,1).data),catalog:Object.keys(DeckCatalog).length};
  });
  const single=await view();assert.equal(single.catalog,10);assert.equal(single.cards,1);assert.equal(single.pages,1);assert.deepEqual(single.lower,[255,255,255,255]);
  assert.equal(await page.locator('#deckGrid [data-deck-face]').count(),54);
  await page.click('#deckLarger');assert.equal(await page.locator('#deckGrid').evaluate(g=>g.style.getPropertyValue('--gallery-columns')),'2');
  await page.click('#deckSmaller');
  const touch=await page.context().newCDPSession(page);
  const gridBox=await page.locator('#deckGrid').boundingBox(),cx=gridBox.x+gridBox.width/2,cy=gridBox.y+60;
  const fingers=gap=>[{x:cx-gap,y:cy,id:1},{x:cx+gap,y:cy,id:2}];
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers(22)});
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:fingers(65)});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await page.locator('#deckGrid').evaluate(g=>g.style.getPropertyValue('--gallery-columns')),'1');
  assert.equal(await page.locator('#deckGrid [aria-pressed=true]').getAttribute('data-deck-face'),'0');
  await page.click('#deckSmaller');await page.click('#deckSmaller');
  await page.click('[data-deck-rank="13"]');assert.equal(await page.locator('#deckGrid [data-deck-face]').count(),2);
  await chooseFace(53);await page.click('#deckCancel');assert.deepEqual((await view()).first,single.first);await reopen();
  await scope('pair');await chooseBook('verse');await page.click('[data-deck-rank="6"]');await chooseFace(26);
  await page.click('[data-deck-slot="lower"]');await chooseBook('compute');await page.click('[data-deck-rank="13"]');await chooseFace(53);
  await commit();const pair=await view();assert.equal(pair.pages,1);assert.deepEqual(pair.first,['verse:26','compute:53']);
  await reopen();await page.click('[data-deck-slot="lower"]');await page.click('[data-deck-rank="12"]');await chooseFace(48);
  await commit();assert.deepEqual((await view()).first,['verse:26','compute:48']);
  await reopen();await page.click('[data-deck-slot="lower"]');await chooseBook('verse');await chooseFace(26);
  await commit();assert.deepEqual((await view()).first,['verse:26','verse:26']);
  await reopen();await scope('rank');assert.equal(await page.locator('[data-deck-group]').count(),14);await page.click('[data-deck-group="6"]');
  await commit();let plan=await view();assert.equal(plan.cards,4);assert.equal(plan.pages,2);
  await reopen();await page.click('[data-deck-group="13"]');await commit();plan=await view();assert.equal(plan.cards,2);assert.equal(plan.pages,1);
  await reopen();await scope('deck');assert.equal(await page.locator('[data-deck-book]').count(),10);await page.click('[data-deck-book="court"]');await commit();
  await page.click('#printBtn');await page.waitForFunction(()=>sheetKind==='confirm'&&pendingPrint?.pages.length===27,null,{timeout:120000});
  assert.equal(await page.locator('.print-pages figure').count(),27);
  const dimensions=await page.evaluate(async()=>{
   const page=pendingPrint.pages[0];
   async function size(src){const im=new Image();im.src=src;await im.decode();return [im.width,im.height];}
   return [await size('data:image/jpeg;base64,'+page.base64),await size(page.preview),await size(await ImageExport.jpeg(page))];
  });
  assert.deepEqual(dimensions,[[1216,1824],[1181,1748],[1181,1748]]);
  const info=await page.evaluate(()=>({total:pendingPrint.pages.reduce((n,p)=>n+p.copies,0),last:pendingPrint.pages.at(-1).title,media:pendingPrint.pages.every(p=>p.media===5014)}));
  assert.equal(info.total,27);assert.ok(info.media);assert.match(info.last,/小王.*大王/);
  await page.click('#confirmSend');await page.waitForFunction(()=>sheetKind!=='confirm',null,{timeout:60000});
  const jobs=JSON.parse(fs.readFileSync(path.join(dir,'jobs.json'))),job=jobs.at(-1);assert.equal(job.pages.length,27);
  assert.equal(new Set(job.pages.map(p=>p.file)).size,27);assert.deepEqual(errors,[]);
  // A photo-free card draft must keep reading native state after a cold start.
  const restored=await browser.newPage();
  restored.on('pageerror',e=>errors.push(String(e)));
  await restored.route('**/session.js',route=>route.fulfill({contentType:'text/javascript',body:''}));
  await restored.route('**/extras.js',async route=>{
   await new Promise(resolve=>setTimeout(resolve,250));
   await route.continue();
  });
  await restored.addInitScript(()=>{
   localStorage.setItem('liuying-draft',JSON.stringify({mode:'card',playCardKind:'deck',media:5014,photos:[]}));
   window.fixture={permission:true,busy:true,device:{},history:[]};
   window.Studio={state:()=>JSON.stringify(fixture),sharingState:()=>'{}',printBatch:()=>{throw Error('Unexpected print')}};
  });
  await restored.goto('http://127.0.0.1:'+port);
  await restored.click('#printBtn');
  await restored.waitForSelector('#connectBeforePrint:disabled');
  await restored.evaluate(()=>Object.assign(fixture,{busy:false,device:{connected:true,media:5012,checkedAt:Date.now(),ribbon:0}}));
  await restored.waitForSelector('#confirmSupply:visible');
  assert.ok(await restored.locator('#confirmSend').isDisabled());
  assert.ok(await restored.locator('#connectBeforePrint').isEnabled());
  await restored.evaluate(()=>{fixture.device.ribbon=12});
  await restored.waitForSelector('#confirmSend:enabled');
  assert.ok(await restored.locator('#confirmSupply').isHidden());
  assert.ok(await restored.locator('#connectBeforePrint').isHidden());
  assert.deepEqual(errors,[]);
  console.log('PASS restored card preview follows native detection, empty ribbon and replacement without reopening.');
  console.log('PASS ten collections, blank lower half, cross-deck and identical pairs, four suits, both jokers, full 27-sheet submission.');
 }finally{await browser?.close();server.kill();await once(server,'exit').catch(()=>{});fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
