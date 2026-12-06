// Use device orientation, not keyboard height, to choose the editor layout.
(()=>{
 let frame=0;
 const dock=document.querySelector('.dock');
 const dockHeights={portrait:62,desktop:68};
 function measureDock(){
  const mode=document.body.classList.contains('desktop-editor')?'desktop':document.body.classList.contains('landscape')?'landscape':'portrait';
  const measured=dock.getBoundingClientRect().height;if(measured)dockHeights[mode]=measured;
  const height=(dockHeights[mode]||62)+'px';
  if(document.documentElement.style.getPropertyValue('--browser-dock-height')!==height)
   document.documentElement.style.setProperty('--browser-dock-height',height);
 }
 new ResizeObserver(measureDock).observe(dock);
 new MutationObserver(measureDock).observe(document.body,{attributes:true,attributeFilter:['class']});
 const refresh=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{CropEditor.render();LayerEditor.refresh();});};
 window.updateEditorOrientation=()=>{
  const landscape=window.Studio?.landscape?Studio.landscape():screen.orientation?.type.startsWith('landscape')??(innerWidth>innerHeight);
  const changed=document.body.classList.contains('landscape')!==landscape;
  document.body.classList.toggle('landscape',landscape);
  if(changed){window.scrollTo(0,0);if(!landscape)$('paperStage').style.removeProperty('width');}
  measureDock();refresh();
 };
 new ResizeObserver(refresh).observe(document.querySelector('.workspace'));
 new MutationObserver(refresh).observe($('sheet'),{attributes:true,attributeFilter:['hidden']});
 window.addEventListener('resize',updateEditorOrientation);
 window.screen.orientation?.addEventListener('change',updateEditorOrientation);
 updateEditorOrientation();
})();

/* Native cutout rectangles avoid only controls that intersect the camera hole. */
(()=>{
 let frame=0;
 window.updateCameraAvoidance=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
  const native=typeof window.Studio?.displayCutouts==='function';document.body.classList.toggle('native-cutout-aware',native);
  const controls=document.querySelectorAll('.topbar button,#landscapeActions button,.dock button,.editor-controls .photo-item,.editor-controls .add-photo');
  controls.forEach(b=>b.style.removeProperty('translate'));
  if(!native||!document.body.classList.contains('landscape')||document.body.classList.contains('desktop-editor'))return;
  let cuts=[];try{cuts=JSON.parse(Studio.displayCutouts());}catch(e){return;}
  for(const b of controls){const r=b.getBoundingClientRect();if(!r.width||!r.height)continue;for(const c of cuts){if(r.right>c.left-6&&r.left<c.right+6&&r.bottom>c.top-6&&r.top<c.bottom+6){const dx=(c.left+c.right)/2<innerWidth/2?c.right+6-r.left:c.left-6-r.right;b.style.translate=dx+'px 0';break;}}}
 });};
 window.addEventListener('resize',updateCameraAvoidance);window.addEventListener('studio-state',updateCameraAvoidance);
 new MutationObserver(updateCameraAvoidance).observe(document.body,{attributes:true,attributeFilter:['class']});
 updateCameraAvoidance();
})();
