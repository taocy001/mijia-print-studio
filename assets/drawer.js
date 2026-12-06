/* Shared snap drawer: header drags resize, content scrolls independently. */
window.Drawer=(()=>{
 const sheet=$('sheet'),body=$('sheetBody'),handle=$('sheetHandle'),header=sheet.querySelector('header');
 let drag=null,current=0,level='half',settingsLevel='half',kind='',ignoreClick=false,contentStart=null,glide=0;
 const settings=new Set(['menu','device','paper','sharing','coat','workType','history','historyDetail','hostQueue','job','models','qr','camera','copies','projectActions','idDate','airprint','playCards','playContent','playPages']);
 const panels=new Set(['layout','filters','templates']),memory=new Map();let restoreRequest=0;
 function capture(){if(!sheet.hidden&&panels.has(kind))memory.set(kind,{level,scroll:body.scrollTop,sheetScroll:sheet.scrollTop});}
 const remember=()=>{if(settings.has(kind))settingsLevel=level;capture();};
 function restore(next,same){
  applyDensity();
  const request=++restoreRequest,content=body.firstElementChild,record=memory.get(next);
  if(!panels.has(next))return;
  const place=()=>{if(request!==restoreRequest||kind!==next||sheet.hidden||body.firstElementChild!==content)return;
   if(record){body.scrollTop=record.scroll;sheet.scrollTop=record.sheetScroll;}
   else if(!same){const chosen=body.querySelector(next==='templates'?'.template-card.selected':next==='filters'?'.filter-card.active':'[data-fit].selected,[data-setting=fit].selected,.fit-card.selected,.fit-option.selected');if(chosen){const r=chosen.getBoundingClientRect(),b=body.getBoundingClientRect();if(r.top<b.top||r.bottom>b.bottom)body.scrollTop+=r.top-b.top-Math.max(0,(b.height-r.height)/2);}}
  };place();requestAnimationFrame(place);
 }
 const horizontal=()=>document.body.classList.contains('landscape')&&!document.body.classList.contains('desktop-editor')&&document.body.classList.contains('effect-browsing')&&['templates','filters'].includes(kind);
 const bounds=()=>{if(horizontal()){const style=getComputedStyle(document.body),left=parseFloat(style.getPropertyValue('--safe-left'))||0,right=parseFloat(style.getPropertyValue('--safe-right'))||0;
  let leading=Math.max(64,left+8);
  // Native landscape deliberately clears CSS safe insets; read the actual camera bounds.
  try{for(const cut of JSON.parse(window.Studio?.displayCutouts?.()||'[]'))if(Number.isFinite(cut.right)&&Number.isFinite(cut.left)&&(cut.left+cut.right)/2<innerWidth/2)leading=Math.max(leading,cut.right+8);}catch{}
  const full=Math.max(92,innerWidth-leading-right);return {half:Math.min(full,Math.min(360,innerWidth*.46)+right),full};}const viewport=Math.max(108,Math.min(innerHeight,window.visualViewport?.height||innerHeight)),full=viewport-16;return {half:Math.min(full,Math.max(220,viewport*.46)),full};};
 function apply(h,animate=false){const {full}=bounds();current=Math.max(92,Math.min(full,h));sheet.classList.toggle('drawer-animate',animate);sheet.classList.toggle('drawer-full',level==='full');sheet.style.setProperty(horizontal()?'--drawer-width':'--drawer-height',current+'px');if(!horizontal())sheet.style.removeProperty('--drawer-width');handle.setAttribute('aria-expanded',String(level==='full'));handle.setAttribute('aria-label',document.body.classList.contains('landscape')?'左右拖动展开或收起面板，点按切换宽度':'上下拖动展开或收起面板，点按切换高度');applyDensity();}
 function open(next,same){cancelAnimationFrame(glide);drag=null;contentStart=null;sheet.classList.remove('drawer-dragging');kind=next;if(next==='confirm')level='full';else if(settings.has(next))level=settingsLevel;else if(panels.has(next))level=memory.get(next)?.level||'half';else if(!same)level='half';apply(bounds()[level],false);}
 function expand(){if(sheet.hidden)return;level='full';remember();apply(bounds().full,true);}
 function reset(){++restoreRequest;cancelAnimationFrame(glide);remember();kind='';drag=null;contentStart=null;sheet.classList.remove('drawer-animate','drawer-dragging','drawer-full');sheet.style.removeProperty('--drawer-height');sheet.style.removeProperty('--drawer-width');}
 function begin(y){drag={startY:y,lastY:y,startHeight:horizontal()?sheet.getBoundingClientRect().width:(current||sheet.getBoundingClientRect().height),lastAt:performance.now(),velocity:0,moved:false};sheet.classList.add('drawer-dragging');sheet.classList.remove('drawer-animate');}
 function move(y){if(!drag)return;const now=performance.now(),dt=Math.max(1,now-drag.lastAt);drag.velocity=(y-drag.lastY)/dt;drag.lastAt=now;drag.lastY=y;drag.moved ||=Math.abs(y-drag.startY)>5;apply(drag.startHeight+drag.startY-y);}
 function end(cancel=false){if(!drag)return;const d=drag;drag=null;sheet.classList.remove('drawer-dragging');ignoreClick=d.moved;setTimeout(()=>ignoreClick=false,500);const {half,full}=bounds(),delta=d.lastY-d.startY;
  if(cancel){apply(d.startHeight,true);return;}
  if(!d.moved)return;
  if(delta>36&&((window.EffectBrowser?.active()&&['templates','filters'].includes(kind)))){closeSheet();return;}
  if(current<half*.62||(d.startHeight<=half+20&&delta>70&&d.velocity>.65)){closeSheet();return;}
  if(delta>36)level='half';else if(delta< -32)level='full';else level=current>(half+full)/2?'full':'half';remember();apply(bounds()[level],true);
 }
 for(const el of [handle,header]){
  el.addEventListener('pointerdown',e=>{if(sheet.classList.contains('print-screen')||document.body.classList.contains('desktop-editor')||(document.body.classList.contains('landscape')&&!horizontal())||e.target.closest('#closeSheet,#settingsBack')||e.button!==0)return;if(drag){end(true);return;}if(e.isPrimary===false)return;e.preventDefault();begin(horizontal()?e.clientX:e.clientY);drag.pointerId=e.pointerId;el.setPointerCapture(e.pointerId);});
  el.addEventListener('pointermove',e=>{if(drag&&drag.pointerId===e.pointerId){e.preventDefault();move(horizontal()?e.clientX:e.clientY);}});
  el.addEventListener('pointerup',e=>{if(drag?.pointerId===e.pointerId)end();});el.addEventListener('pointercancel',e=>{if(drag?.pointerId===e.pointerId)end(true);});el.addEventListener('lostpointercapture',e=>{if(drag?.pointerId===e.pointerId)end(true);});
 }
 handle.onclick=()=>{if(ignoreClick)return;level=level==='half'?'full':'half';remember();apply(bounds()[level],true);};
 // Pull down on content only when its scroll position is already at the top.
 // Inputs and sliders retain their own editing gestures.
 body.addEventListener('touchstart',e=>{cancelAnimationFrame(glide);contentStart=!sheet.classList.contains('print-screen')&&e.touches.length===1&&!e.target.closest('input,textarea,select')?{x:e.touches[0].clientX,y:e.touches[0].clientY,last:e.touches[0].clientY,at:performance.now(),velocity:0,top:body.scrollTop<=0}:null;},{passive:true});
 body.addEventListener('touchmove',e=>{if(!contentStart||e.touches.length!==1)return;const y=e.touches[0].clientY,dx=e.touches[0].clientX-contentStart.x,dy=y-contentStart.y;if(!contentStart.dragging&&!contentStart.scrolling&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)){contentStart=null;return;}if(!document.body.classList.contains('desktop-editor')&&!document.body.classList.contains('landscape')&&!drag&&!contentStart.scrolling&&level!=='full'&&dy< -8&&Math.abs(dy)>Math.abs(dx)*1.4&&e.cancelable){begin(contentStart.y);contentStart.dragging=true;}if(!document.body.classList.contains('desktop-editor')&&!document.body.classList.contains('landscape')&&!drag&&!contentStart.scrolling&&contentStart.top&&y-contentStart.y>8&&e.cancelable){begin(contentStart.y);contentStart.dragging=true;}if(contentStart.dragging&&drag){e.preventDefault();move(y);}else if(e.cancelable&&(contentStart.scrolling||Math.abs(y-contentStart.y)>8)){e.preventDefault();const now=performance.now();contentStart.scrolling=true;contentStart.velocity=(contentStart.last-y)/Math.max(1,now-contentStart.at);body.scrollTop+=contentStart.last-y;contentStart.last=y;contentStart.at=now;}},{passive:false});
 body.addEventListener('touchend',()=>{if(contentStart?.dragging)end();else if(contentStart?.scrolling){let v=performance.now()-contentStart.at<100?contentStart.velocity:0,last=performance.now();const step=now=>{const dt=Math.min(32,now-last);last=now;const before=body.scrollTop;body.scrollTop+=v*dt;v*=Math.pow(.94,dt/16);if(Math.abs(v)>.02&&Math.abs(body.scrollTop-before)>.1)glide=requestAnimationFrame(step);};glide=requestAnimationFrame(step);}contentStart=null;},{passive:true});
 body.addEventListener('touchcancel',()=>{if(contentStart?.dragging)end(true);contentStart=null;},{passive:true});
 // Own the entire multi-touch sequence, including the last remaining finger.
 // This prevents a pinch from becoming a gallery selection or drawer swipe.
 const gallerySelector='.template-grid,.filter-grid,.emoji-grid,.play-catalog,.play-page-grid';
 const density=new Map();let pinch=null,pinchClickUntil=0;
 function applyDensity(){
  const requested=density.get(kind);if(!requested)return;
  for(const grid of body.querySelectorAll(gallerySelector)){
   const width=grid.clientWidth;if(!width)continue;
   const columns=Math.max(1,Math.min(requested,Math.floor((width+6)/46)||1)),cell=(width-6*(columns-1))/columns;
   grid.classList.add('density-grid');grid.style.setProperty('--gallery-columns',columns);
   grid.style.setProperty('--gallery-image-height',Math.max(24,Math.min(cell,body.clientHeight-48))+'px');grid.dataset.dense=String(cell<64);
  }
 }
 const span=ts=>Math.hypot(ts[0].clientX-ts[1].clientX,ts[0].clientY-ts[1].clientY);
 const blockPinch=e=>{if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();};
 document.addEventListener('touchstart',e=>{
  if(e.touches.length>1&&drag?.pointerId!==undefined)end(true);
  if(pinch){if(e.touches.length!==2)pinch.cancelled=true;blockPinch(e);return;}
  const grid=e.target.closest?.(gallerySelector);
  if(e.touches.length<2||!grid||!body.contains(grid)||sheet.hidden)return;
  cancelAnimationFrame(glide);if(drag)end(true);contentStart=null;sheet.classList.remove('drawer-dragging');window.EffectBrowser?.resetGesture();
  const first=[...grid.children].find(el=>!el.hidden),width=first?.getBoundingClientRect().width||80;
  const x=(e.touches[0].clientX+e.touches[1].clientX)/2,y=(e.touches[0].clientY+e.touches[1].clientY)/2;
  const at=document.elementFromPoint(x,y)?.closest('button'),anchor=at&&grid.contains(at)?at:e.target.closest('button');
  pinch={grid,kind,span:Math.max(1,span(e.touches)),columns:(grid.clientWidth+6)/(width+6),anchor,cancelled:e.touches.length!==2};
  blockPinch(e);
 },{capture:true,passive:false});
 document.addEventListener('touchmove',e=>{
  if(!pinch)return;blockPinch(e);
  const g=pinch;if(e.touches.length!==2||kind!==g.kind||!g.grid.isConnected){g.cancelled=true;return;}if(g.cancelled)return;
  const before=g.anchor?.getBoundingClientRect().top;
  const columns=Math.max(1,Math.min(Math.floor((g.grid.clientWidth+6)/46)||1,Math.round(g.columns*g.span/Math.max(1,span(e.touches)))));
  density.set(kind,columns);applyDensity();
  if(before!==undefined&&g.anchor?.isConnected)body.scrollTop+=g.anchor.getBoundingClientRect().top-before;
 },{capture:true,passive:false});
 for(const name of ['touchend','touchcancel'])document.addEventListener(name,e=>{
  if(!pinch)return;blockPinch(e);pinchClickUntil=performance.now()+500;
  if(name==='touchcancel'||!e.touches.length)pinch=null;else pinch.cancelled=true;
 },{capture:true,passive:false});
 document.addEventListener('click',e=>{if(performance.now()<pinchClickUntil&&sheet.contains(e.target))blockPinch(e);},{capture:true});
 window.addEventListener('blur',()=>{pinch=null;contentStart=null;cancelAnimationFrame(glide);if(drag)end(true);pinchClickUntil=performance.now()+500;});
 const resize=()=>{if(pinch)pinch.cancelled=true;if(!sheet.hidden){drag=null;contentStart=null;sheet.classList.remove('drawer-dragging');apply(bounds()[level]);}};
 window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);
 return {open,reset,capture,restore,expand,bounds,height:()=>current,beginSwipe:x=>{if(horizontal())begin(x);},moveSwipe:x=>{if(horizontal())move(x);},endSwipe:cancel=>end(cancel)};
})();
