/* Original object-led templates. One geometry drives paint, crop, hit test and coat. */
window.StoryTemplates=(()=>{
 const specs=[
 ['waffle','今天格外甜','food',1,'round','#fff1d6','#643d2d','#d99446','把好心情烤得金黄'],
 ['bento','双人快乐便当','food',2,'round','#e8eee1','#345b49','#82a58b','装满今天的小确幸'],
 ['portal','银河任意门','imagination',1,'arch','#22283f','#f1e6cd','#aca2df','推开门就是另一个宇宙'],
 ['observatory','双星观测站','imagination',2,'ellipse','#e5e9f2','#3d4f75','#8197c0','发现两颗闪闪发光的星'],
 ['palette','小小艺术家','kids',1,'ellipse','#fae8d7','#73533f','#dcae7d','今天的颜色由你决定'],
 ['kite','放飞两朵快乐','kids',2,'round','#e4eff2','#3c6972','#79b4be','把风也装进口袋'],
 ['cassette','把今天录下来','life',1,'round','#f1e1d7','#684b4e','#c09091','这一面是我们的好时光'],
 ['vending','快乐自动贩卖机','life',2,'round','#e3ece6','#315b50','#7da899','投一枚微笑 · 取两份快乐'],
 ['shell','珍藏一颗海风','nature',1,'ellipse','#f4e7df','#82605a','#d6a8a0','你是海边捡到的宝藏'],
 ['tent','山野双人营地','nature',2,'arch','#e6ebdf','#495f4d','#91a17c','今晚和星星一起露营'],
 ['gift','拆开就是你','party',1,'round','#f6e4e7','#884d60','#d091a6','今日惊喜 · 请亲手拆封'],
 ['balloon','快乐正在升空','party',2,'ellipse','#ede5f3','#69537f','#b29acb','两份笑容 · 一起起飞'],
 ['postage','寄给未来的自己','art',1,'wave','#e9e6de','#4e625c','#93aaa0','这一刻值得盖章收藏'],
 ['origami','折一页好时光','art',2,'comicLeft','#f0e6d8','#675746','#bda482','把平凡折成特别']
 ];
 const catalog=specs.map(([key,name,group,slots,shape,bg,ink,accent,caption])=>({id:'booth-story-'+key,style:'booth-story-'+key,version:5,key,names:{zh:name},group,category:group,slots,shape,bg,ink,accent,caption}));
 function frames(w,h,e){
  const compact=[5009,5014].includes(state.media),u=Math.min(w,h),m=u*.045,g=u*.045,top=h*(compact?.09:.105),H=h*(compact?.82:.78),W=w-2*m;
  const cells=e.slots===1?[[m,top,W,H]]:w>h?[[m,top,(W-g)/2,H],[m+(W+g)/2,top,(W-g)/2,H]]:[[m,top,W,(H-g)/2],[m,top+(H+g)/2,W,(H-g)/2]];
  return cells.map(([x,y,cw,ch],i)=>{const angle=compact?0:({'kite':[-3,3],'origami':[-4,4],'gift':[-3],'postage':[3]}[e.key]?.[i]||0)*Math.PI/180,ratio=Math.max(.78,Math.min(1.45,cw/ch)),c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));let fw=Math.min(cw,ch*ratio),fh=fw/ratio;const k=Math.min(cw/(fw*1.16*c+fh*1.24*s),ch/(fh*1.24*c+fw*1.16*s));fw*=k;fh*=k;return{x:x+(cw-fw)/2,y:y+(ch-fh)/2,w:fw,h:fh,shape:e.shape,angle};});
 }
 const available=(e,w,h)=>(![5009,5014].includes(state.media)||e.slots===1)&&frames(w,h,e).every(f=>Math.min(f.w,f.h)*(e.shape==='ellipse'?.8:e.shape==='arch'?.82:.94)>=310&&Math.max(f.w/f.h,f.h/f.w)<=1.5);
 const box=(c,x,y,w,h,r,col)=>{c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
 const oval=(c,x,y,rx,ry,col)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();};
 const line=(c,x,y,X,Y,col,l=.012)=>{c.strokeStyle=col;c.lineWidth=l;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();};
 const poly=(c,p,col)=>{c.fillStyle=col;c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();};
 function object(c,f,e,i){c.save();PhotoWindows.transform(c,f);c.translate(f.x,f.y);c.scale(f.w,f.h);const a=e.accent,k=e.ink,bg=e.bg,cream='#fff8e9';
  if(e.key==='waffle'){box(c,-.06,-.09,1.12,1.18,.09,a);for(let j=0;j<7;j++){const t=.02+j*.16;box(c,t,-.075,.09,.06,.01,k+'66');box(c,t,1.02,.09,.06,.01,k+'66');box(c,-.055,t,.045,.10,.01,k+'66');box(c,1.01,t,.045,.10,.01,k+'66');}oval(c,.85,-.06,.07,.045,'#c86457');}
  else if(e.key==='bento'){box(c,-.06,-.08,1.12,1.16,.08,a);box(c,-.025,-.03,1.05,1.06,.04,cream);for(let j=0;j<4;j++)oval(c,.3+j*.13,1.045,.038,.022,['#e7b65f','#d87969','#729b69','#d0a481'][j]);line(c,.05,-.055,.95,-.055,k,.012);}
  else if(e.key==='portal'){box(c,-.07,-.10,1.14,1.20,.30,a);box(c,-.035,-.06,1.07,1.12,.28,'#d3c1f0');oval(c,1.045,.64,.014,.025,'#f5db8d');for(let j=0;j<5;j++)oval(c,.1+j*.19,-.075,.012,.014,cream);}
  else if(e.key==='observatory'){oval(c,.5,.5,.56,.58,a);c.strokeStyle=k;c.lineWidth=.018;c.beginPath();c.ellipse(.5,.5,.535,.55,0,0,Math.PI*2);c.stroke();for(let j=0;j<12;j++){const t=j*Math.PI/6;oval(c,.5+Math.cos(t)*.548,.5+Math.sin(t)*.568,.012,.012,cream);}box(c,.31,1.06,.38,.035,.01,k);}
  else if(e.key==='palette'){oval(c,.5,.5,.565,.58,a);for(let j=0;j<6;j++){const t=j*Math.PI/3;oval(c,.5+Math.cos(t)*.535,.5+Math.sin(t)*.54,.029,.029,['#dd786b','#e3b94f','#6ca58c','#77a8bc','#ac91c6','#f2dcc5'][j]);}line(c,.15,-.08,.82,-.04,k,.014);}
  else if(e.key==='kite'){poly(c,[[.5,-.1],[1.06,.5],[.5,1.10],[-.06,.5]],a);box(c,-.025,-.02,1.05,1.04,.015,cream);poly(c,[[.42,1.07],[.58,1.07],[.5,1.12]],k);line(c,.5,1.07,.59,1.10,k,.009);}
  else if(e.key==='cassette'){box(c,-.07,-.1,1.14,1.20,.06,a);box(c,-.025,-.045,1.05,1.09,.025,cream);for(const x of [.07,.93]){oval(c,x,1.055,.033,.024,k);oval(c,x,1.055,.014,.011,bg);}box(c,.28,1.035,.44,.04,.01,k);for(const x of [-.04,1.04])for(const y of [-.06,1.06])oval(c,x,y,.009,.009,k);}
  else if(e.key==='vending'){box(c,-.07,-.10,1.14,1.20,.055,a);box(c,-.025,-.04,1.05,1.08,.025,cream);for(let j=0;j<3;j++)oval(c,.39+j*.11,-.07,.02,.02,j===i?'#e6bf60':k);box(c,.25,1.04,.5,.045,.015,k);}
  else if(e.key==='shell'){for(let j=0;j<9;j++){const t=Math.PI+j*Math.PI/8;oval(c,.5+Math.cos(t)*.49,.48+Math.sin(t)*.49,.075,.10,a);}oval(c,.5,.5,.55,.56,a);poly(c,[[.28,1.04],[.72,1.04],[.5,1.12]],a);oval(c,.5,1.07,.03,.025,cream);}
  else if(e.key==='tent'){poly(c,[[-.07,1.08],[.5,-.11],[1.07,1.08]],a);box(c,-.03,.38,1.06,.67,.03,a);poly(c,[[-.07,1.08],[.06,.77],[.06,1.08]],k);poly(c,[[1.07,1.08],[.94,.77],[.94,1.08]],k);line(c,.5,-.1,.5,-.04,cream,.018);}
  else if(e.key==='gift'){box(c,-.06,-.06,1.12,1.14,.035,a);box(c,.43,-.09,.14,1.18,.01,k);box(c,-.07,-.065,1.14,.09,.02,a);oval(c,.38,-.065,.12,.045,k);oval(c,.62,-.065,.12,.045,k);oval(c,.5,-.06,.04,.04,cream);}
  else if(e.key==='balloon'){oval(c,.5,.5,.55,.57,a);poly(c,[[.46,1.04],[.54,1.04],[.58,1.10],[.42,1.10]],a);line(c,.5,1.08,.52,1.12,k,.008);oval(c,.13,.15,.025,.05,cream);}
  else if(e.key==='postage'){box(c,-.06,-.06,1.12,1.12,.01,a);for(let j=0;j<12;j++){const t=j/11;oval(c,t,-.06,.023,.018,bg);oval(c,t,1.06,.023,.018,bg);oval(c,-.06,t,.018,.023,bg);oval(c,1.06,t,.018,.023,bg);}line(c,.08,-.025,.9,-.025,cream,.008);}
  else if(e.key==='origami'){poly(c,[[-.06,-.06],[1.04,-.09],[1.07,1.07],[-.04,1.09]],a);poly(c,[[.78,-.08],[1.04,-.09],[1.05,.16]],cream);poly(c,[[-.04,.83],[.18,1.08],[-.04,1.09]],k);line(c,.78,-.08,1.05,.16,k,.008);}
  c.restore();
 }
 function paint(c,photos,x,y,w,h,e){const u=Math.min(w,h),compact=[5009,5014].includes(state.media);c.save();c.translate(x,y);c.fillStyle=e.bg;c.fillRect(0,0,w,h);c.lineCap='round';c.lineJoin='round';
  // A restrained scene supports the object rather than repeating one dotted border.
  c.save();c.globalAlpha=.16;
  if(e.group==='imagination'){c.strokeStyle=e.accent;c.lineWidth=u*.002;for(let i=0;i<3;i++){c.beginPath();c.ellipse(w*.85,h*.12,u*(.20+i*.08),u*(.12+i*.05),-.5,0,Math.PI*2);c.stroke();}for(let i=0;i<23;i++){const xx=((i*37)%101)/100*w,yy=((i*61)%103)/102*h;oval(c,xx,yy,u*.003,u*.003,e.ink);}}
  else if(e.group==='nature'){poly(c,[[0,h*.75],[w*.3,h*.62],[w*.65,h*.83],[w,h*.68],[w,h],[0,h]],e.accent);poly(c,[[0,h*.88],[w*.45,h*.74],[w,h*.91],[w,h],[0,h]],e.ink);}
  else if(e.group==='party'){for(let i=0;i<16;i++){const xx=((i*31)%101)/100*w,yy=((i*43)%97)/96*h;c.save();c.translate(xx,yy);c.rotate(i);box(c,0,0,u*.035,u*.009,u*.004,i%2?e.accent:e.ink);c.restore();}}
  else if(e.group==='art'){c.strokeStyle=e.accent;c.lineWidth=u*.001;for(let xx=0;xx<w;xx+=u*.055){c.beginPath();c.moveTo(xx,0);c.lineTo(xx,h);c.stroke();}for(let yy=0;yy<h;yy+=u*.055){c.beginPath();c.moveTo(0,yy);c.lineTo(w,yy);c.stroke();}}
  else if(e.group==='kids'){for(let i=0;i<4;i++){c.strokeStyle=['#de9d6d','#d18589','#8aaa83','#8eb4c1'][i];c.lineWidth=u*.018;c.beginPath();c.arc(w*.95,h*.03,u*(.12+i*.026),Math.PI*.45,Math.PI*1.45);c.stroke();}}
  else if(e.group==='food'){for(let i=0;i<11;i++){oval(c,w*(i%2?.98:.02),h*(.09+i*.082),u*.035,u*.017,e.accent);}}
  else {c.strokeStyle=e.accent;c.lineWidth=u*.002;c.setLineDash([u*.008,u*.012]);c.strokeRect(w*.02,h*.02,w*.96,h*.96);c.setLineDash([]);}
  c.restore();
  frames(w,h,e).forEach((f,i)=>{object(c,f,e,i);c.save();PhotoWindows.transform(c,f);c.strokeStyle='#fff9ee';c.lineWidth=u*.006;c.stroke(PhotoWindows.trace(c,f));c.restore();c.save();c.translate(-x,-y);drawPhoto(c,photos[i],x+f.x,y+f.y,f.w,f.h,'cover',{shape:f.shape,angle:f.angle});c.restore();});
  c.fillStyle=e.ink;c.textAlign='center';c.textBaseline='middle';c.font=`600 ${u*(compact?.025:.042)}px StudioHappy,sans-serif`;c.fillText(e.names.zh,w/2,h*(compact?.05:.045),w*.84);c.font=`500 ${u*(compact?.018:.022)}px sans-serif`;c.fillText(e.caption,w/2,h*(compact?.95:.955),w*.84);c.restore();
 }
 return{catalog,frames,available,paint};
})();
