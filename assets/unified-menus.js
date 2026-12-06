/* One anchored menu system; existing feature callbacks remain the source of behavior. */
(()=>{
 const type=$('typeTabs'),more=document.createElement('nav');more.id='moreMenu';more.hidden=true;more.setAttribute('aria-label','更多功能');document.body.append(more);
 const menus=[type,more],buttons=[$('typeMenuBtn'),$('menuBtn')];
 menus.forEach((m,i)=>{m.classList.add('editor-menu');buttons[i].setAttribute('aria-controls',m.id);buttons[i].setAttribute('aria-expanded','false');buttons[i].setAttribute('aria-haspopup','true');});
 for(const b of type.children){const name=b.textContent;b.innerHTML=icon(b.dataset.printType)+'<span>'+esc(name)+'</span><span class="menu-check" aria-hidden="true">'+icon('check')+'</span>';}
 function close(focus=false){menus.forEach((m,i)=>{if(focus&&!m.hidden)buttons[i].focus();m.hidden=true;buttons[i].setAttribute('aria-expanded','false');});}
 function place(m,trigger){
  const r=trigger.getBoundingClientRect(),landscape=document.body.classList.contains('landscape')&&!document.body.classList.contains('desktop-editor');
  m.style.maxHeight='calc(100dvh - 16px - var(--safe-top) - var(--safe-bottom))';m.hidden=false;
  const h=m.getBoundingClientRect().height;
  m.style.left=`clamp(calc(8px + var(--safe-left)), ${landscape?r.right+8:r.left}px, calc(100vw - 256px - var(--safe-right)))`;
  m.style.top=`clamp(calc(8px + var(--safe-top)), ${Math.min(landscape?r.top:r.bottom+6,innerHeight-h-8)}px, calc(100dvh - ${h+8}px - var(--safe-bottom)))`;
 }
 function show(m,b){if(!m.hidden){close();return false;}close();window.EditHistory?.commit();window.EffectBrowser?.exit(false);closeSheet();place(m,b);b.setAttribute('aria-expanded','true');return true;}
 buttons[0].onclick=()=>show(type,buttons[0]);
 const buildMore=buttons[1].onclick;
 function detail(kind,title,row){openSheet(kind,title,'');$('sheetBody').append(row);$('settingsBack').hidden=true;}
 buttons[1].onclick=()=>{
  if(!more.hidden){close();return;}
  close();window.EffectBrowser?.exit(false);buildMore();
  const rows=[...$('sheetBody').children];more.replaceChildren();
  for(const row of rows){
   if(row.tagName==='BUTTON'){
    const action=row.onclick;if(!action)continue;
    if(row.id==='menuAirprint'){
     const b=document.createElement('button');b.id='menuAirprintEntry';b.innerHTML=icon('printer')+'<span>AirPrint 排版</span>'+icon('chevron');
     b.onclick=()=>{close();detail('airprint','AirPrint 排版',row);const p=document.createElement('p');p.className='hint';p.textContent='仅影响其他设备通过 AirPrint 发送的任务，不改变当前作品排版。';$('sheetBody').append(p);};more.append(b);
    }else{row.onclick=e=>{close();action.call(row,e);};more.append(row);}
   }else if(row.classList.contains('copies-row')||row.querySelector('#idDateToggle')){
    const project=!!row.querySelector('#saveProject'),date=!!row.querySelector('#idDateToggle'),title=project?'作品文件':date?'证件照日期标注':'打印份数',kind=project?'projectActions':date?'idDate':'copies';
    const b=document.createElement('button');b.id='menu-'+kind;b.innerHTML=icon(date?'calendar':'copy')+'<span>'+title+'</span>'+icon('chevron');b.onclick=()=>{close();detail(kind,title,row);};more.append(b);
   }
  }
  closeSheet();place(more,buttons[1]);buttons[1].setAttribute('aria-expanded','true');
 };
 document.addEventListener('pointerdown',e=>{if(!menus.some(m=>m.contains(e.target))&&!buttons.some(b=>b.contains(e.target)))close();},true);
 document.addEventListener('keydown',e=>{const m=menus.find(m=>!m.hidden);if(!m)return;if(e.key==='Escape'){e.preventDefault();close(true);return;}const all=[...m.querySelectorAll('button:not(:disabled)')];if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;e.preventDefault();const i=all.indexOf(document.activeElement),n=e.key==='Home'?0:e.key==='End'?all.length-1:e.key==='ArrowDown'?(i+1)%all.length:(i-1+all.length)%all.length;all[n]?.focus();});
 window.addEventListener('resize',()=>close());window.addEventListener('blur',()=>close());
 const back=window.goBack;window.goBack=()=>{if(menus.some(m=>!m.hidden)){close();return true;}return back();};
 const open=window.openSheet;window.openSheet=(kind,...args)=>{close();open(kind,...args);if(['device','history','sharing','coat','copies','projectActions','idDate','airprint'].includes(kind))$('settingsBack').hidden=true;};
})();
