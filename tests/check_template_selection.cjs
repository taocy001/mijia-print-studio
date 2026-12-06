/* Run against the shared editor and, optionally, assets extracted from an Android APK. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

async function check(browser, native) {
  const assets = native && process.env.TEST_APK_ASSETS || path.resolve(__dirname, '../assets');
  const page = await browser.newPage({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  const errors = [], uploads = new Map();
  page.on('pageerror', error => errors.push(error.message));
  const status = {permission: true, device: {media: 5012, connected: true, checkedAt: Date.now(), state: '30', alert: '::0'}, history: []};
  let probes=0,failProbe=false;
  await page.route('**/*', route => {
    const req = route.request(), name = new URL(req.url()).pathname;
    if (name === '/api/connect') {
      probes++;
      if(failProbe)return route.fulfill({status:503,json:{error:'无法连接打印机'}});
      status.device.checkedAt=Date.now();return route.fulfill({json:{ok:true}});
    }
    if (name === '/api/state') return route.fulfill({json: status});
    if (name === '/api/upload') {
      const src = '/private/photos/' + (uploads.size + 1) + '.jpg';
      uploads.set(src, req.postDataBuffer());
      return route.fulfill({json: {src}});
    }
    if (uploads.has(name)) return route.fulfill({contentType: 'image/jpeg', body: uploads.get(name)});
    if (name === '/api/print') errors.push('unexpected print submission');
    if (name.startsWith('/api/')) return route.fulfill({json: {}});
    const file = path.join(assets, name === '/' ? 'index.html' : name);
    return fs.existsSync(file) ? route.fulfill({path: file}) : route.fulfill({status: 404});
  });
  if (native) await page.addInitScript(status => {
    window.Studio = {state: () => JSON.stringify(status), sharingState: () => '{}', printBatch: () => {throw Error('unexpected print submission')}};
  }, status);
  await page.goto('http://studio.test');
  await page.waitForFunction(() => window.PhotoWorks && detectedPaper() === 5012);
  const photo = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 160;
    const ctx = c.getContext('2d'); ctx.fillStyle = 'red'; ctx.fillRect(0, 0, 200, 160);
    return c.toDataURL('image/jpeg');
  });
  const sync = () => page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  const click = s => page.locator(s).click();
  const selected = () => page.locator('#effectChoices [aria-pressed=true]').getAttribute('data-effect');
  const group = async id => {await click('#effectName'); await click('[data-effect-group="'+id+'"]')};
  const choose = id => click('[data-effect="'+id+'"]');
  const toggle = () => click('#templateBtn');
  async function add(n) {
    if (native) {
      const sources=Array.from({length:n},()=>{
        const src='/private/photos/'+(uploads.size+1)+'.jpg';
        uploads.set(src,Buffer.from(photo.split(',')[1],'base64'));return {src};
      });
      await page.evaluate(value=>nativeEvent({type:'photos',value}),sources);
    } else {
      const [picker] = await Promise.all([page.waitForEvent('filechooser'), click('#addMore')]);
      await picker.setFiles(Array.from({length:n}, (_,i) => ({name:i+'.jpg', mimeType:'image/jpeg', buffer:Buffer.from(photo.split(',')[1],'base64')})));
      await click('#galleryContinue');
      await page.waitForFunction(() => !$('galleryImport').open && ready());
    }
    await sync();
  }
  async function thumbs(id) {
    return page.evaluate(async id => {
      const original = drawPhoto, filled = [];
      drawPhoto = (ctx,p,...args) => {filled.push(!!p?.src); return original(ctx,p,...args)};
      try {await TemplateStudio.thumbnail(id); return filled} finally {drawPhoto=original}
    }, id);
  }

  await toggle();
  assert.equal(await selected(), 'single');
  assert.deepEqual(await thumbs('studio-botanical'), [false]);
  assert.deepEqual(await thumbs('grid4'), [false,false,false,false]);
  await click('#effectAll');
  await page.waitForFunction(() => !!document.querySelector('[data-template="studio-botanical"] img[src]'));
  await page.waitForFunction(() => [...document.querySelectorAll('[data-template] img')].every(img => img.hasAttribute('src')));
  await click('#closeSheet');
  await choose('grid4'); await toggle(); await add(1);
  assert.deepEqual(await thumbs('grid4'), [true,false,false,false]);
  assert.ok(await page.locator('#printBtn').isDisabled());
  assert.equal(await page.locator('#printBtnLabel').textContent(), '还缺 3 张');
  await add(3);
  assert.equal(await page.evaluate(() => PhotoWorks.currentId()), 'grid4');
  await click('#printBtn'); await page.waitForFunction(() => sheetKind==='confirm');
  assert.equal(await page.locator('.print-pages figure').count(), 1);
  await click('#closeSheet');
  await page.locator('[data-photo="1"]').evaluate(b => b.click());
  await toggle(); await choose('studio-botanical'); await toggle(); await toggle();
  await group('food');
  assert.equal(await selected(), 'studio-botanical');
  const food = await page.evaluate(() => TemplateStudio.browseItems().find(t => t.group==='food').id);
  await choose(food); await click('#effectCancel'); await toggle();
  assert.equal(await selected(), 'studio-botanical');
  assert.equal(await page.evaluate(() => TemplateStudio.currentGroup()), 'all');
  await toggle();
  for (const index of [3,2,0,0]) {
    await page.locator('[data-remove-photo="'+index+'"]').evaluate(b => b.click()); await sync();
  }
  await toggle(); assert.equal(await selected(), 'single');
  assert.deepEqual(await thumbs('grid4'), [false,false,false,false]);
  await toggle(); await add(1);
  assert.equal(await page.evaluate(() => PhotoWorks.currentId()), 'single');
  await page.locator('[data-remove-photo="0"]').evaluate(b => b.click()); await sync();
  await toggle(); await choose('studio-botanical'); await toggle(); await add(2);
  assert.deepEqual(await page.evaluate(() => state.photos.map(p=>p.work.template)), ['studio-botanical','single']);
  await page.evaluate(() => setPaperLayout(5014));
  await click('#printBtn'); await page.waitForFunction(() => sheetKind==='confirm');
  assert.match(await page.locator('.print-pages figcaption').innerText(), /照片 1.*照片 2/);
  await click('#closeSheet');
  await page.locator('[data-remove-photo="1"]').evaluate(b => b.click()); await sync();
  for (const orientation of ['portrait','landscape']) {
    await page.evaluate(o => setPaperOrientation(o),orientation); await sync();
    const result = await page.evaluate(async () => {
      const canvas = compose(true,'editor'), [pg] = await preparePrintPages();
      const im = new Image(); im.src = pg.preview; await im.decode();
      const copy = document.createElement('canvas'); copy.width=im.width;copy.height=im.height;
      copy.getContext('2d').drawImage(im,0,0);
      const blank = c => {
        const x=c.width>c.height?c.width/2:0, y=c.width>c.height?0:c.height/2;
        const pixels=c.getContext('2d').getImageData(x+8,y+8,c.width-x-16,c.height-y-16).data;
        return pixels.every(v=>v>=250);
      };
      return [blank(canvas),blank(copy),emptyPhotoFrames.length,PhotoWorks.currentId()];
    });
    assert.deepEqual(result,[true,true,1,'studio-botanical'],orientation);
  }
  await page.evaluate(()=>{setPaperLayout(5012);render();});
  await page.locator('#preview').dispatchEvent('wheel',{ctrlKey:true,deltaY:80});
  assert.equal(await page.evaluate(()=>active().zoom),.9);
  const center=await page.evaluate(()=>{
    const f=photoFrames[0],view=CropEditor.geometry(),cv=$('preview'),r=cv.getBoundingClientRect();
    return {x:r.x+(view.tx+f.x+f.w/2)*r.width/cv.width,y:r.y+(view.ty+f.y+f.h/2)*r.height/cv.height};
  });
  const cdp=await page.context().newCDPSession(page);
  const pinch=(type,span)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:span?[-1,1].map((sign,i)=>({id:i+1,x:center.x+sign*span/2,y:center.y})):[]});
  await pinch('touchStart',80);await pinch('touchMove',64);await pinch('touchMove',40);await pinch('touchEnd',0);
  assert.ok(await page.evaluate(()=>active().zoom<.65),'two-finger pinch shrinks the template photo');
  const areas=await page.evaluate(async()=>{
    const result=[];
    for(const zoom of [1,.5]){
      active().zoom=zoom;
      const [pg]=await preparePrintPages();
      const img=new Image();img.src='data:image/jpeg;base64,'+pg.base64;await img.decode();
      const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;
      const ctx=cv.getContext('2d');ctx.drawImage(img,0,0);
      const data=ctx.getImageData(0,0,cv.width,cv.height).data;
      let red=0;for(let i=0;i<data.length;i+=4)if(data[i]>230&&data[i+1]<40&&data[i+2]<40)red++;
      result.push(red);
    }
    const project=await ProjectFile.decode(await ProjectFile.encode());
    return [...result,project.editing.photos[0].zoom];
  });
  assert.ok(areas[1]>0&&areas[1]<areas[0]*.75,JSON.stringify(areas));
  assert.equal(areas[2],.5);
  if(!native){
    const expire=async()=>{status.device.checkedAt=Date.now()-160000;await page.evaluate(async()=>{await BrowserTransport.refresh(true);poll()})};
    await expire();
    await click('#printBtn');await page.waitForFunction(()=>sheetKind==='confirm'&&!$('confirmSend').disabled);
    assert.equal(probes,1);
    await click('#closeSheet');await click('#printBtn');
    await page.waitForFunction(()=>sheetKind==='confirm'&&!$('confirmSend').disabled);
    assert.equal(probes,1);
    await click('#closeSheet');await expire();failProbe=true;await click('#printBtn');
    await page.waitForFunction(()=>sheetKind==='confirm'&&pendingPrint?.detectionAttempted&&!detectionPending);
    assert.equal(probes,2);assert.ok(await page.locator('#confirmSend').isDisabled());
    await page.evaluate(()=>{updateStatus();updateStatus()});assert.equal(probes,2);
    failProbe=false;await click('#connectBeforePrint');await page.waitForFunction(()=>!$('confirmSend').disabled);
    assert.equal(probes,3);
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS', native?'Android editor':'mobile web', 'empty previews, template groups/cancel, partial and full grids, refill and split');
}
(async () => {
  const browser = await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL || undefined});
  try {await check(browser,false);await check(browser,true)} finally {await browser.close()}
})().catch(e => {console.error(e);process.exitCode=1});
