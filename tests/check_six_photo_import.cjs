/* Browser gallery receipts, committed draft and both halves of the last sheet. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL||undefined});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const images=new Map(),errors=[];
    let unavailable='';
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const uri=new URL(route.request().url()).pathname;
      if(uri==='/api/state')return route.fulfill({json:{permission:true,device:{connected:true,media:5012,checkedAt:Date.now()},history:[]}});
      if(uri==='/api/upload'){
        const src='/private/photos/test-'+(images.size+1)+'.jpg';
        images.set(src,route.request().postDataBuffer());return route.fulfill({json:{src}});
      }
      if(uri===unavailable)return route.fulfill({status:503});
      if(images.has(uri))return route.fulfill({contentType:'image/jpeg',body:images.get(uri)});
      if(uri==='/api/print')throw Error('unexpected print');
      const file=path.join(__dirname,'..','assets',uri==='/'?'index.html':uri);
      return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});
    });
    await page.goto('http://studio.test');
    await page.waitForFunction(()=>window.PhotoWorks&&detectedPaper()===5012);
    await page.evaluate(()=>setPaperLayout(5014));
    let buffers;
    if(process.env.TEST_RECOVERY_PROJECT){
      const raw=fs.readFileSync(process.env.TEST_RECOVERY_PROJECT,'utf8'),work=JSON.parse(raw);
      assert.equal(await page.evaluate(async s=>(await ProjectFile.decode(s)).editing.photos.length,raw),6);
      buffers=work.editing.photos.map(p=>Buffer.from(work.assets[p.src],'base64'));
    }else{
      buffers=(await page.evaluate(()=>Array.from({length:6},(_,i)=>{
        const c=document.createElement('canvas');c.width=120;c.height=160;const ctx=c.getContext('2d');
        ctx.fillStyle='hsl('+i*60+',80%,40%)';ctx.fillRect(0,0,120,160);return c.toDataURL('image/jpeg').split(',')[1];
      }))).map(data=>Buffer.from(data,'base64'));
    }
    async function selectSix(swap,waitForClose=true){
      const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#addMore').click()]);
      const ten=[...buffers,...buffers.slice(0,4)];
      await picker.setFiles(ten.map((buffer,i)=>({name:'photo-'+i+'.jpg',mimeType:'image/jpeg',buffer})));
      const choices=page.locator('#galleryChoices input');
      assert.equal(await choices.count(),10);assert.equal(await page.locator('#galleryChoices input:checked').count(),6);
      if(swap){await choices.nth(0).uncheck();await choices.nth(9).check();}
      await page.locator('#galleryContinue').click();
      if(waitForClose)await page.waitForFunction(()=>!$('galleryImport').open);
    }
    await selectSix(false);
    const counts=()=>page.evaluate(()=>[state.photos.length,$('photos').querySelectorAll('[data-photo]').length,JSON.parse(localStorage.getItem(window.STUDIO_DRAFT_KEY||'liuying-draft')).photos.length]);
    async function verifyPrint(){
      await page.locator('#printBtn').click();await page.waitForFunction(()=>sheetKind==='confirm');
      assert.equal(await page.locator('.print-pages figure').count(),3);
      assert.match(await page.locator('.print-pages figcaption').last().innerText(),/照片 5.*照片 6/);
      assert.ok(await page.evaluate(async()=>{
        const im=document.querySelector('.print-pages figure:last-child img');
        await im.decode();const c=document.createElement('canvas');c.width=20;c.height=20;
        const ctx=c.getContext('2d');ctx.drawImage(im,0,0,20,20);
        return ctx.getImageData(0,11,20,8).data.some((v,i)=>i%4!==3&&v<230);
      }));
      await page.locator('#closeSheet').click();
    }
    assert.deepEqual(await counts(),[6,6,6]);await verifyPrint();
    console.log('PASS one selection, six receipts, six thumbnails and saved photos, three filled split sheets');
    async function clearPhotos(){
      while(await page.locator('[data-remove-photo="0"]').count()){
        await page.locator('[data-remove-photo="0"]').click();
        await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(ok)));
      }
    }
    await clearPhotos();
    await selectSix(true);
    assert.deepEqual(await counts(),[6,6,6]);await verifyPrint();
    console.log('PASS ten candidates, swap first for tenth, six editor photos and third page filled');
    await clearPhotos();
    await page.evaluate(()=>{
      const load=loadPhoto;
      loadPhoto=async(p,signal)=>{
        if(!signal&&p.facePending&&p.src.endsWith('/test-18.jpg')){
          loadPhoto=load;
          throw Error('simulated failure on sixth editor photo');
        }
        return load(p,signal);
      };
    });
    await selectSix(false,false);
    await page.getByRole('button',{name:'重试并导入所选照片'}).waitFor();
    assert.deepEqual(await counts(),[0,0,0]);
    assert.equal(await page.locator('#galleryChoices input:checked').count(),6);
    assert.equal(images.size,18);
    await page.locator('#galleryContinue').click();
    await page.waitForFunction(()=>!$('galleryImport').open);
    assert.deepEqual(await counts(),[6,6,6]);assert.equal(images.size,18);
    await verifyPrint();
    console.log('PASS sixth editor photo fails, six choices retained, retry commits all six without re-upload');
    unavailable='/private/photos/test-18.jpg';
    await page.reload();
    const retry=page.locator('[data-photo="5"] .retry-photo');
    await retry.waitFor();
    assert.deepEqual(await counts(),[6,6,6]);
    assert.equal(await page.evaluate(()=>ready()),false);
    unavailable='';await retry.click();
    await page.waitForFunction(()=>ready()&&!document.querySelector('.retry-photo'));
    await verifyPrint();
    console.log('PASS reload with sixth image unavailable retains its position and recovers by tapping retry');
    if(process.env.TEST_RECOVERY_PROJECT){
      const raw=fs.readFileSync(process.env.TEST_RECOVERY_PROJECT,'utf8');
      await page.evaluate(s=>ProjectFile.restore(s),raw);
      assert.deepEqual(await counts(),[6,6,6]);await verifyPrint();
      console.log('PASS recovery project restores six photos and all three 4-inch split sheets');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
