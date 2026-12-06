"""Synthetic job playback only; no printer or print endpoint."""
import io,mimetypes,os,time
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image,ImageDraw
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
im=Image.new('RGB',(1040,1040),'#32976b');d=ImageDraw.Draw(im);d.rectangle((0,0,520,520),fill='#e24732');d.rectangle((520,520,1040,1040),fill='#2e63cb');buffer=io.BytesIO();im.save(buffer,'JPEG');photo=buffer.getvalue()
buffer=io.BytesIO();im.resize((1216,1824)).save(buffer,'JPEG');portrait=buffer.getvalue()
with sync_playwright() as p:
 browser=p.chromium.launch(channel=os.getenv('TEST_BROWSER_CHANNEL'))
 for width,height in [(390,844),(844,390),(1440,1000)]:
  page=browser.new_page(viewport={'width':width,'height':height});errors=[];reads=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   name=urlparse(r.request.url).path
   if name.startswith('/private/'):
    assert name in ['/private/prints/a.jpg','/private/prints/b.jpg'],name
    reads.append(name);r.fulfill(body=photo if name.endswith('a.jpg') else portrait,content_type='image/jpeg');return
   if name=='/api/state':r.fulfill(json={'permission':True,'device':{},'history':[]});return
   if name.startswith('/api/') and r.request.method!='GET':raise AssertionError('Animation must not submit')
   file=ROOT/'assets'/(name.lstrip('/') or 'index.html')
   if file.is_file():r.fulfill(body=file.read_bytes(),content_type=mimetypes.guess_type(str(file))[0] or 'application/octet-stream')
   else:r.fulfill(status=404,body='Missing')
  page.route('https://studio.test/**',route);page.goto('https://studio.test/')
  page.wait_for_function('window.PrintProcess&&window.TemplateStudio')
  page.evaluate("window.testTime=Date.now();Date.now=()=>window.testTime;window.testJob={token:'synthetic',phase:'printing',message:'正在发送照片',progress:50,media:5009,file:'prints/a.jpg',orientation:'square',batchIndex:1,telemetry:{stage:'transfer',sampleAt:Date.now()}};Studio.state=()=>JSON.stringify({permission:true,busy:true,unresolved:true,job:testJob,history:[],device:{}});poll();openJob()")
  page.evaluate('(horizontal)=>{Studio.landscape=()=>horizontal;updateEditorOrientation()}',width>height and width<1000)
  page.wait_for_selector('.print-screen .print-process.loaded')
  def check_fullscreen():
   viewport=page.evaluate('()=>[innerWidth,innerHeight]')
   for selector in ['#sheet','.print-process canvas']:
    rect=page.locator(selector).bounding_box()
    assert all(abs(x-y)<=1 for x,y in zip([rect['x'],rect['y'],rect['width'],rect['height']],[0,0,*viewport])),(selector,viewport,rect)
   assert not page.locator('#sheetHandle').is_visible()
   assert page.locator('.print-process canvas').evaluate("e=>getComputedStyle(e).objectFit")=='contain'
   for selector in ['#closeSheet','#cancelJob']:
    page.locator(selector).click(trial=True,timeout=2000)
  check_fullscreen()
  canvas=page.locator('.print-process canvas');full=canvas.evaluate('c=>c.toDataURL()')
  assert page.locator('.print-process figcaption').inner_text()=='正在发送照片'
  page.evaluate("""window.sheetStart=testTime;testJob.message='打印中';
   window.sample=(offset,code,stageOffset,state=3)=>{testTime=sheetStart+offset;
    testJob.telemetry={stage:'waiting',sampleAt:testTime,sheetStartedAt:sheetStart,sheetNumber:1,
     stageStartedAt:sheetStart+stageOffset,device:{'job-state':state,'printing-page-number':1,'printer-sub-state':code}};poll();};""")
  caption=page.locator('.print-process figcaption')
  for code,label,offset,elapsed,expected_pct in [(3015,'进纸',0,0,0),(3018,'黄色',8300,4600,50),
       (3025,'回纸',17500,1100,50),(3019,'品红',19700,4600,50),(3020,'青色',30900,4600,50),
       (3036,'黑色',42100,4600,50),(3021,'覆膜',53300,4500,50),(3026,'出纸',62200,1400,50)]:
   page.evaluate('([t,c,start])=>sample(t,c,start)',[offset+elapsed,code,offset])
   page.wait_for_function("(name)=>document.querySelector('.print-process figcaption').textContent.startsWith(name)",arg=label)
   pct=int(caption.inner_text().split()[1].strip('%'));assert abs(pct-expected_pct)<=1,(label,pct)
   assert page.locator('#jobPhase').inner_text()=='打印中'
   assert page.locator('#liveJobMessage').is_hidden()
   assert page.locator('.print-process small').count()==0
  page.evaluate('closeSheet();openJob()');page.wait_for_function("document.querySelector('.print-process figcaption').textContent.startsWith('出纸')")
  page.evaluate("testTime+=20000;poll()");page.wait_for_function("document.querySelector('.print-process figcaption').textContent==='正在更新状态'")
  assert int(page.locator('#jobValue').inner_text().split()[-1].strip('%'))<100
  page.evaluate("sample(20000,3019,19000,5)");page.wait_for_function("document.querySelector('.print-process figcaption').textContent==='打印暂停'")
  page.emulate_media(reduced_motion='reduce')
  page.evaluate("sample(20900,3019,19000)")
  assert canvas.evaluate('c=>c.toDataURL()')==full
  assert caption.inner_text().startswith('品红')
  page.evaluate("testJob.phase='done';testJob.message='打印完成';poll()")
  assert caption.inner_text()=='打印完成'
  page.emulate_media(reduced_motion='no-preference')
  for media,orientation in [(5012,'landscape'),(5014,'portrait')]:
   page.evaluate("""([media,orientation])=>{testJob.phase='printing';testJob.batchIndex++;
    testJob.previewPage={file:'prints/b.jpg',media,orientation};sheetStart=testTime;sample(0,3015,0)}""",[media,orientation])
   page.wait_for_function("document.querySelector('.print-process figcaption').textContent==='进纸 0%'")
   assert page.locator('.print-process').count()==1
   check_fullscreen()
   ratio=canvas.evaluate('c=>c.width/c.height')
   assert abs(ratio-(1.5 if orientation=='landscape' else 2/3))<.01
  # A legacy service with no printer-sub-state uses the measured sheet duration.
  page.evaluate("sample(36000,null,0);closeSheet();openJob()")
  page.wait_for_function("document.querySelector('.print-process figcaption').textContent.startsWith('青色')")
  page.evaluate("testJob.telemetry.sheetNumber=2;testJob.telemetry.sheetStartedAt=testTime;poll()")
  page.wait_for_function("document.querySelector('.print-process figcaption').textContent==='进纸 0%'")
  page.locator('#closeSheet').click();assert page.locator('.print-process').count()==0
  assert not errors,errors;assert set(reads)=={'/private/prints/a.jpg','/private/prints/b.jpg'}
  page.close()
 browser.close()
print('PASS: submitted-page playback, timed Y/M/C/K/coat, rewind, feed and eject, stale pause, reduced motion, device-only completion, page switch and cleanup; no printing')
