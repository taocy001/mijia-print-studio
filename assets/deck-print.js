/* Full-bleed portrait faces rotate onto the two tear-off panels of a 5014 sheet. */
window.DeckPrint=(()=>{
 const suits=['♠','♥','♣','♦'],scopes={single:'单张',pair:'自由拼两张',rank:'同点数',deck:'全副牌'};
 // The 300 dpi print canvas runs to the tear edge. Inset only the corner labels.
 const cornerInset=5*300/25.4;
 const cache=new Map(),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const validFace=n=>Number.isInteger(n)&&n>=0&&n<54;
 function clean(out,v){
  out.face=validFace(v.face)?v.face:0;
  out.lowerDeck=own(DeckCatalog,v.lowerDeck)?v.lowerDeck:out.style;
  out.lowerFace=validFace(v.lowerFace)?v.lowerFace:1;
  out.scope=own(scopes,v.scope)?v.scope:'single';
 }
 function face(deck,index){
  const row=DeckCatalog[deck].rows[Math.floor(index/4)],s=index%4,joker=index>=52;
  return {deck,index,rank:row.rank,suit:s,mark:joker?(s?'大王':'小王'):suits[s]+row.rank,title:row.faces[s],src:'decks/'+deck+'/'+String(index).padStart(2,'0')+'.webp'};
 }
 function items(c){
  const start=Math.floor(c.face/4)*4;
  if(c.scope==='single')return [face(c.style,c.face)];
  if(c.scope==='pair')return [face(c.style,c.face),face(c.lowerDeck,c.lowerFace)];
  const all=c.scope==='deck',count=all?54:DeckCatalog[c.style].rows[start/4].faces.length;
  return Array.from({length:count},(_,i)=>face(c.style,(all?0:start)+i));
 }
 function fetchArt(item,retry=false){
  let entry=cache.get(item.src);
  if(entry&&!(retry&&entry.failed)){cache.delete(item.src);cache.set(item.src,entry);return entry;}
  const img=new Image();entry={img,loaded:false,failed:false};cache.set(item.src,entry);
  img.src=item.src;
  entry.ready=img.decode().then(()=>{entry.loaded=true;if(state.playCardKind==='deck')schedule();},()=>{entry.failed=true;if(state.playCardKind==='deck')schedule();});
  if(cache.size>10)cache.delete(cache.keys().next().value);
  return entry;
 }
 async function ready(slots){
  await Promise.all(slots.map(async({item})=>{
   const entry=fetchArt(item,true);await entry.ready;
   if(!entry.loaded)throw Error('牌面加载失败：'+DeckCatalog[item.deck].name+' '+item.mark+'，请重试');
  }));
 }
 function corner(ctx,item,width,height){
  const joker=item.index>=52,em=width*(joker?.058:.10);
  const letters=joker?Array.from('JOKER'):[item.rank,suits[item.suit]];
  const bw=(item.rank==='10'?1.45:1.13)*em,bh=joker?5.2*em:1.72*em;
  ctx.save();ctx.translate(cornerInset,cornerInset);
  ctx.fillStyle='#fff4db';ctx.fillRect(0,0,bw,bh);
  ctx.strokeStyle='#786f5a';ctx.lineWidth=Math.max(1,width*.0014);ctx.strokeRect(0,0,bw,bh);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=item.suit%2?'#a22c2c':'#18262b';
  letters.forEach((letter,i)=>{
   const pip=!joker&&i===1;ctx.font='bold '+em*(pip?.74:1)+'px Georgia, serif';
   ctx.fillText(letter,bw/2,em*(joker?i+.58:pip?1.33:.53));
  });
  ctx.restore();
 }
 function draw(ctx,slot){
  const {item,x,y,w,h}=slot,entry=fetchArt(item);
  ctx.save();ctx.translate(x+w,y);ctx.rotate(Math.PI/2);
  if(entry.loaded){
   ctx.drawImage(entry.img,0,0,h,w);corner(ctx,item,h,w);
   ctx.translate(h,w);ctx.rotate(Math.PI);corner(ctx,item,h,w);
  }else{
   ctx.fillStyle='#f1eee6';ctx.fillRect(0,0,h,w);
   ctx.fillStyle='#555';ctx.font='32px sans-serif';ctx.textAlign='center';
   ctx.fillText(entry.failed?'牌面加载失败':'载入牌面…',h/2,w/2);
  }
  ctx.restore();
 }
 const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K','王'];
 const covers={court:45,world:0,history:44,satire:48,huaxia:48,hellas:24,chroncn:32,chronworld:48,verse:24,compute:32};
 const pager=document.createElement('dialog');
 pager.className='deck-gallery';pager.setAttribute('aria-labelledby','deckGalleryTitle');
 pager.innerHTML=`<div class="dg-shell">
  <div class="dg-head"><h2 id="deckGalleryTitle">选牌</h2><button type="button" id="deckCancel" aria-label="取消选牌">×</button></div>
  <div class="dg-scopes" aria-label="打印范围">${Object.entries(scopes).map(([id,v])=>`<button data-deck-scope="${id}">${v}</button>`).join('')}</div>
  <div id="deckLocations" class="dg-slots" aria-label="正在选择的位置"></div>
  <div class="dg-tools"><button id="deckBrowse"></button><div class="dg-zoom"><button id="deckSmaller" aria-label="缩小缩略图">−</button><button id="deckLarger" aria-label="放大缩略图">＋</button></div></div>
  <div id="deckRanks" class="dg-ranks" aria-label="按点数筛选"></div>
  <div id="deckGrid" class="dg-grid" aria-label="牌面"></div>
  <div class="dg-foot"><div id="deckCount" aria-live="polite"></div><button id="deckDone">看排版</button></div>
 </div>`;
 document.body.append(pager);
 const grid=$('deckGrid'),bookKind=()=>books||draft.scope==='deck';
 let draft,slot,book,rankFilter,books,gridKey;
 function target(){return slot==='lower'?{id:draft.lowerDeck,index:draft.lowerFace}:{id:draft.style,index:draft.face};}
 function art(id,index,marked=false){
  const card=face(id,index),x=index%9*12.5,y=Math.floor(index/9)*20;
  const joker=index>=52,mark=joker?'JOKER':card.rank+suits[card.suit];
  const indexClass='dg-mark'+(index%2?' dg-red':'')+(joker?' dg-joker':'');
  return `<span class="dg-art" style="background-image:url('decks/${id}/thumbs.webp');background-position:${x}% ${y}%">${marked?`<span aria-hidden="true" class="${indexClass}">${mark}</span><span aria-hidden="true" class="${indexClass} dg-reverse">${mark}</span>`:''}</span>`;
 }
 function faceTile(index){
  const f=face(book,index);
  return `<button class="dg-tile" data-deck-face="${index}" aria-label="${esc(f.mark+' '+f.title)}">${art(book,index,true)}<span class="dg-caption">${esc(f.title)}</span></button>`;
 }
 function rankTile(row,i){
  return `<button class="dg-tile" data-deck-group="${i}"><span class="dg-quartet">${row.faces.map((_,s)=>art(book,i*4+s)).join('')}</span><span class="dg-caption"><b>${ranks[i]}</b> ${esc(row.title)}</span></button>`;
 }
 function bookTile([id,b]){
  const n=covers[id]??0;
  return `<button class="dg-tile dg-book" data-deck-book="${id}"><span class="dg-stack">${[n+1,n+2,n].map(i=>art(id,i)).join('')}</span><span class="dg-book-title">${esc(b.name)}</span><span class="dg-book-theme">${esc(b.theme)}</span></button>`;
 }
 function selectionTile(pos){
  const lower=pos==='lower',id=lower?draft.lowerDeck:draft.style,index=lower?draft.lowerFace:draft.face;
  return `<button data-deck-slot="${pos}" aria-pressed="${slot===pos}">${art(id,index)}<span><b>${lower?'下幅':'上幅'}</b><small>${esc(DeckCatalog[id].name)} · ${face(id,index).mark}</small></span></button>`;
 }
 function largeTiles(){
  if(!pager.open)return;
  const fullSize=zoom.columns<=2||grid.clientWidth/zoom.columns>200;
  for(const button of grid.querySelectorAll('[data-deck-face]')){
   const art=button.firstElementChild,img=art.querySelector('img');
   if(fullSize&&!img){const full=new Image();full.alt='';full.loading='lazy';full.decoding='async';full.src=face(book,+button.dataset.deckFace).src;art.prepend(full);}
   else if(!fullSize&&img)img.remove();
  }
 }
 const zoom=GalleryZoom(grid,$('deckSmaller'),$('deckLarger'),matchMedia('(min-width:700px)').matches?6:3,6,largeTiles);
 function render(){
  const isBooks=bookKind(),grouped=draft.scope==='rank';
  pager.querySelectorAll('[data-deck-scope]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.deckScope===draft.scope)));
  const locations=$('deckLocations');
  locations.hidden=draft.scope!=='pair';
  if(!locations.hidden)locations.innerHTML=['upper','lower'].map(selectionTile).join('');
  const browse=$('deckBrowse');browse.disabled=draft.scope==='deck';
  browse.textContent=isBooks?'选择牌组':DeckCatalog[book].name;
  browse.setAttribute('aria-label',isBooks?'选择牌组':DeckCatalog[book].name+'，切换牌组');
  if(!isBooks)browse.insertAdjacentHTML('beforeend','<span aria-hidden="true">⌄</span>');
  else if(draft.scope!=='deck')browse.insertAdjacentHTML('beforeend','<span aria-hidden="true">↩</span>');
  const filters=$('deckRanks');filters.hidden=isBooks||grouped;
  for(const b of filters.children)b.setAttribute('aria-pressed',String(+b.dataset.deckRank===rankFilter));
  grid.classList.toggle('dg-books',isBooks);grid.classList.toggle('dg-groups',!isBooks&&grouped);
  const key=isBooks?'books':book+'/'+(grouped?'groups':rankFilter);
  if(key!==gridKey){
   gridKey=key;
   if(isBooks)grid.innerHTML=Object.entries(DeckCatalog).map(bookTile).join('');
   else if(grouped)grid.innerHTML=DeckCatalog[book].rows.map(rankTile).join('');
   else{const start=rankFilter<0?0:rankFilter*4,count=rankFilter<0?54:DeckCatalog[book].rows[rankFilter].faces.length;
    grid.innerHTML=Array.from({length:count},(_,i)=>faceTile(start+i)).join('');}
   grid.scrollTop=0;largeTiles();
  }
  const selected=target();
  for(const tile of grid.children){
   let on;
   if(isBooks)on=tile.dataset.deckBook===(draft.scope==='deck'?draft.style:book);
   else if(grouped)on=selected.id===book&&+tile.dataset.deckGroup===Math.floor(selected.index/4);
   else on=selected.id===book&&+tile.dataset.deckFace===selected.index;
   tile.setAttribute('aria-pressed',String(on));
  }
  const n=items(draft).length;
  $('deckCount').textContent=n+' 张牌 · '+Math.ceil(n/2)+' 张相纸'+(n===1?' · 下幅留空':'');
 }
 $('deckRanks').innerHTML=['全部',...ranks].map((v,i)=>`<button data-deck-rank="${i-1}">${v}</button>`).join('');
 function browseSlot(pos){slot=pos;book=target().id;rankFilter=-1;books=false;render();}
 pager.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='deckCancel'){pager.close();return;}
  if(b.id==='deckDone'){
   Object.assign(PlayCards.config(),draft);state.playCardPage=0;PlayCards.refresh();schedule();pager.close();return;
  }
  if(b.dataset.deckScope){draft.scope=b.dataset.deckScope;browseSlot('upper');return;}
  if(b.dataset.deckSlot){browseSlot(b.dataset.deckSlot);return;}
  if(b.id==='deckBrowse'){books=!books;render();return;}
  if(b.dataset.deckRank!==undefined){rankFilter=+b.dataset.deckRank;render();return;}
  if(b.dataset.deckBook){book=b.dataset.deckBook;rankFilter=-1;books=false;if(draft.scope==='deck')draft.style=book;render();return;}
  if(b.dataset.deckFace!==undefined||b.dataset.deckGroup!==undefined){
   const index=b.dataset.deckFace!==undefined?+b.dataset.deckFace:4*Number(b.dataset.deckGroup);
   if(slot==='lower'){draft.lowerDeck=book;draft.lowerFace=index;}else{draft.style=book;draft.face=index;}
   render();
  }
 });
 function back(){if(books&&draft.scope!=='deck'){books=false;render();}else pager.close();}
 pager.addEventListener('cancel',e=>{e.preventDefault();back();});
 const previousBack=window.goBack;
 window.goBack=()=>{if(pager.open){back();return true;}return previousBack?.()||false;};
 function open(){
  if(pager.open)return;
  if(sheetKind)closeSheet();
  draft={...PlayCards.config()};slot='upper';book=draft.style;rankFilter=-1;books=false;gridKey=null;
  pager.showModal();render();
  grid.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest'});
  $('deckRanks').scrollLeft=0;
 }
 return {clean,face,items,ready,draw,open};
})();
