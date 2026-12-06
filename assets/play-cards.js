/* Printable sets share the existing card editor, physical transport and confirmation. */
window.PlayCards=(()=>{
 const px=300/25.4, catalog=()=>PlayCardData.catalog;
 const active=()=>state.mode==='card'&&catalog().some(c=>c.id===state.playCardKind);
 const spec=()=>catalog().find(c=>c.id===state.playCardKind);
 function config(){state.playCardConfigs=PlayCardData.normalize(state.playCardConfigs||{});return state.playCardConfigs[state.playCardKind]||{};}
 const items=()=>active()?PlayCardData.items(state.playCardKind,config(),state.photos):[];
 const orientation=()=>['memory','task','story'].includes(state.playCardKind)?'landscape':'portrait';
 function plan(){
  const [width,height]=logicalSize(),s=spec(),pages=[];let list;try{list=items();}catch(e){return {pages,totalCards:0,width,height,error:e.message};}
  if(!s)return {pages,totalCards:0,width,height,error:'请选择玩法'};
  if(s.id==='deck'){
   if(state.media!==5014)return {pages,totalCards:list.length,width,height,error:'插画扑克牌使用四寸拼接相纸，请切换相纸'};
   for(let i=0;i<list.length;i+=2)pages.push({items:list.slice(i,i+2).map((item,j)=>({item,x:0,y:j*height/2,w:width,h:height/2}))});
   return {pages,totalCards:list.length,width,height,capacity:2,error:''};
  }
  if(s.id==='poker'){
   const panels=list.map((item,i)=>({item,x:0,y:i*height/2,w:width,h:height/2}));
   return {pages:[{items:panels}],totalCards:2,width,height,capacity:2,error:''};
  }
  const cw=s.widthMM*px,ch=s.heightMM*px,margin=4*px,gap=3*px,split=state.media===5014;
  const regions=split?[{x:0,y:0,w:width,h:height/2},{x:0,y:height/2,w:width,h:height/2}]:[{x:0,y:0,w:width,h:height}];
  const slots=[];
  for(const r of regions){const cols=Math.floor((r.w-margin*2+gap)/(cw+gap)),rows=Math.floor((r.h-margin*2+gap)/(ch+gap));if(cols<1||rows<1)continue;const left=r.x+(r.w-(cols*cw+(cols-1)*gap))/2,top=r.y+(r.h-(rows*ch+(rows-1)*gap))/2;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)slots.push({x:left+x*(cw+gap),y:top+y*(ch+gap),w:cw,h:ch});}
  if(!slots.length)return {pages,totalCards:list.length,width,height,error:`${s.name}成品 ${s.widthMM} × ${s.heightMM} mm，请使用完整六寸${s.heightMM>100?'竖版':''}相纸，或切换方向。`};
  for(let i=0;i<list.length;i+=slots.length)pages.push({items:list.slice(i,i+slots.length).map((item,j)=>({item,...slots[j]}))});
  return {pages,totalCards:list.length,width,height,capacity:slots.length,error:list.length?'':'请先填写内容'};
 }
 function select(kind){
  if(kind&&!catalog().some(c=>c.id===kind))return;
  state.playCardKind=kind;state.playCardPage=0;state.playCardFrom=1;state.playCardTo=1;
  if(kind==='poker'||kind==='deck'){
   state.sixLayout=5014;
   state.media=detectedPaper()===5009||(!detectedPaper()&&state.media===5009)?5009:5014;
  }
  if(kind){state.orientation='auto';config();state.playCardTo=Math.min(12,plan().pages.length)||1;}
  closeSheet();schedule();refresh();if(kind==='deck')DeckPrint.open();
 }
 function paint(ctx,w,h,page=state.playCardPage||0){
  const p=plan();ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
  if(p.error){text(ctx,p.error,w/2,h/2,Math.min(w*.035,42),'#33453d','center','sans-serif',w*.88);return;}
  const i=Math.max(0,Math.min(p.pages.length-1,page));
  for(const slot of p.pages[i].items){if(state.playCardKind==='deck'){DeckPrint.draw(ctx,slot);continue;}ctx.save();ctx.beginPath();ctx.rect(slot.x,slot.y,slot.w,slot.h);ctx.clip();PlayCardArt.draw(ctx,slot.item,slot.x,slot.y,slot.w,slot.h,config());ctx.restore();
   if(state.playCardKind==='poker')continue;
   ctx.save();ctx.strokeStyle='#64716b';ctx.lineWidth=1.3;const d=px*.6,l=px*1.7;ctx.beginPath();for(const x of [slot.x,slot.x+slot.w])for(const y of [slot.y,slot.y+slot.h]){const sx=x===slot.x?-1:1,sy=y===slot.y?-1:1;ctx.moveTo(x+sx*d,y);ctx.lineTo(x+sx*(d+l),y);ctx.moveTo(x,y+sy*d);ctx.lineTo(x,y+sy*(d+l));}ctx.stroke();ctx.restore();
  }
 }
 function summary(p=plan()){return p.error||`${p.totalCards} 张卡片 · ${p.pages.length} 张相纸 · 成品 ${spec().widthMM} × ${spec().heightMM} mm`;}
 function thumbnail(kind,style){if(kind==='deck')return DeckPrint.face('court',45).src;const c=document.createElement('canvas');c.width=240;c.height=180;const ctx=c.getContext('2d');ctx.fillStyle='#f3f0e8';ctx.fillRect(0,0,240,180);const s=catalog().find(c=>c.id===kind),cfg=PlayCardData.normalize(state.playCardConfigs||{})[kind];if(kind==='poker'){
  const pair=PlayCardData.items(kind,style?{style}:cfg);
  c.width=320;c.height=120;
  pair.forEach((panel,i)=>PlayCardArt.draw(ctx,panel,i*160,0,160,120));
  return c.toDataURL('image/png');
 }let item;try{item=PlayCardData.items(kind,cfg,state.photos)[0];}catch(e){item=PlayCardData.items(kind,PlayCardData.defaults(kind),[])[0];}if(item){const scale=Math.min(210/s.widthMM,158/s.heightMM),w=s.widthMM*scale,h=s.heightMM*scale;PlayCardArt.draw(ctx,item,(240-w)/2,(180-h)/2,w,h,cfg);}return c.toDataURL('image/jpeg',.8);}
 function openCatalog(){
  const groups=[...new Set(catalog().map(c=>c.group))];
  openSheet('playCards','卡片玩法',groups.map(g=>`<section class="play-group"><h3>${esc(g)}</h3><div class="play-catalog">${catalog().filter(c=>c.group===g).map(c=>`<button data-play-kind="${c.id}" aria-pressed="${active()&&state.playCardKind===c.id}"><img src="${thumbnail(c.id)}" alt=""><strong>${esc(c.name)}</strong><small>${esc(c.description)}</small></button>`).join('')}</div></section>`).join('')+`<section class="play-group"><h3>原有卡片</h3><div class="play-legacy">${CARD_CATALOG.map(c=>`<button data-play-legacy="${c.id.slice(5)}">${esc(c.name)}</button>`).join('')}</div></section>`);
  $('sheetBody').querySelectorAll('[data-play-kind]').forEach(b=>b.onclick=()=>select(b.dataset.playKind));
  $('sheetBody').querySelectorAll('[data-play-legacy]').forEach(b=>b.onclick=()=>{state.cardStyle=b.dataset.playLegacy;select('');});
 }
 const fields={poker:[['title','上幅题字'],['subtitle','下幅题字']],business:[['name','姓名'],['role','身份／职位'],['phone','电话'],['email','邮箱'],['body','补充信息'],['count','名片数量（2–6）','number']],memory:[['title','卡组名称']],task:[['title','卡组名称'],['lines','每行一个任务','area']],coupon:[['title','券组名称'],['recipient','赠予对象'],['expiry','有效期（可留空）'],['lines','每行一项心愿','area']],bookmark:[['title','姓名或标题'],['body','书签短句','area']],story:[['lines','每行一条：人物｜提示、地点｜提示或事件｜提示','area']],bingo:[['title','活动名称'],['lines','事件词池：每行一项，至少 8 项','area'],['count','玩家卡数量（2–6）','number']]};
 function update(key,value){const c=config();c[key]=value;state.playCardConfigs=PlayCardData.normalize(state.playCardConfigs);state.playCardPage=0;state.playCardFrom=1;state.playCardTo=Math.min(12,plan().pages.length)||1;schedule();refresh();}
 function openContent(){
  const c=config(),kind=state.playCardKind;if(kind==='deck'){DeckPrint.open();return;}
  const seriesPicker=kind==='poker'?'<div class="play-catalog poker-series">'+Object.entries(PlayCardData.pokerSeries).map(([id,series])=>`<button data-play-style="${id}" aria-pressed="${id===c.style}"><img src="${thumbnail('poker',id)}" alt=""><strong>${series.name}</strong></button>`).join('')+'</div>':'';
  const styles=kind==='business'?[['clean','简约商务'],['creative','照片社交']]:kind==='task'?[['chores','家务'],['date','约会'],['party','聚会挑战']]:null;
  openSheet('playContent',spec().name,seriesPicker+`<p class="hint">${esc(spec().rule)}</p>${styles?`<div class="play-legacy">${styles.map(([id,name])=>`<button data-play-style="${id}" aria-pressed="${c.style===id}">${name}</button>`).join('')}</div>`:''}`+(fields[kind]||[]).map(([key,label,type])=>`<label class="field"><span>${label}</span>${type==='area'?`<textarea data-play-field="${key}" rows="6" maxlength="1800">${esc(key==='lines'?PlayCardData.lines(kind,c).join('\n'):c[key]||'')}</textarea>`:`<input data-play-field="${key}" type="${type==='number'?'number':'text'}" ${type==='number'?'min="2" max="6"':'maxlength="100"'} placeholder="${kind==='poker'?esc(PlayCardData.pokerSeries[c.style].titles[key==='title'?0:1]):''}" value="${esc(c[key]??'')}">`}</label>`).join('')+(kind==='poker'?'':`<p class="hint">照片可在下方照片栏添加；沿用最多 6 张照片。${kind==='memory'?'无照片时使用图形牌面。':''}</p>`)+(kind==='bingo'?'<button class="full-button" id="playShuffle">重新生成排列</button>':''));
  $('sheetBody').querySelectorAll('[data-play-field]').forEach(el=>el.oninput=()=>update(el.dataset.playField,el.type==='number'?+el.value:el.value));
  $('sheetBody').querySelectorAll('[data-play-style]').forEach(b=>b.onclick=()=>{update('style',b.dataset.playStyle);if(kind==='task')update('lines','');openContent();});
  if($('playShuffle'))$('playShuffle').onclick=()=>{update('seed',(Number(config().seed)||1)+1);openContent();};
 }
 function openPages(){
  if(['poker','deck'].includes(state.playCardKind)){openContent();return;}
  const p=plan(),total=p.pages.length;openSheet('playPages','页面与打印范围',`<p class="hint">${esc(summary(p))}</p><p class="hint">${esc(spec().rule)} 单面打印，沿外侧标记手工裁切。${['poker','memory'].includes(state.playCardKind)?'翻牌游戏请使用外观一致的背面。':''}</p>`+(total?`<div class="play-page-grid">${p.pages.map((_,i)=>`<button data-play-page="${i}" aria-pressed="${i===(state.playCardPage||0)}">第 ${i+1} 页<br><small>${p.pages[i].items.length} 张卡</small></button>`).join('')}</div><div class="play-range"><label>从第 <input id="playFrom" type="number" min="1" max="${total}" value="${Math.min(total,state.playCardFrom||1)}"> 页</label><label>至第 <input id="playTo" type="number" min="1" max="${total}" value="${Math.min(total,state.playCardTo||1)}"> 页</label></div><p class="hint">每批最多 12 张相纸。打印份数表示该范围的套数；预览打印会列出本批全部页面。</p><button id="playCurrentOnly" class="full-button secondary-button">只打印当前页</button>`:''));
  $('sheetBody').querySelectorAll('[data-play-page]').forEach(b=>b.onclick=()=>{state.playCardPage=+b.dataset.playPage;schedule();openPages();});
  for(const [id,key] of [['playFrom','playCardFrom'],['playTo','playCardTo']])if($(id))$(id).onchange=e=>{state[key]=Math.max(1,Math.min(total,Math.floor(+e.target.value)||1));e.target.value=state[key];schedule();};
  if($('playCurrentOnly'))$('playCurrentOnly').onclick=()=>{state.playCardFrom=state.playCardTo=(state.playCardPage||0)+1;openPages();schedule();};
 }
 async function preparePages(){
  const p=plan();if(p.error)throw Error(p.error);
  const pair=state.playCardKind==='poker';
  const deck=state.playCardKind==='deck',selection=deck?JSON.stringify(config()):null;
  const from=pair||deck?1:state.playCardFrom||1,to=deck?p.pages.length:pair?1:state.playCardTo||Math.min(12,p.pages.length);
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>p.pages.length)throw Error('请选择有效的打印页范围');
  if(!deck&&to-from+1>12)throw Error('每批最多打印 12 页，请在“排版”中缩小页范围');
  for(const page of p.pages.slice(from-1,to))for(const {item} of page.items){if(Number.isInteger(item.photoIndex)){const photo=state.photos[item.photoIndex];if(!photo||!images.has(photo.src))throw Error('卡片照片尚未载入，请重新添加照片后再打印');}}
  const pages=[];for(let i=from-1;i<to;i++){if(deck){
    await DeckPrint.ready(p.pages[i].items);
    if(!active()||state.playCardKind!=='deck'||JSON.stringify(config())!==selection||state.media!==5014)throw Error('选牌已更改，请重新预览');
   }
   const result=await prepareSinglePrintPages(i);for(const page of result){page.title=deck?p.pages[i].items.map(({item})=>DeckCatalog[item.deck].name+' '+item.mark).join(' ／ '):pair?PlayCardData.pokerSeries[config().style].name:`${spec().name} · 第 ${i+1}/${p.pages.length} 页 · ${p.pages[i].items.length} 张卡`;pages.push(page);}}
  return pages;
 }
 const pager=document.createElement('div');pager.id='playCardPager';pager.hidden=true;pager.innerHTML='<button id="playPrevious" aria-label="上一页">‹</button><button id="playPageLabel"></button><button id="playNext" aria-label="下一页">›</button>';$('photos').before(pager);
 $('playPageLabel').onclick=openPages;
 for(const [id,delta] of [['playPrevious',-1],['playNext',1]])$(id).onclick=()=>{state.playCardPage=Math.max(0,Math.min(plan().pages.length-1,(state.playCardPage||0)+delta));schedule();refresh();};
 function refresh(){pager.hidden=!active();if(!active())return;
  const pair=state.playCardKind==='poker';pager.classList.toggle('poker-sheet',pair||state.playCardKind==='deck');
  $('playPrevious').hidden=$('playNext').hidden=pair;
  if(pair){state.playCardPage=0;$('playPageLabel').textContent=PlayCardData.pokerSeries[config().style].name+' · 换牌面';return;}
  const p=plan();state.playCardPage=Math.max(0,Math.min(Math.max(0,p.pages.length-1),state.playCardPage||0));$('playPageLabel').textContent=p.error?'查看相纸要求':`${spec().name} · 第 ${state.playCardPage+1}/${p.pages.length} 页 · ${p.totalCards} 张卡`;$('playPrevious').disabled=!state.playCardPage;$('playNext').disabled=state.playCardPage>=p.pages.length-1;}
 document.addEventListener('click',e=>{if(state.mode!=='card')return;const b=e.target.closest('[data-type-tool]');if(!b)return;const k=b.dataset.typeTool;if(k==='style'||active()&&['content','page'].includes(k)){e.preventDefault();e.stopImmediatePropagation();if(k==='style')openCatalog();else if(k==='content')openContent();else openPages();}},true);
 window.addEventListener('studio-state',refresh);
 return {active,select,config,items,plan,paint,orientation,openCatalog,openContent,openPages,preparePages,refresh};
})();
