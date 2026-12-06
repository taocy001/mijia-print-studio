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



 page.set_viewport_size({'width':390,'height':844})
 page.evaluate("Object.defineProperty(screen,'width',{value:390,configurable:true});Object.defineProperty(screen,'height',{value:844,configurable:true});Studio.landscape=()=>false;updateEditorOrientation();closeSheet();render()")
 page.wait_for_timeout(200)
 page.evaluate("""void(window.testSwipe=(selector,dx,dy,cancel=false)=>{
 const el=document.querySelector(selector),r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+Math.min(25,r.height/2);
 const t=(a,b)=>new Touch({identifier:9,target:el,clientX:a,clientY:b});
 el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,cancelable:true,touches:[t(x,y)],changedTouches:[t(x,y)]}));
 el.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,cancelable:true,touches:[t(x+dx,y+dy)],changedTouches:[t(x+dx,y+dy)]}));
 el.dispatchEvent(new TouchEvent(cancel?'touchcancel':'touchend',{bubbles:true,cancelable:true,touches:[],changedTouches:[t(x+dx,y+dy)]}));
 })""")
 cdp=page.context.new_cdp_session(page)
 def real_swipe(selector,dy):
  r=page.locator(selector).bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
  for i in range(1,7):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y+dy*i/6,'id':1}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});page.wait_for_timeout(200)
 for button in ['#templateBtn','#filterBtn']:
  page.locator(button).click();real_swipe('#effectChoices',-42)
  assert page.evaluate('!!sheetKind&&Math.abs(Drawer.height()-Drawer.bounds().full)<1')
  real_swipe('#sheet>header',48);assert page.evaluate('!sheetKind&&EffectBrowser.active()')
  real_swipe('#effectChoices',48)
  assert page.evaluate('!EffectBrowser.active()')
 for kind,button in [('templates','#templateBtn'),('filters','#filterBtn')]:
  page.locator(button).click();page.wait_for_timeout(100)
  assert page.evaluate('!sheetKind&&!!EffectBrowser.active()')
  page.evaluate("testSwipe('#effectChoices',45,2)");assert page.evaluate('!sheetKind')
  page.evaluate("testSwipe('#effectChoices',0,-42,true)");assert page.evaluate('!sheetKind')
  page.evaluate("testSwipe('#effectChoices',0,-42)");page.wait_for_timeout(200)
  assert page.evaluate('sheetKind')==kind
  assert page.evaluate('Math.abs(Drawer.height()-Drawer.bounds().full)<1')
  page.evaluate("closeSheet();testSwipe('#effectChoices',0,46)")
  assert page.evaluate('!EffectBrowser.active()')
 # Shared drawers: upward content gestures expand; full content scrolls;
 # horizontal gestures and form inputs do not resize the panel.
 for kind in ['layers','coat','copies']:
  page.evaluate("""kind=>{openSheet(kind,'Test','<div id="gestureArea" style="height:1800px;min-height:1800px">content</div><input id="gestureInput"/>');sheetBody.scrollTop=0;}""",kind)
  page.evaluate("testSwipe('#gestureArea',0,-44)");page.wait_for_timeout(220);assert page.evaluate('Math.abs(Drawer.height()-Drawer.bounds().full)<1')
  real_swipe('#sheetBody',-80);assert page.evaluate('sheetBody.scrollTop>0')
  page.evaluate("sheetBody.scrollTop=0;testSwipe('#gestureArea',0,44)");assert page.evaluate('Math.abs(Drawer.height()-Drawer.bounds().half)<1')
  page.evaluate("testSwipe('#gestureArea',50,1)");assert page.evaluate('Math.abs(Drawer.height()-Drawer.bounds().half)<1')
  page.evaluate("testSwipe('#gestureInput',0,-50)");assert page.evaluate('Math.abs(Drawer.height()-Drawer.bounds().half)<1')
  page.evaluate('closeSheet()')
 assert not errors,errors
 browser.close();print('PASS upward short swipes: templates/filters full gallery, shared drawer expand/scroll/collapse, cancel/horizontal/input guards; no printing')
