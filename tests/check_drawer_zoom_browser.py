"""Verify gallery pinch density, lateral header placement and stable previews without printing."""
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

 def touch(kind,points):
  cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i+1} for i,(x,y) in enumerate(points)]})
 def pinch(start,end):
  card=page.locator('#sheetBody .template-grid>button:visible, #sheetBody .filter-grid>button:visible').first
  card.scroll_into_view_if_needed();b=card.bounding_box();area=page.locator('#sheetBody').bounding_box()
  top=max(b['y'],area['y']);bottom=min(b['y']+b['height'],area['y']+area['height']);x=b['x']+b['width']/2;y=(top+bottom)/2
  start=min(start,max(4,bottom-top-4));end=min(end,2*min(y-2,page.viewport_size['height']-y-2))
  touch('touchStart',[(x,y-start/2)])
  touch('touchStart',[(x,y-start/2),(x,y+start/2)])
  for i in range(1,9):
   distance=start+(end-start)*i/8
   touch('touchMove',[(x,y-distance/2),(x,y+distance/2)]);page.wait_for_timeout(20)
  touch('touchEnd',[(x,y)])
  touch('touchMove',[(x+45,y)])
  touch('touchEnd',[]);page.wait_for_timeout(550)
 for width,height in [(852,393),(393,852)]:
  page.set_viewport_size({'width':width,'height':height});page.evaluate('updateEditorOrientation();closeSheet();EffectBrowser.exit();render()')
  for mode in ['templates','filters']:
   page.evaluate("mode=>{EffectBrowser.toggle(mode);document.querySelector('#effectAll').click();Drawer.expand()}",mode);page.wait_for_timeout(250)
   h=page.locator('#sheetHandle').bounding_box();title=page.locator('#sheetTitle').bounding_box();close=page.locator('#closeSheet').bounding_box();content=page.locator('#sheetBody').bounding_box()
   assert h and h['width']>0 and h['height']>0
   if width>height:
    assert h['x']+h['width']<=title['x']+1
    assert title['x']+title['width']<=content['x']+1 and close['x']+close['width']<=content['x']+1
    assert h['height']>h['width']
   else:
    assert h['y']<title['y'] and title['y']+title['height']<=content['y']+1
   preview=page.locator('#preview').bounding_box();state_before=page.evaluate('JSON.stringify(state)')
   grid=page.locator('#sheetBody .template-grid' if mode=='templates' else '#sheetBody .filter-grid')
   pinch(12,180);pinch(12,180)
   assert grid.evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==1
   assert page.evaluate('sheetKind')==mode and page.evaluate('JSON.stringify(state)')==state_before
   pinch(70,8)
   assert grid.evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")>=4
   after=page.locator('#preview').bounding_box();assert all(abs(preview[k]-after[k])<.5 for k in preview)
   assert page.evaluate('JSON.stringify(state)')==state_before
   page.evaluate('closeSheet();EffectBrowser.exit()')
 assert not errors,errors
 browser.close();print('PASS real gallery pinch: left-edge landscape controls, portrait controls, single-item/dense zoom, no selection or preview change')
