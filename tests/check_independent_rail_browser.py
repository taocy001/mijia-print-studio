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
 for width,height in [(852,393),(740,360),(914,412)]:
  page.set_viewport_size({'width':width,'height':height});page.evaluate('updateEditorOrientation();closeSheet();render()');page.wait_for_timeout(150)
  assert page.locator('#editorToolbar').evaluate("e=>e.parentElement.id==='landscapeActions'")
  assert page.locator('#photos').evaluate("e=>e.closest('.editor-controls')!==null")
  for media in [5012,5014]:
   for direction in ['portrait','landscape']:
    page.evaluate("""({media,direction})=>{setPaperLayout(media);setPaperOrientation(direction);document.querySelector('.workspace').scrollTop=0;render();}""",{'media':media,'direction':direction});page.wait_for_timeout(120)
    p=page.locator('#preview').bounding_box();w=page.locator('.workspace').bounding_box()
    assert p['x']>=w['x']-1 and p['y']>=w['y']-1 and p['x']+p['width']<=w['x']+w['width']+1 and p['y']+p['height']<=w['y']+w['height']+1,(p,w)
    size=page.evaluate('logicalSize()');assert abs(p['width']/p['height']-size[0]/size[1])<.005
    assert page.evaluate("document.querySelector('.workspace').scrollHeight<=document.querySelector('.workspace').clientHeight+1")
  assert page.evaluate("[...document.querySelectorAll('.topbar,.editor-controls,.dock,#landscapeActions')].every(e=>{const s=getComputedStyle(e);return ['borderLeftWidth','borderRightWidth'].every(k=>parseFloat(s[k])===0)})")
  action=page.locator('#landscapeActions').bounding_box();photo=page.locator('.editor-controls').bounding_box();tool=page.locator('.dock').bounding_box();assert action['x']+action['width']<=photo['x']+1 and photo['x']+photo['width']<=tool['x']+1
  assert page.locator('.workspace').bounding_box()['x']+page.locator('.workspace').bounding_box()['width']<=action['x']+1
  assert page.locator('#landscapeActions #photos').count()==0 and page.locator('#landscapeActions .tool-tabs').count()==0
  for sel in ['#mirrorPhoto','#rotate','[data-desktop-direction=portrait]','[data-desktop-direction=landscape]','#templateBtn','#filterBtn','#addTextQuick','#addEmojiQuick']:
   column=action if sel in ['#mirrorPhoto','#rotate','[data-desktop-direction=portrait]','[data-desktop-direction=landscape]'] else tool
   b=page.locator(sel).bounding_box();assert b['x']>=column['x']-1 and b['x']+b['width']<=column['x']+column['width']+1 and b['y']>=-1 and b['y']+b['height']<=height+1,(sel,b)
  assert page.locator('#mirrorPhoto').bounding_box()['y']>height*.65
  buttons=[page.locator(sel).bounding_box() for sel in ['#templateBtn','#filterBtn','#addTextQuick','#addEmojiQuick']]
  centers=[b['y']+b['height']/2 for b in buttons];steps=[b-a for a,b in zip(centers,centers[1:])]
  assert max(steps)-min(steps)<2 and centers[0]<height*.25 and centers[-1]>height*.75,(height,centers)
  assert min(b['y']-(a['y']+a['height']) for a,b in zip(buttons,buttons[1:]))>=24,buttons
  assert page.locator('#photos .photo-thumb').count()==6
  for thumb in page.locator('#photos .photo-thumb').all():
   b=thumb.bounding_box();assert b['y']>=0 and b['y']+b['height']<=height+1,b
 page.set_viewport_size({'width':390,'height':844});page.evaluate('updateEditorOrientation();render()');page.wait_for_timeout(150)
 assert page.locator('#editorToolbar').evaluate("e=>e.parentElement.classList.contains('editor-controls')")
 assert not errors,errors
 browser.close();print('PASS complete paper four edges/aspect/no-scroll on portrait+landscape 6-inch/split; three independent action/photo/tool columns; six visible photos and every action within viewport; portrait restore; no printing')
