// Original 5014 jobs 176/177: Y/M/C/K/OC lasted 9.19/9.05/9.05/9.04/8.83 s.
// Between passes the paper returns for about 2.18 s. Ejection took 2.77 s.
window.PrintProcess=(()=>{
 const passes=[
  {code:3018,name:'黄色',ms:9195},{code:3019,name:'品红',ms:9048},
  {code:3020,name:'青色',ms:9046},{code:3036,name:'黑色',ms:9044},
  {code:3021,name:'覆膜',ms:8834}
 ];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let view=null,animation=0,clock=null,container=null;
 function key(j){return [j.token,j.batchIndex||1,(j.previewPage||j).file,j.telemetry?.sheetNumber||Math.max(1,j.telemetry?.device?.['printing-page-number']||1)].join(':');}
 function measuredDuration(media){
  const samples=[];
  for(const job of (native.history||[])){
   const page=job.previewPage||job,device=job.terminalInfo||job.telemetry?.device||job.lastInfo;
   const ms=device?.['print-time'];
   if(job.phase==='done'&&page.media===media&&(page.copies||job.copies||1)===1&&ms>=30000&&ms<=150000)samples.push({at:job.createdAt||0,ms});
  }
  const recent=samples.sort((a,b)=>b.at-a.at).slice(0,5).map(r=>r.ms).sort((a,b)=>a-b);
  return recent.length?recent[Math.floor(recent.length/2)]:media===5009?63322:65428;
 }
 function track(j){
  const t=j.telemetry;
  if(!j.token||j.phase!=='printing'||t?.stage!=='waiting'){clock=null;return;}
  if(clock?.key!==key(j)){
   clock={key:key(j),duration:measuredDuration((j.previewPage||j).media),start:t.sheetStartedAt||t.sampleAt,code:null,stageAt:t.sampleAt,lastPass:-1};
  }
  if(t.sheetStartedAt)clock.start=t.sheetStartedAt;
  const code=t.device?.['printer-sub-state'],pass=passes.findIndex(p=>p.code===code);
  if(code!==clock.code){clock.code=code;clock.stageAt=t.stageStartedAt||t.sampleAt;}
  if(pass>=0)clock.lastPass=pass;
  if(code===3036)clock.sawBlack=true;
 }
 function timeline(duration,hasBlack){
  const indices=hasBlack?[0,1,2,3,4]:[0,1,2,4];
  // Align the last pass and ejection to the measured sheet duration. Most
  // sheet-to-sheet variance in the two reference traces was in paper pickup.
  const eject=2770,rewind=2180,work=indices.reduce((n,i)=>n+passes[i].ms,0)+(indices.length-1)*rewind+eject;
  const scale=Math.min(1,duration/(work+2000));
  let cursor=duration-work*scale;
  const phases=[{code:3015,name:'进纸',from:0,to:cursor,layer:-1}];
  for(const [n,i] of indices.entries()){
   const pass=passes[i],end=cursor+pass.ms*scale;
   phases.push({...pass,from:cursor,to:end,layer:i});cursor=end;
   if(n<indices.length-1){phases.push({code:3025,name:'回纸',from:cursor,to:cursor+rewind*scale,layer:i});cursor+=rewind*scale;}
  }
  phases.push({code:3026,name:'出纸',from:cursor,to:duration,layer:4});
  return phases;
 }
 function position(j,now=Date.now()){
  const t=j.telemetry,d=t?.device;
  if(!clock||clock.key!==key(j)||j.phase!=='printing'||![2,3,4,6].includes(d?.['job-state'])||!Number.isFinite(t.sampleAt))return null;
  // Keep the last sampled position when the connection stops reporting.
  const stale=now-t.sampleAt>8000;
  const at=Math.max(t.sampleAt,Math.min(now,t.sampleAt+8000));
  const duration=clock.duration,hasBlack=duration>=60000||!!clock.sawBlack;
  if(clock.hasBlack!==hasBlack){clock.hasBlack=hasBlack;clock.phases=timeline(duration,hasBlack);}
  const phases=clock.phases;
  const elapsed=Math.max(0,at-clock.start),expected=phases.find(p=>elapsed<p.to)||phases[phases.length-1];
  const observed=phases.find(p=>p.code===clock.code&&(p.code!==3025||p.layer===clock.lastPass));
  const phase=observed||expected;
  const part=Math.min(.999,Math.max(0,(observed?at-clock.stageAt:elapsed-phase.from)/(phase.to-phase.from)));
  return {name:phase.name,code:phase.code,layer:phase.layer,hasBlack,part,percent:Math.min(99,Math.floor(100*(phase.from+part*(phase.to-phase.from))/duration)),stale};
 }
 function stages(source){
  const {width:w,height:h}=source,pixels=source.getContext('2d').getImageData(0,0,w,h),result=[];
  for(let pass=0;pass<4;pass++){
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const d=new ImageData(new Uint8ClampedArray(pixels.data),w,h);
   for(let i=0;i<d.data.length;i+=4){
    const peak=Math.max(d.data[i],d.data[i+1],d.data[i+2]);
    for(let ch=0;ch<3;ch++)d.data[i+ch]=pass>=3-ch&&peak?Math.round(d.data[i+ch]*255/peak):255;
   }
   canvas.getContext('2d').putImageData(d,0,0);result.push(canvas);
  }
  result.push(source);return result;
 }
 function draw(){
  animation=0;
  const v=view;if(!v?.frames)return;
  const j=v.job,pos=position(j),c=v.canvas.getContext('2d'),w=v.canvas.width,h=v.canvas.height;
  const full=v.frames[4];
  c.drawImage(full,0,0);
  if(pos){
   const {layer,code,part}=pos;
   if(!reduced.matches){
    if(layer<0)c.drawImage(v.frames[0],0,0);
    else if(code===3025)c.drawImage(!pos.hasBlack&&layer===2?full:v.frames[layer+1],0,0);
    else if(layer<4){
     c.drawImage(v.frames[layer],0,0);c.save();c.beginPath();c.rect(0,0,w,h*part);c.clip();
     c.drawImage(!pos.hasBlack&&layer===2?full:v.frames[layer+1],0,0);c.restore();
    }else if(code===3021){
     const g=c.createLinearGradient(-w+part*w*3,0,part*w*3,0);
     g.addColorStop(0,'#ffffff00');g.addColorStop(.5,'#ffffff50');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,w,h);
    }
   }
   const label=pos.stale?'正在更新状态':pos.name+' '+Math.floor(100*part)+'%';
   if(v.label.textContent!==label)v.label.textContent=label;
   if(!pos.stale&&!document.hidden&&!reduced.matches)animation=requestAnimationFrame(draw);
  }else v.label.textContent=j.phase==='done'?'打印完成':j.telemetry?.device?.['job-state']===5?'打印暂停':printMessage(j)||'准备打印';
 }
 function clear(){cancelAnimationFrame(animation);animation=0;view?.frame.remove();$('sheet').classList.remove('print-screen');view=null;container=null;}
 function update(job){
  track(job);
  if(!view){if(container&&(job.previewPage||job).file)mount(container,job);return;}
  if(key(job)!==view.key){mount(view.container,job);return;}
  view.job=job;if(!animation)draw();
 }
 function mount(target,job){
  clear();container=target;track(job);const page=job.previewPage||job;if(!page.file||!job.token)return;
  const frame=document.createElement('figure');frame.className='print-process';
  const canvas=document.createElement('canvas'),label=document.createElement('figcaption');
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label','照片打印进度');frame.append(canvas,label);container.prepend(frame);
  const v={container,frame,key:key(job),job,canvas,label,frames:null};view=v;
  $('sheet').classList.add('print-screen');
  printPhotoCanvas(page,true).then(source=>{
   if(view!==v)return;
   v.frames=stages(source);canvas.width=v.frames[0].width;canvas.height=v.frames[0].height;frame.classList.add('loaded');draw();
  }).catch(()=>{if(view===v)clear();});
 }
 function resume(){cancelAnimationFrame(animation);animation=0;draw();}
 document.addEventListener('visibilitychange',resume);reduced.addEventListener('change',resume);
 return {mount,update,clear,position};
})();

