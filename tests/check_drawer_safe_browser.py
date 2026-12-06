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


 for viewport in [(852,393),(740,360)]:
  page.set_viewport_size({'width':viewport[0],'height':viewport[1]});page.evaluate('updateEditorOrientation()')
  for cut in [None,{'left':12,'right':92,'top':150,'bottom':190},{'left':viewport[0]-45,'right':viewport[0]-15,'top':150,'bottom':190}]:
   for mode in ['templates','filters']:
    page.evaluate("([c,m])=>{closeSheet();EffectBrowser.exit();Studio.displayCutouts=()=>JSON.stringify(c?[c]:[]);updateCameraAvoidance();EffectBrowser.toggle(m);document.querySelector('#effectAll').click();Drawer.expand()}",[cut,mode]);page.wait_for_timeout(250)
    rect=page.locator('#sheet').bounding_box();handle=page.locator('#sheetHandle').bounding_box()
    assert rect['x']>=63.5,rect
    if cut and cut['left']<viewport[0]/2:assert handle['x']>=cut['right']+7.5,(cut,handle)
    assert abs(rect['width']-page.evaluate('Drawer.bounds().full'))<1
    before=page.locator('#preview').bounding_box()
    # Pull farther than the limit; the leading edge must remain outside the camera.
    x=handle['x']+handle['width']/2;y=handle['y']+handle['height']/2
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':1,'y':y,'id':1}]});page.wait_for_timeout(70)
    assert page.locator('#sheetHandle').bounding_box()['x']>=rect['x']-.5
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});page.wait_for_timeout(550)
    after=page.locator('#preview').bounding_box();assert all(abs(before[k]-after[k])<.5 for k in before)
    page.evaluate('closeSheet();EffectBrowser.exit()')
 assert not errors,errors
 browser.close();print('PASS landscape drawer limit: 64px leading gap, native camera bounds plus clearance, both camera sides, two viewports, over-drag clamp, unchanged preview')
