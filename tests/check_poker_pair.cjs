/* One full-bleed two-panel sheet per design, using the real editor and print preview. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
 const browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL||undefined});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const uri=new URL(route.request().url()).pathname;
   if(uri==='/api/state')return route.fulfill({json:{permission:true,device:{media:5012,connected:true,checkedAt:Date.now()},history:[]}});
   if(route.request().method()!=='GET')throw Error('Unexpected submission');
   const file=path.join(__dirname,'../assets',uri==='/'?'index.html':uri);
   return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});
  });
  await page.goto('http://studio.test');
  await page.waitForFunction(()=>window.PlayCards&&detectedPaper()===5012);
  await page.evaluate(()=>{state.mode='card';PlayCards.openCatalog()});
  await page.locator('[data-play-kind="poker"]').click();
  await page.waitForFunction(()=>state.media===5014&&PlayCards.active());
  const sheets=[];
  for(const id of ['sail','post','grove','stars']){
   await page.locator('#playPageLabel').click();
   await page.locator('[data-play-style="'+id+'"]').click();
   assert.equal(await page.locator('[data-play-style][aria-pressed=true]').getAttribute('data-play-style'),id);
   await page.locator('#closeSheet').click();
   await page.locator('#printBtn').click();
   await page.waitForFunction(()=>sheetKind==='confirm'&&pendingPrint?.pages.length===1);
   const result=await page.evaluate(()=>{
    const {pages,width,height}=PlayCards.plan(),canvas=compose();
    const ctx=canvas.getContext('2d');
    const border=[[0,0],[width-1,0],[0,height/2-1],[width-1,height/2],[0,height-1],[width-1,height-1]];
    return {media:pendingPrint.pages[0].media,copies:pendingPrint.pages[0].copies,preview:canvas.toDataURL('image/png'),width,height,
     slots:pages[0].items.map(({x,y,w,h,item})=>[x,y,w,h,item.photoIndex??null]),
     filled:border.every(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3).some(v=>v<245)),title:pendingPrint.pages[0].title};
   });
   assert.deepEqual([result.media,result.copies,result.width,result.height],[5014,1,1181,1748]);
   assert.deepEqual(result.slots,[[0,0,1181,874,null],[0,874,1181,874,null]]);assert.ok(result.filled);
   sheets.push(result);await page.locator('#closeSheet').click();
  }
  assert.equal(new Set(sheets.map(s=>s.preview)).size,4);
  const migrated=await page.evaluate(async()=>{
   state.playCardConfigs.poker={style:'photo',title:'我们的扑克牌'};
   state.playCardPage=5;state.playCardFrom=5;state.playCardTo=12;await addPhotos([{src:'/sample.svg'}]);
   return {pages:(await PlayCards.preparePages()).length,photos:PlayCards.items().map(i=>i.photoIndex??null),title:PlayCards.items()[0].title};
  });
  assert.deepEqual(migrated,{pages:1,photos:[null,null],title:'借一帆月光'});
  if(process.env.POKER_PROOF){
   const image=await page.evaluate(async sheets=>{
    const c=document.createElement('canvas');c.width=864;c.height=1344;
    const ctx=c.getContext('2d');ctx.fillStyle='#f2eee5';ctx.fillRect(0,0,c.width,c.height);
    for(const [i,s] of sheets.entries()){
     const im=new Image();im.src=s.preview;await im.decode();
     const x=20+(i%2)*424,y=12+Math.floor(i/2)*666;
     ctx.fillStyle='#27312e';ctx.font='bold 23px sans-serif';ctx.fillText(s.title,x,y+28);
     ctx.drawImage(im,x,y+44,400,600);
    }
    return c.toDataURL('image/png').split(',')[1];
   },sheets);
   fs.writeFileSync(process.env.POKER_PROOF,Buffer.from(image,'base64'));
  }
  assert.deepEqual(errors,[]);console.log('PASS four illustrated pairs, one 5014 sheet, eight full-bleed panels, no photos, old ranges');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