/* The job occupies the print action's fixed slot, never the preview layout. */
window.PrintStatus=(()=>{
 const slot=document.createElement('div');slot.id='printActionSlot';const print=$('printBtn'),banner=$('jobBanner');print.before(slot);slot.append(print,banner);
 const action=$('jobAction'),fill=$('jobProgress'),phaseLabel=$('jobPhase'),valueLabel=$('jobValue');
 const names={queued:'等待打印',prepared:'准备打印',creating:'准备打印',uploading:'传输中',printing:'打印中',held:'打印暂停',uncertain:'待核对',blocked:'打印受阻',aborted:'打印失败',rejected:'打印失败'};
 let jobStatus=null,galleryStatus=null;
 function render(){
  const status=jobStatus||galleryStatus;
  banner.hidden=!status;print.hidden=!!status;
  fill.classList.toggle('indeterminate',!!status&&status.percent==null&&!status.problem);
  if(!status)return;
  banner.classList.toggle('job-problem',!!status.problem);
  fill.style.width=(status.percent??100)+'%';
  if(phaseLabel.textContent!==status.name)phaseLabel.textContent=status.name;
  if(valueLabel.textContent!==status.value)valueLabel.textContent=status.value;
  banner.title=status.detail;
  action.setAttribute('aria-label',[status.name,status.value,'查看详情'].filter(Boolean).join('，'));
 }
 function update(job){
  const dismissed=!native.unresolved&&['rejected','aborted'].includes(job.phase)&&failureAcknowledged(job);
  jobStatus=null;
  if(job.token&&!['done','cancelled'].includes(job.phase)&&!dismissed){
   const problem=['held','uncertain','blocked','aborted','rejected'].includes(job.phase);
   const t=job.telemetry;
   const transfer=job.phase==='uploading'||(job.phase==='printing'&&t?.stage==='transfer');
   const connecting=job.phase==='printing'&&!t&&job.progress===0&&job.message==='正在连接打印机';
   const pos=PrintProcess.position(job);
   const name=transfer?'传输中':connecting?'连接中':names[job.phase]||'打印任务';
   const progress=pos?pos.percent:transfer&&t?.stage==='transfer'&&t.totalBytes>0&&Number.isFinite(t.sentBytes)?100*t.sentBytes/t.totalBytes:job.progress;
   const percent=(transfer||job.phase==='printing'&&!connecting)&&Number.isFinite(progress)&&progress>=0?Math.min(100,Math.floor(progress)):null;
   const batch=job.batchCount>1?`${job.batchIndex||1}/${job.batchCount}`:'';
   const value=[batch,percent==null?'':percent+'%'].filter(Boolean).join(' ');
   jobStatus={name,value,percent,problem,detail:pos&&!pos.stale?pos.name+' '+Math.floor(pos.part*100)+'%':printMessage(job)};
  }
  render();
 }
 action.onclick=()=>{if(jobStatus)openJob();else if(galleryStatus)window.BrowserTransport?.openGallery();};
 function setGallery(status){galleryStatus=status;render();}
 return {update,setGallery};
})();
