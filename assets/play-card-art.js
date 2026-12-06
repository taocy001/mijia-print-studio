/* Printable play cards. Each draw is deterministic and confined to its trim box. */
window.PlayCardArt=(()=>{
 const ink='#18313b',muted='#47606a',red='#b83044',gold='#d7a74d';
 function hash(value){let n=0;for(const c of String(value||''))n=(n*31+c.codePointAt(0))>>>0;return n;}
 function round(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,Math.max(0,Math.min(r,w/2,h/2)));if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.stroke();}}
 function label(c,text,x,y,size,color=ink,align='left',weight=600){c.font=`${weight} ${size}px sans-serif`;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(String(text??''),x,y);}
 function lines(c,value,width){const result=[];for(const paragraph of String(value??'').split('\n')){let line='';for(const char of paragraph){if(line&&c.measureText(line+char).width>width){result.push(line);line=char;}else line+=char;}result.push(line);}return result;}
 function block(c,value,x,y,w,h,size,color=ink,align='left',weight=500){
  if(!value||w<=0||h<=0)return;c.save();c.beginPath();c.rect(x,y,w,h);c.clip();let font=size,rows=[];
  for(let i=0;i<9;i++){c.font=`${weight} ${font}px sans-serif`;rows=lines(c,value,w);if(rows.length*font*1.35<=h||font<=size*.76)break;font*=.96;}
  const count=Math.max(1,Math.floor(h/(font*1.35)));rows=rows.slice(0,count);if(lines(c,value,w).length>count&&rows.length){let last=rows.at(-1);while(last&&c.measureText(last+'…').width>w)last=last.slice(0,-1);rows[rows.length-1]=last+'…';}
  c.fillStyle=color;c.textAlign=align;c.textBaseline='top';rows.forEach((s,i)=>c.fillText(s,align==='center'?x+w/2:align==='right'?x+w:x,y+i*font*1.35));c.restore();
 }
 function suit(c,value,x,y,size,color){c.save();c.translate(x,y);c.scale(size,size);c.fillStyle=color;c.beginPath();
  if(value==='♥'||value==='hearts'||value==='heart'){c.moveTo(0,.48);c.bezierCurveTo(-.95,-.1,-.4,-.7,0,-.25);c.bezierCurveTo(.4,-.7,.95,-.1,0,.48);}
  else if(value==='♦'||value==='diamonds'||value==='diamond'){c.moveTo(0,-.5);c.lineTo(.38,0);c.lineTo(0,.5);c.lineTo(-.38,0);c.closePath();}
  else if(value==='♣'||value==='clubs'||value==='club'){for(const [a,b] of [[0,-.25],[-.23,.05],[.23,.05]]){c.moveTo(a+.25,b);c.arc(a,b,.25,0,Math.PI*2);}c.moveTo(-.13,.48);c.lineTo(0,.06);c.lineTo(.13,.48);}
  else {c.moveTo(0,-.5);c.bezierCurveTo(-.22,-.22,-.8,.15,-.3,.3);c.quadraticCurveTo(-.1,.35,0,.12);c.quadraticCurveTo(.1,.35,.3,.3);c.bezierCurveTo(.8,.15,.22,-.22,0,-.5);c.moveTo(-.14,.5);c.lineTo(0,.12);c.lineTo(.14,.5);}
  c.fill();c.restore();
 }
 function scene(c,x,y,w,h,seed=0){
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.fillStyle=['#e6efe7','#e8eef4','#f4eadc','#ede6ef'][seed%4];c.fillRect(x,y,w,h);
  c.fillStyle=gold;c.beginPath();c.arc(x+w*.72,y+h*.25,Math.min(w,h)*.13,0,7);c.fill();
  c.fillStyle='#a6c4b2';c.beginPath();c.moveTo(x,y+h);c.lineTo(x,y+h*.64);c.quadraticCurveTo(x+w*.3,y+h*.3,x+w*.57,y+h*.73);c.lineTo(x+w,y+h*.44);c.lineTo(x+w,y+h);c.fill();
  c.fillStyle='#416d64';c.beginPath();c.moveTo(x,y+h);c.lineTo(x,y+h*.84);c.quadraticCurveTo(x+w*.55,y+h*.5,x+w,y+h*.82);c.lineTo(x+w,y+h);c.fill();c.restore();
 }
 function picture(c,item,x,y,w,h){
  const p=Number.isInteger(item.photoIndex)?state.photos[item.photoIndex]:null;
  if(p&&typeof images!=='undefined'&&images.has(p.src)){drawPhoto(c,p,x,y,w,h);return true;}
  scene(c,x,y,w,h,hash(item.title));return false;
 }
 function star(c,x,y,r,fill,points=5){c.beginPath();for(let i=0;i<points*2;i++){const a=i*Math.PI/points-Math.PI/2,s=i%2?r*.46:r;c.lineTo(x+Math.cos(a)*s,y+Math.sin(a)*s);}c.closePath();c.fillStyle=fill;c.fill();}
 // Each illustration is composed on a four-inch landscape panel.
 function poker(c,item,w,h){
  const second=item.panel===1;
  const palettes={
   sail:['#192e48','#274e68','#76b8b4','#fff0c8','#eab767'],
   post:['#f8d9ac','#853f48','#c75a4e','#ffefd1','#688779'],
   grove:second?['#e6aa68','#453f36','#a7593e','#ffdd9f','#6a7048']:['#cfddba','#244b43','#599175','#ffebbe','#d98163'],
   stars:['#302e53','#535477','#a5c9bc','#ffe7b8','#e8ae70']
  };
  const [sky,dark,middle,light,accent]=palettes[item.series];
  const night=['sail','stars'].includes(item.series),letter=night?light:dark;
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  c.save();
  const scale=Math.min(w/400,h/300);
  c.translate((w-400*scale)/2,(h-300*scale)/2);c.scale(scale,scale);
  function path(d,fill,stroke,width=1){
   const p=new Path2D(d);
   if(fill){c.fillStyle=fill;c.fill(p);}
   if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
  }
  function disc(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();}
  function pip(x,y,size,color){suit(c,item.suit,x,y,size,color);}
  function twinkle(x,y,r){path('M '+x+' '+(y-r)+' q 0 '+r+' '+r+' '+r+' q -'+r+' 0 -'+r+' '+r+' q 0 -'+r+' -'+r+' -'+r+' q '+r+' 0 '+r+' -'+r,light);}
  function waves(y,color){
   for(let i=0;i<3;i++)for(let j=0;j<8;j++){
    const x=j*58-18+(i%2)*19;
    path('M '+x+' '+(y+i*9)+' q 10 -4 21 0 t 20 0',null,color,1.3);
   }
  }
  if(item.series==='sail'){
   disc(second?96:276,second?78:72,second?31:36,light);
   for(const [x,y,r] of [[84,57,3],[163,41,2],[330,46,3],[126,107,2],[294,124,2]])twinkle(x,y,r);
   if(!second){
    path('M -120 206 Q 30 177 86 191 T 205 190 T 322 183 T 520 185 V 340 H -120 Z',dark);
    path('M 232 57 V 197',null,accent,3);
    path('M 232 58 L 263 67 L 232 74 Z',accent);
    pip(191,132,112,light);
    path('M 230 88 Q 239 139 280 173 L 236 173 Z',middle);
    path('M 146 185 Q 201 192 288 177 L 265 201 Q 213 212 167 202 Z',accent);
    path('M 174 193 Q 223 198 263 186',null,dark,2);
   }else{
    path('M 520 147 Q 339 154 294 193 Q 234 189 210 207 Q 124 213 61 204 Q 6 201 -120 218 V 340 H 520 Z',dark);
    path('M 274 99 L 100 141 L 100 160 L 274 107 Z','#f0c680');
    path('M 265 114 L 283 114 L 293 191 L 254 191 Z',light);
    path('M 262 138 L 286 129 L 288 145 L 259 155 Z',accent);
    path('M 264 114 V 99 H 284 V 114 Z',accent,dark,2);
    pip(274,93,30,light);
    path('M 239 192 L 303 187 L 326 202 L 221 207 Z',middle);
    path('M 112 186 L 126 158 L 126 186 Z M 129 170 L 144 185 L 129 185 Z',light);
    path('M 104 190 H 150 L 139 197 H 115 Z',accent);
   }
   waves(216,middle);
  }else if(item.series==='post'){
   for(const [x,y,s] of [[68,81,1],[285,56,.74],[312,133,.65]]){
    c.save();c.translate(x,y);c.scale(s,s);path('M 0 0 Q 5 -14 19 -10 Q 33 -35 47 -9 Q 64 -13 72 0 Z',light);c.restore();
   }
   path('M -120 193 Q 6 144 94 178 T 245 169 T 520 157 V 340 H -120 Z','#d79a73');
   path('M -120 231 Q 43 187 112 196 T 259 183 T 520 174 V 340 H -120 Z',accent);
   if(!second){
    pip(201,100,123,middle);
    path('M 194 61 Q 169 78 200 146 M 210 61 Q 234 78 204 146',null,'#eda287',2);
    path('M 179 134 L 192 164 M 218 134 L 207 164',null,dark,2);
    path('M 184 159 H 213 L 209 178 H 189 Z',dark);
    path('M 136 156 Q 130 181 104 183 T 58 198',null,light,1.5);
    c.save();c.translate(104,166);c.rotate(-.2);path('M -14 -9 H 14 V 9 H -14 Z',light,dark);path('M -14 -9 L 0 1 L 14 -9',null,dark);c.restore();
   }else{
    path('M 198 141 H 209 V 219 H 198 Z',dark);
    path('M 163 144 V 106 Q 163 78 191 78 H 244 Q 268 78 268 102 V 144 Z',middle);
    path('M 161 144 V 105 Q 163 79 185 79 Q 208 79 208 104 V 144 Z',dark);
    path('M 167 127 L 150 106 L 183 91 L 198 116 Z',light);path('M 151 106 L 173 111 L 183 92',null,middle,2);
    pip(237,111,26,light);
    path('M 263 90 V 53 H 287 L 280 61 L 287 69 H 264',null,dark,3);
    for(const x of [100,122,300,326]){path('M '+x+' 203 q -5 -18 3 -31',null,dark,2);disc(x+3,171,4,light);}
   }
  }else if(item.series==='grove'){
   disc(292,67,32,light);
   path('M -120 172 Q 15 140 89 162 Q 203 192 268 155 Q 358 125 520 167 V 340 H -120 Z',accent);
   path('M -120 205 Q 47 171 141 195 T 324 179 T 520 197 V 340 H -120 Z',dark);
   for(const [x,y,size] of [[111,149,48],[300,143,62],[75,159,30]]){
    path('M '+x+' '+y+' v 32',null,dark,4);pip(x,y,size,middle);
   }
   path('M 196 185 L 200 94 L 205 94 L 209 185 Z',dark);
   pip(202,107,122,middle);pip(200,90,63,second?accent:'#76a385');
   path('M 202 167 V 95 M 202 140 L 183 120 M 204 128 L 220 107',null,dark,2.4);
   if(!second){
    disc(249,192,13,light);disc(256,178,7,light);
    path('M 253 176 Q 243 149 249 151 Q 256 155 257 176 M 257 176 Q 255 147 261 150 Q 265 160 261 177',light);
    disc(259,178,1.2,dark);disc(235,190,4,light);
   }else{
    path('M 235 195 Q 248 175 268 186 Q 264 173 272 166 L 275 176 L 282 168 L 282 181 L 289 186 L 278 192 Q 267 207 235 195 Z',middle);
    path('M 252 193 Q 229 191 230 169 Q 212 197 247 201 Z',accent);
    path('M 230 169 Q 223 178 224 185 L 229 181 L 232 183 Z',light);
   }
   for(const [x,y] of [[80,216],[144,208],[187,225],[286,215],[319,202]])path('M '+x+' '+y+' l -3 -5 m 3 5 l 4 -7',null,light,1.4);
  }else{
   const points=[[86,95],[142,70],[199,94],[246,53],[293,82],[328,52]];
   path(points.map(([x,y],i)=>(i?'L ':'M ')+x+' '+y).join(' '),null,middle,1.2);
   for(const [n,[x,y]] of points.entries()){if(n===3||n===0)pip(x,y,n===3?36:16,light);else disc(x,y,2.5,accent);}
   for(const [x,y,r] of [[95,57,2],[181,39,3],[288,119,3],[322,144,2],[124,133,2]])twinkle(x,y,r);
   path('M -120 203 Q 5 157 91 178 T 231 179 T 348 155 T 520 172 V 340 H -120 Z',dark);
   if(!second){
    c.save();c.translate(206,147);c.rotate(-.46);
    path('M -48 -6 H -18 V -11 H 25 V -16 H 50 V 15 H 25 V 10 H -18 V 5 H -48 Z',middle,light,1.5);
    path('M 43 -16 H 50 V 15 H 43 Z',accent);c.restore();
    path('M 205 150 L 178 209 M 205 150 L 227 209 M 204 155 V 208',null,accent,4);
   }else{
    path('M 175 176 Q 178 125 222 123 Q 263 126 270 176 Z',middle,light,2);
    path('M 173 176 H 273 V 202 H 173 Z',accent);path('M 222 124 Q 202 148 204 175 L 215 175 Q 215 148 229 125 Z',dark);
    path('M 156 202 H 291 L 304 210 H 145 Z',middle);pip(244,188,14,dark);
   }
   waves(221,middle);
  }
  // Type stays inside the panel even on square stock. Bleed the foreground band.
  const band=night?sky:second&&item.series==='grove'?dark:light,caption=night||band===dark?light:dark;
  path('M -120 239 H 520 V 400 H -120 Z',band);
  label(c,item.rank,24,26,23,letter,'center',700);pip(24,52,17,letter);
  path('M 20 250 H 43',null,night?accent:middle,2);
  block(c,item.title,20,258,324,32,21,caption,'left',700);
  pip(369,270,24,night?accent:middle);
  c.restore();
 }
 function business(c,item,w,h,config={}){
  const u=Math.min(w,h),m=u*.085,has=config.style==='creative';c.fillStyle=has?'#e8efe9':'#f6f4ec';c.fillRect(0,0,w,h);c.fillStyle=ink;c.fillRect(0,0,w*.035,h);c.fillStyle=gold;c.fillRect(m,h-m*.8,w*.18,u*.018);
  const tw=has?w*.62-m:w-m*2;if(has){c.save();round(c,w*.7,m,w*.3-m,h*.48,u*.02,null);c.clip();picture(c,item,w*.7,m,w*.3-m,h*.48);c.restore();}
  block(c,item.title,m,m,tw,h*.24,u*.145,ink,'left',750);block(c,item.subtitle,m,h*.34,tw,h*.16,u*.065,muted);
  c.strokeStyle='#b3beb9';c.lineWidth=u*.006;c.beginPath();c.moveTo(m,h*.57);c.lineTo(w-m,h*.57);c.stroke();block(c,item.body,m,h*.65,w-m*2,h*.25,u*.063,ink);
 }
 function memory(c,item,w,h){
  const u=Math.min(w,h),m=u*.08;round(c,m/2,m/2,w-m,h-m,u*.07,'#fffdf6','#b7c6bf');
  if(Number.isInteger(item.photoIndex)){c.save();round(c,m,m,w-m*2,h-m*2,u*.04,null);c.clip();picture(c,item,m,m,w-m*2,h-m*2);c.restore();return;}
  // The identity comes from the pair's content, never its position in the pack.
  const n=hash(item.pairKey||item.symbol||item.body||item.title),cx=w/2,cy=h*.46,r=u*.24,colors=['#bd4450','#356e82','#bf8934','#477f60'],shape=item.symbol||'star';
  if(shape==='star')star(c,cx,cy,r,colors[n%4],5);
  else if(shape==='heart')suit(c,'♥',cx,cy,r*1.8,colors[n%4]);
  else if(shape==='diamond')suit(c,'♦',cx,cy,r*1.9,colors[n%4]);
  else{c.fillStyle=colors[n%4];c.beginPath();if(shape==='triangle'){c.moveTo(cx,cy-r);c.lineTo(cx+r,cy+r*.85);c.lineTo(cx-r,cy+r*.85);c.closePath();}else if(shape==='square')c.rect(cx-r*.8,cy-r*.8,r*1.6,r*1.6);else c.arc(cx,cy,r,0,7);c.fill();}
  block(c,item.title,m,h*.8,w-m*2,h*.12,u*.065,ink,'center',700);
 }
 function task(c,item,w,h){
  const u=Math.min(w,h),m=u*.09;c.fillStyle='#f5ecdc';c.fillRect(0,0,w,h);c.fillStyle='#d8653f';c.fillRect(0,0,w,h*.17);label(c,'抽到就行动',m,h*.085,u*.065,'#fffdf6');
  label(c,String((item.index||0)+1).padStart(2,'0'),w-m,h*.085,u*.065,'#fffdf6','right');
  block(c,item.title,m,h*.24,w-m*2,h*.28,u*.125,ink,'left',750);block(c,item.body||item.subtitle,m,h*.56,w-m*2,h*.24,u*.075,ink);
  c.lineWidth=u*.008;round(c,m,h-m-u*.065,u*.065,u*.065,u*.012,null,ink);label(c,'挑战完成',m+u*.1,h-m-u*.032,u*.055,muted);
 }
 function coupon(c,item,w,h){
  const u=Math.min(w,h),m=u*.09;c.fillStyle='#f7e7e7';c.fillRect(0,0,w,h);c.strokeStyle='#ba737a';c.lineWidth=u*.008;c.setLineDash([u*.018,u*.018]);c.beginPath();c.moveTo(w*.78,m);c.lineTo(w*.78,h-m);c.stroke();c.setLineDash([]);
  block(c,item.title,m,m,w*.65-m,h*.13,u*.065,red,'left',700);block(c,item.body,m,h*.27,w*.65-m,h*.33,u*.105,ink,'left',750);block(c,item.subtitle,m,h*.67,w*.65-m,h*.22,u*.055,muted);
  c.save();c.translate(w*.89,h*.36);c.rotate(Math.PI/2);label(c,'心意兑换券',0,0,u*.065,red,'center');c.restore();
  c.lineWidth=u*.008;round(c,w*.89-u*.045,h*.72,u*.09,u*.09,u*.012,'#fffdf6',red);block(c,'已兑现',w*.8,h*.85,w*.18,h*.08,u*.04,muted,'center');
 }
 function bookmark(c,item,w,h){
  const u=Math.min(w,h),m=u*.1;picture(c,item,0,0,w,h*.58);c.fillStyle='#fbf7ec';c.fillRect(0,h*.58,w,h*.42);c.fillStyle=gold;c.fillRect(m,h*.62,w*.3,u*.025);
  block(c,item.title,m,h*.66,w-m*2,h*.13,u*.13,ink,'left',700);block(c,item.body||item.subtitle,m,h*.81,w-m*2,h*.14,u*.075,muted);
 }
 function story(c,item,w,h){
  const u=Math.min(w,h),m=u*.09,category=item.title||'故事线索',n=['人物','地点','事件'].indexOf(category),colors=['#435d9b','#478271','#b85840'],accent=colors[n<0?0:n];c.fillStyle='#fff9ed';c.fillRect(0,0,w,h);c.fillStyle=accent;c.fillRect(0,0,w*.035,h);
  round(c,m,m,w*.48,u*.16,u*.08,accent);block(c,category,m+u*.03,m+u*.04,w*.42,u*.09,u*.065,'#fff','center',650);
  star(c,w-m-u*.055,m+u*.08,u*.05,gold,5);
  if(Number.isInteger(item.photoIndex)){picture(c,item,m,h*.25,w-m*2,h*.28);block(c,item.body,m,h*.6,w-m*2,h*.24,u*.105,ink,'center',750);}
  else{c.strokeStyle=accent;c.lineWidth=u*.012;c.beginPath();c.moveTo(m,h*.3);c.lineTo(m+u*.12,h*.3);c.stroke();block(c,item.body,m,h*.4,w-m*2,h*.36,u*.13,ink,'left',750);}
  block(c,item.subtitle,m,h*.88,w-m*2,h*.07,u*.045,muted,'center');
 }
 function bingo(c,item,w,h){
  const u=Math.min(w,h),m=u*.07;c.fillStyle='#fffdf6';c.fillRect(0,0,w,h);block(c,item.title||'派对宾果',m,m,w-m*2,h*.12,u*.1,ink,'center',750);
  const top=h*.22,cw=(w-m*2)/3,ch=(h*.69)/3,values=Array.isArray(item.cells)?item.cells:[];
  for(let i=0;i<9;i++){const x=m+(i%3)*cw,y=top+Math.floor(i/3)*ch;c.lineWidth=u*.006;round(c,x+u*.006,y+u*.006,cw-u*.012,ch-u*.012,u*.016,i%2?'#f4f3e9':'#e8f0e9','#a4b7ae');block(c,typeof values[i]==='object'?(values[i]?.title||values[i]?.text||''):values[i]||'',x+cw*.08,y+ch*.12,cw*.84,ch*.62,u*.052,ink,'center',600);round(c,x+cw*.43,y+ch*.79,u*.047,u*.047,u*.007,'#fffdf6','#647a70');}
  block(c,item.subtitle||'完成一行、一列或对角线',m,h*.94,w-m*2,h*.05,u*.035,muted,'center');
 }
 const renderers={poker,business,memory,task,coupon,bookmark,story,bingo};
 function draw(c,item,x,y,w,h,config={}){if(!item||w<=0||h<=0)return;const track=typeof photoFrameTransform!=='undefined',previous=track?photoFrameTransform:null;c.save();try{c.translate(x,y);if(track)photoFrameTransform=previous?previous.translate(x,y):new DOMMatrix().translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();c.fillStyle='#fffdf6';c.fillRect(0,0,w,h);c.lineWidth=Math.min(w,h)*.006;c.lineCap='round';(renderers[item.kind]||business)(c,item,w,h,config);}finally{if(track)photoFrameTransform=previous;c.restore();}}
 return {draw};
})();
