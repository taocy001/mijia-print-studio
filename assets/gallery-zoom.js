/* Shared density controls for the photo and playing-card pickers. */
window.GalleryZoom = function(grid, smaller, larger, initial=3, maximum=5, changed=()=>{}) {
 let columns=initial,pinch=null,skipTap=false;
 function size(count){
  columns=Math.max(1,Math.min(maximum,Math.round(count)));
  grid.style.setProperty('--gallery-columns',columns);
  smaller.disabled=columns===maximum;larger.disabled=columns===1;
  changed(columns);
 }
 smaller.onclick=()=>size(columns+1);
 larger.onclick=()=>size(columns-1);
 const span=touches=>Math.hypot(touches[1].clientX-touches[0].clientX,touches[1].clientY-touches[0].clientY);
 grid.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')skipTap=false;});
 grid.addEventListener('touchstart',e=>{
  if(e.touches.length===1){skipTap=false;return;}
  e.preventDefault();skipTap=true;
  pinch=e.touches.length===2?{columns,span:span(e.touches),anchor:e.target.closest('button,label')}:null;
 },{passive:false});
 grid.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length!==2)return;
  e.preventDefault();
  const before=pinch.anchor?.getBoundingClientRect().top;
  size(pinch.columns*pinch.span/Math.max(1,span(e.touches)));
  if(before!==undefined&&grid.scrollHeight>grid.clientHeight)grid.scrollTop+=pinch.anchor.getBoundingClientRect().top-before;
 },{passive:false});
 for(const name of ['touchend','touchcancel'])grid.addEventListener(name,()=>{pinch=null;});
 grid.addEventListener('click',e=>{if(skipTap&&e.detail){e.preventDefault();e.stopImmediatePropagation();}},{capture:true});
 size(initial);
 return {refresh:()=>size(columns),get columns(){return columns;}};
};
