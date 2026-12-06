/* Verify the whole-button progress and gallery/print priority without a printer. */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium} = require('playwright');
const assets = process.env.TEST_ASSETS || path.resolve(__dirname, '../assets');

async function check(browser,width,height,nativeApp=false) {
  const page = await browser.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000});
  const state = {permission:true,history:[],device:{}}, held=[], photos=new Map(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const name=new URL(route.request().url()).pathname;
    if(name==='/api/state')return route.fulfill({json:state});
    if(name==='/api/upload'){held.push(route);return;}
    if(photos.has(name))return route.fulfill({contentType:'image/jpeg',body:photos.get(name)});
    if(name.startsWith('/api/'))throw Error('unexpected service call '+name);
    const file=path.join(assets,name==='/'?'index.html':name);
    return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});
  });
  if(nativeApp)await page.addInitScript(status=>{
    window.testStatus=status;
    window.Studio={state:()=>JSON.stringify(window.testStatus),sharingState:()=>'{}'};
  },state);
  await page.goto('http://studio.test');
  await page.waitForFunction(()=>window.PrintStatus&&window.PreviewActions);
  async function job(phase,progress,telemetry){
    state.job={token:'status-test',phase,progress,telemetry,batchIndex:2,batchCount:3};
    if(nativeApp)await page.evaluate(status=>{window.testStatus=status;poll()},state);
    else await page.evaluate(async()=>{await BrowserTransport.refresh(true);poll()});
  }
  async function expectStatus(name,value,fraction) {
    await page.waitForFunction(([name,value])=>!$('jobBanner').hidden&&$('jobPhase').textContent===name&&$('jobValue').textContent===value,[name,value]);
    await page.waitForFunction(target=>{
      const button=$('jobAction').getBoundingClientRect(),fill=$('jobProgress').getBoundingClientRect();
      return button.height>0&&Math.abs(fill.height-button.height)<1&&Math.abs(fill.width-button.width*target)<1;
    },fraction);
  }
  await job('printing',0,{stage:'transfer',sentBytes:60,totalBytes:100});
  await expectStatus('传输中','2/3 60%',.6);
  const geometry=await page.evaluate(()=>{
    const {x,y,width,height}=$('jobAction').getBoundingClientRect(),label=$('jobLabel').getBoundingClientRect();
    return {column:getComputedStyle($('jobLabel')).flexDirection==='column',fits:label.width<=width&&label.height<=height,
      clickable:[[.2,.2],[.8,.8]].every(([dx,dy])=>document.elementFromPoint(x+width*dx,y+height*dy)?.closest('#jobAction'))};
  });
  assert.ok(geometry.fits&&geometry.clickable,JSON.stringify(geometry));
  assert.equal(geometry.column,width<1000&&width>height);
  await job('uploading',100);await expectStatus('传输中','2/3 100%',1);
  await job('printing',-1,{stage:'waiting',sentBytes:100,totalBytes:100});
  await expectStatus('打印中','2/3',1);
  const fill=page.locator('#jobProgress');
  assert.equal(await fill.evaluate(el=>getComputedStyle(el).animationName),'print-wait');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await fill.evaluate(el=>getComputedStyle(el).animationName),'none');
  await job('printing',42);await expectStatus('打印中','2/3 42%',.42);
  await job('held',65);await expectStatus('打印暂停','2/3',1);
  assert.ok(await page.locator('#jobBanner').evaluate(el=>el.classList.contains('job-problem')));
  await page.locator('#failureAcknowledge').click();
  await page.locator('#jobAction').click();assert.equal(await page.evaluate(()=>sheetKind),'job');
  await page.evaluate(()=>closeSheet());
  await job('done',100);assert.ok(await page.locator('#printBtn').isVisible());
  if(width===390&&!nativeApp) {
    const base64=await page.evaluate(()=>{const c=document.createElement('canvas');return c.toDataURL('image/jpeg').split(',')[1]});
    const buffer=Buffer.from(base64,'base64');
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#addMore').click()]);
    await chooser.setFiles(['a','b'].map(name=>({name:name+'.jpg',mimeType:'image/jpeg',buffer})));
    const choices=page.locator('#galleryChoices');
    await page.waitForFunction(()=>Array.from($('galleryChoices').querySelectorAll('img')).length===2&&$('galleryChoices').querySelector('img').naturalWidth>0);
    await page.locator('#galleryLarger').click();
    const cols=()=>choices.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);
    assert.equal(await cols(),2);
    const cdp=await page.context().newCDPSession(page),rect=await choices.boundingBox();
    const touch=(type,span)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:span?[{id:1,x:rect.x+rect.width/2-span/2,y:rect.y+30},{id:2,x:rect.x+rect.width/2+span/2,y:rect.y+30}]:[]});
    await touch('touchStart',40);await touch('touchMove',130);await touch('touchEnd',0);
    assert.equal(await cols(),1);
    await page.locator('#gallerySmaller').click();assert.equal(await cols(),2);
    assert.equal(await choices.locator('input:checked').count(),2);
    await page.locator('#galleryContinue').click();
    await expectStatus('上传','0/2',0);
    await page.locator('#galleryCollapse').click();
    await page.locator('#jobAction').click();assert.ok(await page.locator('#galleryImport').isVisible());
    await page.locator('#galleryBack').click();await expectStatus('已暂停','0/2',1);
    await page.locator('#galleryContinue').click();
    async function nextUpload(){for(let i=0;i<100&&!held.length;i++)await page.waitForTimeout(30);assert.ok(held.length);return held.shift()}
    const src='/private/photos/a.jpg';photos.set(src,buffer);await (await nextUpload()).fulfill({json:{src}});
    await expectStatus('上传','1/2',.5);
    await page.locator('#galleryCollapse').click();
    await job('uploading',75);await expectStatus('传输中','2/3 75%',.75);
    await job('done',100);await expectStatus('上传','1/2',.5);
    await (await nextUpload()).abort();await expectStatus('导入受阻','1/2',1);
    assert.ok(await page.locator('#galleryImport').isVisible());
    await page.locator('#galleryContinue').click();await expectStatus('上传','1/2',.5);
    const b='/private/photos/b.jpg';photos.set(b,buffer);await (await nextUpload()).fulfill({json:{src:b}});
    await page.waitForFunction(()=>!$('galleryImport').open&&!$('printBtn').hidden&&state.photos.length===2);
  }
  assert.deepEqual(errors,[]);await page.close();console.log('PASS',nativeApp?'Android editor':'web',width,height);
}
(async()=>{const b=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL||undefined});
  try{for(const [w,h] of [[390,844],[844,390],[1440,1000]])await check(b,w,h);await check(b,390,844,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
