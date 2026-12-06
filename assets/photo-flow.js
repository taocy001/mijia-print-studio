/* Photo template capacity and batch navigation. Other print types keep their own rules. */
window.PhotoFlow=(()=>{
 const basics=[{id:'single',name:'无模板',slots:1},{id:'vertical',name:'上下双图',slots:2},{id:'horizontal',name:'左右双图',slots:2},{id:'grid4',name:'四格',slots:4},{id:'grid6',name:'六格（旧版）',slots:6},{id:'grid6-roomy',name:'六格',slots:6},{id:'strip',name:'三连照片条',slots:3}];
 const enabled=()=>['photo','template','polaroid','collage'].includes(state.mode);
 const basic=()=>basics.find(t=>t.id===state.photoLayout);
 const inheritedTemplate=()=>!window.PhotoWorks&&enabled()&&state.photoBatchTemplate&&state.photoBatchTemplate!=='polaroid'&&!(BoothTemplates.get(state.photoBatchTemplate)?.slots>1)?state.photoBatchTemplate:null;
 const capacity=()=>{if(!enabled())return 0;if(window.PhotoWorks)return PhotoWorks.capacity();const split=state.media===5014?2:1,b=basic();if(state.mode!=='collage')return split;const booth=BoothTemplates.current();return booth?booth.slots*split:b?b.slots*split:Math.max(1,Math.min(6,state.photos.length||2));};
 const multiple=()=>state.mode==='collage';
 // Migrate legacy slot mappings once, preserving the visible composition and photo objects.
 function normalizeOrder(){
  if(state.photoOrderVersion===1)return;
  const current=active();
  if(multiple()&&state.photos.length){const selected=[...new Set(state.photoSelection||[])].filter(i=>Number.isInteger(i)&&i>=0&&i<state.photos.length).slice(0,capacity());for(let i=0;selected.length<capacity()&&i<state.photos.length;i++)if(!selected.includes(i))selected.push(i);const indices=[...selected,...state.photos.map((_,i)=>i).filter(i=>!selected.includes(i))],ordered=indices.map(i=>state.photos[i]);state.photos.splice(0,state.photos.length,...ordered);state.active=Math.max(0,state.photos.indexOf(current));}
  state.photoOrderVersion=1;state.photoSelection=multiple()?state.photos.slice(0,capacity()).map((_,i)=>i):[];
  if(multiple()&&state.active>=capacity())state.active=0;
 }
 function selection(){if(window.PhotoWorks)return state.photoSelection=PhotoWorks.indices();normalizeOrder();if(!multiple())return [];return state.photoSelection=state.photos.slice(0,capacity()).map((_,i)=>i);}
 const count=()=>window.PhotoWorks?1:multiple()?1:Math.max(1,Math.ceil(state.photos.length/capacity()));
 const index=()=>window.PhotoWorks?0:multiple()?0:Math.floor(state.active/capacity());
 const missing=()=>!enabled()?0:window.PhotoWorks?PhotoWorks.missing():multiple()?capacity()-selection().length:((capacity()-state.photos.length%capacity())%capacity()||(!state.photos.length?capacity():0));
 function pagePhotos(){if(window.PhotoWorks)return PhotoWorks.photos();if(multiple())return selection().map(i=>state.photos[i]);const n=capacity(),start=Math.floor(state.active/n)*n;return state.photos.slice(start,start+n);}
 function validate(){if(!enabled())return;const n=missing();if(n)throw Error(`当前模板还缺 ${n} 张照片，请补选照片或选择照片数量更少的模板`);}
 function summary(){if(window.PhotoWorks?.split())return `第 ${Math.floor(state.active/2)+1} 页 · 正在编辑${PhotoWorks.splitHorizontal()?(state.active%2?'右':'左'):(state.active%2?'下':'上')}幅 · 每幅 1 张照片`;return multiple()?`打印 1 张 · 已用 ${selection().length}/${capacity()} 张照片${state.photos.length>selection().length?' · '+(state.photos.length-selection().length)+' 张未使用':''}`:`第 ${index()+1}/${count()} 页 · 每页 ${capacity()} 张照片${missing()?' · 末页缺 '+missing()+' 张':''}`;}
 function choosePhoto(i){if(window.PhotoWorks){PhotoWorks.select(i);return;}if(!multiple()||selection().includes(i)){selectPhoto(i);return;}$('editorContext').textContent='拖到前面的位置即可使用';}
 function removeIndex(i){return multiple()&&i<capacity()?i:-1;}
 function restoreIndex(){/* Position is derived from array order after the photo is restored. */}
 function paintBasic(ctx,w,h){const b=basic();if(!enabled()||state.mode!=='collage'||!b)return false;const photos=pagePhotos(),parts=state.media===5014?2:1,ph=h/parts;for(let part=0;part<parts;part++){const list=Array.from({length:b.slots},(_,i)=>photos[part*b.slots+i]);if(b.id==='strip'){for(const f of PhotoStrips.layout(w,ph,b.slots,state.stripBorder??0,state.gap))drawPhoto(ctx,list[f.index],f.x,f.y+part*ph,f.w,f.h);}else drawPanel(ctx,0,part*ph,w,ph,list);}return true;}
 let owner,nextIdentity=0;const identities=new WeakMap();const identity=p=>{if(!identities.has(p))identities.set(p,++nextIdentity);return identities.get(p);};
 function historyOwner(){if(window.PhotoWorks?.enabled())return PhotoWorks.historyOwner();if(!owner||owner.draft!==state)owner={sceneKey:'photo-layout',draft:state,get photoLayoutState(){normalizeOrder();return {activeToken:active()?identity(active()):null,selectionTokens:(state.photoSelection||[]).filter(i=>state.photos[i]).map(i=>identity(state.photos[i])),active:state.active,mode:state.mode,photoSelection:state.photoSelection||[],collageBorder:state.collageBorder??state.border,stripBorder:state.stripBorder??0,gap:state.gap,photoLayout:state.photoLayout??null,photoBatchTemplate:state.photoBatchTemplate??null,collageLayout:state.collageLayout||'auto',collageTemplateId:state.collageTemplateId??null,templateId:state.templateId??null,templates:state.photos.map(p=>({token:identity(p),src:p.src,id:p.templateId??null}))};},set photoLayoutState(v){const {templates,selectionTokens,activeToken,...settings}=v;Object.assign(state,settings);state.photoOrderVersion=1;state.photos.forEach(p=>{const saved=templates.find(t=>t.token===identity(p));p.templateId=saved?saved.id:inheritedTemplate();});state.photoSelection=multiple()?state.photos.slice(0,capacity()).map((_,i)=>i):[];const selected=state.photos.findIndex(p=>identity(p)===activeToken);state.active=selected>=0?selected:Math.max(0,Math.min(state.active,state.photos.length-1));if(multiple()&&!selection().includes(state.active))state.active=selection()[0]||0;}};return owner;}
 // Keep order history separate from template/crop state; preserve live photo objects.
 let orderHistory;
 function orderOwner(){if(!orderHistory||orderHistory.draft!==state)orderHistory={sceneKey:'photo-order',draft:state,get photoOrderState(){normalizeOrder();return {tokens:state.photos.map(identity),activeToken:(window.PhotoWorks?.owner()||active())?identity(window.PhotoWorks?.owner()||active()):null};},set photoOrderState(value){const tokens=value.tokens||value,current=state.photos.find(p=>identity(p)===value.activeToken)||active(),byId=new Map(state.photos.map(p=>[identity(p),p]));const ordered=tokens.map(t=>byId.get(t)).filter(Boolean);for(const p of state.photos)if(!ordered.includes(p))ordered.push(p);state.photos.splice(0,state.photos.length,...ordered);state.photoOrderVersion=1;state.active=Math.max(0,state.photos.indexOf(current));state.photoSelection=multiple()?state.photos.slice(0,capacity()).map((_,i)=>i):[];if(window.PhotoWorks){PhotoWorks.activate();}else if(multiple()&&state.active>=capacity())state.active=Math.max(0,Math.min(capacity(),state.photos.length)-1);}};return orderHistory;}
 function reorder(from,to){window.PhotoWorks?.saveCurrent();normalizeOrder();if(!enabled()||from===to||!state.photos[from]||!state.photos[to])return false;
  EditHistory.run(()=>{const value=orderOwner().photoOrderState,[moved]=value.tokens.splice(from,1);value.tokens.splice(to,0,moved);orderOwner().photoOrderState=value;},'photo-order',orderOwner());schedule();return true;
 }
 // A held thumbnail can move; a held preview is reserved for original comparison.
 let drag=null,suppressClickUntil=0,ghost=null;
 const strip=$('photos');
 function clearDrag(){ghost?.remove();ghost=null;if(!drag)return;clearTimeout(drag.timer);if(drag.held)suppressClickUntil=performance.now()+500;strip.querySelectorAll('.photo-drag-source,.photo-drag-target,.photo-insert-before,.photo-insert-after').forEach(b=>b.classList.remove('photo-drag-source','photo-drag-target','photo-insert-before','photo-insert-after'));drag=null;}
 function startDrag(d){if(d.held)return true;clearTimeout(d.timer);try{strip.setPointerCapture?.(d.id);}catch{clearDrag();return false;}const b=strip.querySelector('[data-photo="'+d.from+'"]');if(!b){clearDrag();return false;}d.held=true;b.classList.add('photo-drag-source');const r=b.getBoundingClientRect();ghost=b.cloneNode(true);ghost.removeAttribute('data-photo');ghost.className='photo-order-ghost';Object.assign(ghost.style,{position:'fixed',pointerEvents:'none',zIndex:'80',width:r.width+'px',height:r.height+'px',left:d.x-r.width/2+'px',top:d.y-r.height/2+'px',margin:'0',opacity:'.9',boxShadow:'0 4px 16px #0007'});document.body.append(ghost);return true;}
 strip.addEventListener('pointerdown',e=>{if(e.button!==0||e.isPrimary===false||!enabled()||window.EffectBrowser?.active())return;if(drag){clearDrag();return;}const b=e.target.closest('[data-photo]');if(!b)return;const d={id:e.pointerId,from:+b.dataset.photo,to:+b.dataset.photo,x:e.clientX,y:e.clientY,draft:state,photos:[...state.photos],held:false};drag=d;d.timer=setTimeout(()=>{if(drag!==d)return;if(startDrag(d))navigator.vibrate?.(12);},450);});
 strip.addEventListener('pointermove',e=>{const d=drag;if(!d||d.id!==e.pointerId)return;if(!d.held){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<=8)return;if(!startDrag(d))return;}if(e.cancelable)e.preventDefault();if(ghost){ghost.style.left=e.clientX-ghost.offsetWidth/2+'px';ghost.style.top=e.clientY-ghost.offsetHeight/2+'px';}const r=strip.getBoundingClientRect(),inside=e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;let target=null;
  if(inside){target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.photo-thumb')?.querySelector('[data-photo]');if(!target){let distance=Infinity;for(const b of strip.querySelectorAll('[data-photo]')){const v=b.getBoundingClientRect(),n=Math.hypot(e.clientX-v.left-v.width/2,e.clientY-v.top-v.height/2);if(n<distance){target=b;distance=n;}}}}
  strip.querySelectorAll('.photo-drag-target,.photo-insert-before,.photo-insert-after').forEach(b=>b.classList.remove('photo-drag-target','photo-insert-before','photo-insert-after'));d.to=target&&strip.contains(target)?+target.dataset.photo:d.from;if(target&&d.to!==d.from)target.classList.add('photo-drag-target',d.from<d.to?'photo-insert-after':'photo-insert-before');
 });
 strip.addEventListener('pointerup',e=>{const d=drag;if(!d||d.id!==e.pointerId)return;const valid=d.held&&d.draft===state&&d.photos.length===state.photos.length&&d.photos.every((p,i)=>state.photos[i]===p);clearDrag();if(valid){e.preventDefault();reorder(d.from,d.to);}});
 strip.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)clearDrag();});
 // Touch starts with implicit capture on the button. Transferring it to the strip
 // emits a bubbling lostpointercapture on that child; this is not a cancelled drag.
 strip.addEventListener('lostpointercapture',e=>{if(e.target===strip&&drag?.id===e.pointerId)clearDrag();});
 for(const event of ['pointerup','pointercancel'])document.addEventListener(event,clearDrag);
 strip.addEventListener('pointerleave',()=>{if(drag&&!drag.held)clearDrag();});
 document.addEventListener('pointerdown',e=>{if(drag&&drag.id!==e.pointerId)clearDrag();},true);
 strip.addEventListener('dragstart',e=>{if(e.target.closest('[data-photo]'))e.preventDefault();});
 strip.addEventListener('click',e=>{if(performance.now()<suppressClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
 strip.addEventListener('contextmenu',e=>{if(e.target.closest('[data-photo]'))e.preventDefault();});
 strip.addEventListener('keydown',e=>{const b=e.target.closest('[data-photo]');if(!b||!e.altKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const i=+b.dataset.photo;reorder(i,i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1));});
 window.addEventListener('blur',clearDrag);window.addEventListener('resize',clearDrag);
 const dragStyle=document.createElement('style');dragStyle.textContent='#photos [data-photo]{touch-action:none;user-select:none;-webkit-user-select:none}#photos [data-photo] img{-webkit-user-drag:none;pointer-events:none}#photos .photo-drag-source{opacity:.55}#photos .photo-insert-before{box-shadow:-4px 0 0 var(--gold,#dcc17b)}#photos .photo-insert-after{box-shadow:4px 0 0 var(--gold,#dcc17b)}body.landscape:not(.desktop-editor) #photos .photo-insert-before{box-shadow:0 -4px 0 var(--gold,#dcc17b)}body.landscape:not(.desktop-editor) #photos .photo-insert-after{box-shadow:0 4px 0 var(--gold,#dcc17b)}.photo-order-ghost img{width:100%;height:100%;object-fit:cover}.photo-order-ghost{overflow:hidden;border:2px solid var(--gold,#dcc17b);border-radius:9px;background:var(--bg)}';document.head.append(dragStyle);
 function apply(id){if(window.PhotoWorks)return PhotoWorks.apply(id);const target=basics.find(t=>t.id===id)?.slots||BoothTemplates.get(id)?.slots||1;if(target*(state.media===5014?2:1)>photoBatchLimit()){toast(`此模板每页需要 ${target*(state.media===5014?2:1)} 张照片，请在电脑或平板大屏上使用`);return;}if(window.EffectBrowser?.kind()!=='templates')window.EffectBrowser?.exit(false);window.LayerEditor?.select(null);const work=()=>{const b=basics.find(t=>t.id===id),booth=BoothTemplates.get(id);state.photoLayout=b?.id||null;state.collageTemplateId=booth?.slots>1?id:null;state.photoBatchTemplate=!b?id:null;state.templateId=!b&&id!=='polaroid'&&!(booth?.slots>1)?id:null;state.mode=booth?.slots>1||b?.slots>1?'collage':id==='polaroid'?'polaroid':state.templateId?'template':'photo';if(state.mode==='collage')state.collageLayout=booth?'booth':b.id.startsWith('grid')?'grid':b.id;for(const p of state.photos)p.templateId=state.templateId;if(multiple()){state.collageBorder??=0;selection();state.active=selection()[0]||0;}};if(window.EditHistory)EditHistory.run(work,'photo-layout',historyOwner());else work();schedule();}
 function openMissing(){const n=missing(),room=photoBatchLimit()-state.photos.length;openSheet('photoMissing','补齐照片',`<p class="hint">当前模板还缺 ${n} 张照片。</p>${room>=n?`<button class="full-button" id="fillPhotoPage">补选 ${n} 张照片</button>`:`<p class="hint">当前屏幕最多 ${photoBatchLimit()} 张照片，请选择照片数量更少的模板，或在大屏上继续编辑。</p>`}<button class="full-button secondary-button" id="chooseAnotherTemplate">选择其他模板</button>`);if($('fillPhotoPage'))$('fillPhotoPage').onclick=()=>{closeSheet();bridge('pick',Math.min(n,room));};$('chooseAnotherTemplate').onclick=()=>TemplateStudio.open();}
 function refresh(){
  $('photoPages')?.remove();
  if(!enabled())return;
  const selected=selection(),multi=multiple(),split=window.PhotoWorks?.split();
  const halves=split&&PhotoWorks.splitHorizontal()?['左','右']:['上','下'];
  $('photos').querySelectorAll('[data-photo]').forEach(b=>{
   b.querySelector('.photo-use')?.remove();
   const i=+b.dataset.photo;
   b.title='点击切换作品 · 拖动调整照片顺序';
   b.classList.toggle('unused-photo',multi&&!selected.includes(i));
   if(!multi&&!split)return;
   const badge=document.createElement('span');badge.className='photo-use';
   let description;
   if(split){
    const page=Math.floor(i/2)+1,half=halves[i%2];
    badge.classList.add('split-position');
    badge.textContent=page+'页·'+half;
    description='第 '+page+' 页 · '+half+'幅';
   }else{
    description=selected.includes(i)?(i===state.active?'当前 · ':'')+'位置 '+(selected.indexOf(i)+1):'未使用';
    badge.textContent=description;
   }
   b.append(badge);b.setAttribute('aria-label',`照片 ${i+1}，${description}，点击编辑此照片的作品`);
  });
  $('dockMeta').textContent=PAPER[state.media][0]+' · '+count()+' 页';$('layoutSummary').textContent=summary();
 }
 normalizeOrder();
 return {normalizeOrder,orderOwner,reorder,multiple,selection,choosePhoto,removeIndex,restoreIndex,basics,enabled,basic,capacity,count,index,missing,pagePhotos,validate,summary,paintBasic,apply,inheritedTemplate,refresh,openMissing,historyOwner};
})();
