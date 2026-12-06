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
 def swipe(x,y,dx,dy):
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
  for i in range(1,9):
   cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/8,'y':y+dy*i/8}]});page.wait_for_timeout(20)
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});page.wait_for_timeout(550)
 def selected():return page.locator('#effectChoices [aria-pressed=true]').get_attribute('data-effect')
 def same_rect(before):
  after=page.locator('#preview').bounding_box();assert all(abs(before[k]-after[k])<.5 for k in before),(before,after)
 for media in [5012,5014]:
  for direction in ['portrait','landscape']:
   page.evaluate("([m,d])=>{setPaperLayout(m);setPaperOrientation(d);render()}",[media,direction])
   for mode in ['templates','filters']:
    page.evaluate("mode=>EffectBrowser.toggle(mode)",mode);page.wait_for_timeout(200)
    ids=page.locator('#effectChoices button:not(:disabled)').evaluate_all('(bs)=>bs.map(b=>b.dataset.effect)')
    page.locator('#effectChoices button[data-effect="'+ids[2]+'"]').click();page.wait_for_timeout(200)
    b=page.locator('#effectChoices').bounding_box();x=b['x']+b['width']/2;y=b['y']+b['height']/2
    swipe(x,y,0,-70);assert page.evaluate('!sheetKind&&EffectBrowser.active()');assert selected()!=ids[2],mode
    chosen=selected();cb=page.locator('#effectChoices [aria-pressed=true]').bounding_box();assert abs(cb['y']+cb['height']/2-y)<1
    before=page.locator('#preview').bounding_box()
    swipe(x,y,-55,0);assert page.evaluate('sheetKind')==mode;assert selected()==chosen;same_rect(before)
    sb=page.locator('#sheet').bounding_box();assert abs(sb['width']-page.evaluate('Drawer.bounds().full'))<1,sb
    # Vertical gallery scrolling, including a downward pull at the top, never closes it.
    page.evaluate('sheetBody.scrollTop=0');b=page.locator('#sheetBody').bounding_box();sx=b['x']+b['width']/2;sy=b['y']+b['height']/2
    swipe(sx,sy,0,48);assert page.evaluate('sheetKind')==mode
    swipe(sx,sy,0,-70);assert page.evaluate('sheetKind')==mode
    swipe(sx,sy,55,0);assert page.evaluate('!sheetKind&&EffectBrowser.active()');assert selected()==chosen;same_rect(before)
    # Button-opened gallery can also be expanded by a further left swipe.
    page.locator('#effectAll').click();page.evaluate("if($('sheet').classList.contains('drawer-full'))$('sheetHandle').click()");page.wait_for_timeout(220);assert page.locator('#sheet').bounding_box()['width']<page.viewport_size['width']*.6
    b=page.locator('#sheetBody').bounding_box();swipe(b['x']+b['width']/2,b['y']+50,-55,0)
    assert abs(page.locator('#sheet').bounding_box()['width']-page.evaluate('Drawer.bounds().full'))<1;same_rect(before)
    b=page.locator('#sheetBody').bounding_box();swipe(b['x']+b['width']/2,b['y']+50,55,0);assert page.evaluate('!sheetKind&&EffectBrowser.active()');same_rect(before)
    # A short horizontal movement and a cancelled touch must not expand.
    swipe(x,y,-12,0);assert page.evaluate('!sheetKind')
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x-45,'y':y}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]});page.wait_for_timeout(150);assert page.evaluate('!sheetKind')
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1},{'x':x,'y':y+40,'id':2}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x-55,'y':y,'id':1},{'x':x-55,'y':y+40,'id':2}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});page.wait_for_timeout(150);assert page.evaluate('!sheetKind')
    swipe(x,y,55,0);assert page.evaluate('!EffectBrowser.active()');same_rect(before)
 page.evaluate("state.photos=[];TemplateStudio.apply(TemplateStudio.browseItems().filter(t=>!t.disabled)[2].id);render()")
 page.wait_for_timeout(200)
 def empty_center():return page.evaluate("()=>{const f=emptyPhotoFrames[0],r=$('preview').getBoundingClientRect(),[w,h]=logicalSize();return {x:r.x+(f.x+f.w/2)*r.width/w,y:r.y+(f.y+f.h/2)*r.height/h}}")
 # Empty frame swipes browse; taps still invoke the picker.
 before=page.evaluate('TemplateStudio.selectedId()');point=empty_center();swipe(point['x'],point['y'],-55,0)
 assert page.evaluate('TemplateStudio.selectedId()')!=before
 point=empty_center();swipe(point['x'],point['y'],0,0);assert page.evaluate('(window.picks||[]).length')==1
 assert not errors,errors
 browser.close();print('PASS real touch: landscape vertical browsing, horizontal expand/collapse, unchanged preview for all paper layouts; empty slot swipe and tap; no printing')
