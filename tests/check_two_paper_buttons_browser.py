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



 page.evaluate("deviceState.device={connected:true,checkedAt:Date.now(),media:5012};poll();setPaperLayout(5012);setPaperOrientation('portrait');render()")
 page.wait_for_timeout(150)
 assert page.locator('#desktopPaperTools button').count()==2
 assert not page.locator('#desktopPaperLayout').count()
 for width,height in [(1440,1000),(390,844),(320,844),(852,393)]:
  page.set_viewport_size({'width':width,'height':height});page.evaluate('Studio.landscape=()=>innerWidth>innerHeight;updateEditorOrientation();render()');page.wait_for_timeout(150)
  page.evaluate("setPaperLayout(5012);setPaperOrientation('portrait');render()")
  for direction,media in [('landscape',5012),('landscape',5014),('portrait',5014),('portrait',5012),('portrait',5014),('landscape',5014),('landscape',5012)]:
   page.locator('[data-desktop-direction='+direction+']').click();page.wait_for_timeout(100)
   assert page.evaluate('state.media')==media,(direction,media)
   assert page.locator('#desktopDirection [aria-pressed=true]').get_attribute('data-desktop-direction')==direction
   assert page.locator('#desktopDirection [aria-pressed=true] rect').count()==(2 if media==5014 else 1)
   assert page.locator('#desktopPaperSize').inner_text()=='6 寸相纸'
  b=page.locator('#desktopDirection').bounding_box();assert b['width']<=72 and b['x']>=0 and b['x']+b['width']<=width,b
  page.evaluate("$('toast').hidden=true")
  page.locator('[data-desktop-direction=landscape]').click();page.wait_for_timeout(100)
 page.evaluate("deviceState.device.media=5009;poll();render()")
 assert page.locator('#desktopDirection').is_hidden()
 assert page.locator('#desktopPaperSize').inner_text()=='3 寸方形'
 page.evaluate("document.querySelector('[data-desktop-direction=landscape]').click()")
 assert page.evaluate('state.media')==5009
 assert not errors,errors
 browser.close();print('PASS two paper buttons: orientation/layout transitions, icons, 320/390/852/1440 bounds, physical tray guards; no printing')
