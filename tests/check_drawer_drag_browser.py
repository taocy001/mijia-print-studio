"""Verify full-original hold gestures and stable editor bounds without printing."""
import os,mimetypes
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 browser=p.chromium.launch(**({'channel':os.environ['TEST_BROWSER_CHANNEL']} if os.environ.get('TEST_BROWSER_CHANNEL') else {}))
 page=browser.new_page();page.add_init_script("Object.defineProperty(crypto,'randomUUID',{value:undefined})");errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  f=ROOT/'assets'/(urlparse(r.request.url).path.lstrip('/') or 'index.html')
  mime={'.js':'text/javascript','.svg':'image/svg+xml','.html':'text/html','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'}.get(f.suffix,mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
  r.fulfill(body=f.read_bytes(),content_type=mime) if f.is_file() else r.fulfill(status=404)
 page.route('https://studio.local/**',route)
 page.add_init_script("window.deviceState={permission:true,device:{},history:[]};window.Studio={state:()=>JSON.stringify(deviceState),sharingState:()=>JSON.stringify({}),pick:n=>{window.picks=(window.picks||[]).concat(n)},capture:()=>{window.captures=(window.captures||0)+1;return JSON.stringify({ok:true,id:'test-camera'})},captureAck:()=>JSON.stringify({ok:true}),printBatch:()=>{throw Error('Printing forbidden')}}")
 page.add_init_script("window.BrowserTransport={};document.addEventListener('DOMContentLoaded',()=>document.documentElement.classList.add('browser-client'))")
 page.set_viewport_size({'width':1440,'height':1000})
 page.goto('https://studio.local/')
 page.evaluate('Promise.all([LayerEditor.ready,BoothTemplates.ready,NameLabels.ready,CardArt.ready])')
 page.evaluate("Object.defineProperty(screen,'width',{value:1440,configurable:true});Object.defineProperty(screen,'height',{value:1000,configurable:true});state.media=5012;state.mode='photo';state.photos=[];addPhotos(Array.from({length:6},()=>({src:'/sample.svg'})))")
 page.wait_for_function('state.photos.length===6&&ready()')
 page.evaluate("state.photos.forEach((p,i)=>{const src='/private/photos/everyday-'+i+'.jpg';images.set(src,images.get(p.src));p.src=src;});render()")
 page.wait_for_selector('#sheet.desktop-inspector .template-card')
 assert not errors,errors



 page.evaluate("deviceState.device={connected:true,checkedAt:Date.now(),media:5012};poll();Studio.landscape=()=>innerWidth>innerHeight")
 page.set_viewport_size({'width':852,'height':393});page.evaluate('updateEditorOrientation();closeSheet();setPaperLayout(5012);render()');page.wait_for_timeout(200)
 cdp=page.context.new_cdp_session(page)

 def touch(kind,x=None,y=None):
  cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[] if x is None else [{'x':x,'y':y,'id':1}]})
 def width():return page.locator('#sheet').bounding_box()['width']
 def check_preview(before):
  after=page.locator('#preview').bounding_box();assert all(abs(before[k]-after[k])<.5 for k in before),(before,after)
 for mode in ['templates','filters']:
  page.evaluate("mode=>{EffectBrowser.toggle(mode);document.querySelector('#effectAll').click()}",mode);page.wait_for_timeout(250)
  original=page.evaluate('JSON.stringify(state)');preview=page.locator('#preview').bounding_box()
  for selector in ['#sheetHandle','#sheet>header','#sheetBody']:
   if page.evaluate("$('sheet').classList.contains('drawer-full')"):
    page.evaluate("$('sheetHandle').click()");page.wait_for_timeout(550)
   start=width();box=page.locator(selector).bounding_box();x=box['x']+min(20,box['width']/2);y=box['y']+box['height']/2
   touch('touchStart',x,y)
   for delta in [20,50,90]:
    touch('touchMove',x-delta,y);page.wait_for_timeout(60)
    assert abs(width()-(start+delta))<3,(selector,delta,width(),start)
    check_preview(preview)
   # Nothing has been released yet: the drawer already follows the finger.
   if os.environ.get('DRAWER_SCREENSHOT_DIR'):
    out=Path(os.environ['DRAWER_SCREENSHOT_DIR']);out.mkdir(parents=True,exist_ok=True);page.screenshot(path=str(out/(mode+'-'+selector.replace('#','').replace('>','-')+'-drag.png')))
   touch('touchEnd');page.wait_for_timeout(550)
   assert abs(width()-page.evaluate('Drawer.bounds().full'))<1
   check_preview(preview)
   assert page.evaluate('JSON.stringify(state)')==original
   # Drag from full width, then cancel: restore the full state.
   box=page.locator(selector).bounding_box();x=box['x']+min(20,box['width']/2);y=box['y']+box['height']/2;full=width()
   touch('touchStart',x,y);touch('touchMove',x+65,y);page.wait_for_timeout(50)
   assert abs(width()-(full-65))<3,(selector,width(),full)
   touch('touchCancel');page.wait_for_timeout(550);assert abs(width()-full)<1
  # A second finger outside the handle/grid cancels the active resize.
  box=page.locator('#sheetHandle').bounding_box();x=box['x']+box['width']/2;y=box['y']+box['height']/2;full=width()
  touch('touchStart',x,y);touch('touchMove',x+28,y)
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x+28,'y':y,'id':1},{'x':840,'y':20,'id':2}]})
  page.wait_for_timeout(250);assert abs(width()-full)<1
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[{'x':x+28,'y':y,'id':1}]})
  touch('touchMove',x+90,y);touch('touchEnd');page.wait_for_timeout(550)
  assert page.evaluate('sheetKind')==mode and abs(width()-full)<1
  box=page.locator('#sheetHandle').bounding_box();x=box['x']+box['width']/2;y=box['y']+box['height']/2
  touch('touchStart',x,y);touch('touchMove',x+80,y);page.wait_for_timeout(40);touch('touchEnd');page.wait_for_timeout(550)
  assert page.evaluate('!sheetKind&&EffectBrowser.active()');check_preview(preview)
  page.evaluate('EffectBrowser.exit()')
 assert not errors,errors
 browser.close();print('PASS real touch: handle/header/content follow horizontal movement before release, full snap, cancel restore, right dismiss, stable preview and editor state')
