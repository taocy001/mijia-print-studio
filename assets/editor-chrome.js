/* Composition tools stay off the photograph; object tools retain their existing behavior. */
window.EditorChrome=(()=>{
 const rotateIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="10" width="13" height="13" rx="1.6" fill="currentColor"/><path d="M21 10V7.5C21 4.5 19 3 16 3h-2M17 1l-3 2 3 2"/></svg>';
 const mirrorIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18M5 2 3 4l2 2M19 2l2 2-2 2"/><path fill="currentColor" d="M10.5 9 2 22h8.5ZM13.5 9 22 22h-8.5Z"/></svg>';
 const host=$('editorToolbar');document.querySelector('.editor-controls').prepend(host);host.innerHTML='<div class="editor-head"><span id="editorContext" hidden></span></div>';
 host.querySelector('.editor-head').append($('photoTools'));
 for(const id of ['compare','zoomIn','zoomOut','reset'])$(id).hidden=true;
 const rotate=$('rotate');rotate.innerHTML=rotateIcon;rotate.title='逆时针旋转 90°';rotate.setAttribute('aria-label','逆时针旋转照片90度');
 const mirror=document.createElement('button');mirror.id='mirrorPhoto';mirror.innerHTML=mirrorIcon;mirror.title='水平镜像';mirror.setAttribute('aria-label','水平镜像当前照片');rotate.before(mirror);
 mirror.onclick=()=>{if(!canAdjustPhoto())return;EditHistory.run(()=>{const p=active();p.mirror=!p.mirror;p.x=-(p.x||0);p.facePending=false;CropEditor.unlockDisplay();schedule();});};
 function closeCrop(){refresh();}
 const actionRail=document.createElement('aside');actionRail.id='landscapeActions';actionRail.setAttribute('aria-label','相纸与照片操作');document.querySelector('.app').append(actionRail);
 function place(){const side=document.body.classList.contains('landscape')&&!document.body.classList.contains('desktop-editor'),parent=side?actionRail:document.querySelector('.editor-controls');if(host.parentElement!==parent)parent.prepend(host);}
 window.addEventListener('resize',place);
 new MutationObserver(place).observe(document.body,{attributes:true,attributeFilter:['class']});
 function refresh(){place();const enabled=canAdjustPhoto();host.hidden=!!LayerEditor.selected()||(!enabled&&!EffectBrowser.active()&&document.body.classList.contains('desktop-editor'));rotate.disabled=mirror.disabled=!enabled;mirror.setAttribute('aria-pressed',String(!!active()?.mirror));}
 const menu=$('menuBtn').onclick;$('menuBtn').onclick=()=>{menu();if(state.mode==='id'){$('sheetBody').insertAdjacentHTML('beforeend',`<label class="coat-switch"><span>证件照标注制作日期</span><input id="idDateToggle" type="checkbox" ${state.idPrintDate?'checked':''}></label>`);$('idDateToggle').onchange=e=>{state.idPrintDate=e.target.checked?new Date().toLocaleDateString('sv-SE'):null;schedule();};}};
 let layoutFrame=0,lastHeight=-1;new ResizeObserver(()=>{const height=host.hidden?0:host.getBoundingClientRect().height;if(height===lastHeight)return;lastHeight=height;document.documentElement.style.setProperty('--editor-action-height',height+'px');cancelAnimationFrame(layoutFrame);layoutFrame=requestAnimationFrame(()=>{CropEditor.render();LayerEditor.refresh();});}).observe(host);
 refresh();return {refresh,closeCrop};
})();
