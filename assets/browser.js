(()=>{
 if(window.Studio)return;
 document.documentElement.classList.add("browser-client");
 document.getElementById("photoStorageHint").textContent="照片保存在提供打印服务的设备";
 let cached={permission:true,device:{},history:[],message:'正在连接共享服务'},refreshing=false;
 const emit=(type,value)=>window.nativeEvent?.({type,value});
 async function request(path,data,raw=false){
  const options=data===undefined?{}:{method:'POST',headers:{'Content-Type':raw?'application/octet-stream':'application/json'},body:raw?data:JSON.stringify(data)};
  const r=await fetch('/api/'+path,{...options,credentials:'same-origin'});
  if(r.status===401){
   if(!galleryWaiting&&!galleryBatch){location.reload();throw Error('请重新配对');}
   galleryPair.hidden=false;throw Error('请重新配对，然后回到此页继续导入');
  }
  const value=await r.json();if(!r.ok||value.error)throw Error(value.error||'共享服务请求失败');return value;
 }
 async function refresh(fresh=false){if(refreshing){if(fresh){await refreshing;return refresh();}return refreshing;}refreshing=(async()=>{try{cached=await request('state');}catch(e){cached={...cached,device:{...cached.device,connected:false},busy:true,message:'共享服务已断开，请检查提供服务的设备'};}finally{refreshing=false;}})();return refreshing;}
 function action(name){return request(name,{}).then(refresh).catch(e=>emit('toast',e.message));}
 const galleryInput=document.getElementById('galleryInput'),galleryDialog=document.getElementById('galleryImport');
 const galleryStatus=document.getElementById('galleryStatus'),galleryChoices=document.getElementById('galleryChoices');
 const galleryContinue=document.getElementById('galleryContinue'),galleryBack=document.getElementById('galleryBack'),galleryPair=document.getElementById('galleryPair');
 const maxPhotoBytes=25*1024*1024;
 let galleryWaiting=false,galleryLimit=0,galleryBatch=null,galleryController=null,refreshGalleryChoices=null;

 const sizing=document.getElementById('gallerySizing'),smaller=document.getElementById('gallerySmaller'),larger=document.getElementById('galleryLarger');
 const galleryZoom=GalleryZoom(galleryChoices,smaller,larger);
 let galleryPhase='';
 function openGallery(){if(galleryBatch&&!galleryDialog.open)galleryDialog.showModal();}
 function updateGalleryStatus(){
  if(!galleryBatch){window.PrintStatus?.setGallery(null);return;}
  const selected=galleryBatch.filter(item=>item.selected),done=selected.filter(item=>item.photo).length;
  const uploading=galleryPhase==='上传',value=selected.length?done+'/'+selected.length:'';
  window.PrintStatus?.setGallery({name:galleryPhase,value,percent:uploading&&selected.length?done*100/selected.length:galleryPhase==='待选择'?0:null,
   problem:['导入受阻','已暂停'].includes(galleryPhase),detail:uploading?'已上传 '+done+' / '+selected.length+' 张照片':galleryStatus.textContent});
 }
 function pick(limit){
  if(galleryBatch){openGallery();return;}if(limit<1)return;
  galleryLimit=limit;galleryWaiting=true;
  galleryInput.value='';galleryInput.multiple=limit>1;galleryPair.hidden=true;
  try{galleryInput.click();}catch{galleryWaiting=false;emit('toast','无法打开相册，请重试');}
 }
 function galleryRoom(){
  return Math.max(0,Math.min(galleryLimit,photoBatchLimit()-state.photos.length));
 }
 function closeGallery(){
  for(const item of galleryBatch){
   if(item.previewURL)URL.revokeObjectURL(item.previewURL);
   if(item.photo&&!state.photos.some(p=>p.src===item.photo.src))images.delete(item.photo.src);
  }
  galleryBatch=null;refreshGalleryChoices=null;galleryInput.value='';galleryChoices.replaceChildren();galleryDialog.close();updateGalleryStatus();
 }
 function reviewGallery(message,phase='待选择'){
  galleryPhase=phase;openGallery();sizing.hidden=false;galleryZoom.refresh();
  galleryChoices.replaceChildren();
  const update=()=>{
   const room=galleryRoom();
   const count=galleryBatch.filter(item=>item.selected).length;
   galleryStatus.textContent=message+' 已勾选 '+count+' 张，本次可导入 '+room+' 张。';
   galleryContinue.disabled=!count||count>room;updateGalleryStatus();
  };
  for(const [index,item] of galleryBatch.entries()){
   const label=document.createElement('label'),check=document.createElement('input');
   check.type='checkbox';check.checked=item.selected;check.disabled=item.file.size>maxPhotoBytes;
   check.onchange=()=>{item.selected=check.checked;update();};
   const thumb=document.createElement('img');thumb.alt='';thumb.loading='lazy';thumb.decoding='async';
   if(!check.disabled){item.previewURL??=URL.createObjectURL(item.file);thumb.src=item.previewURL;}
   const name=document.createElement('span');name.textContent=(index+1)+'. '+(item.file.name||'照片')+(item.error?' · '+item.error:item.ready?' · 已就绪':'');
   label.append(check,thumb,name);
   galleryChoices.append(label);
  }
  galleryContinue.textContent=phase==='导入受阻'||galleryBatch.some(item=>item.error&&item.file.size<=maxPhotoBytes)?'重试并导入所选照片':'导入所选照片';
  galleryContinue.hidden=false;galleryBack.hidden=false;galleryBack.textContent='放弃本次选择';refreshGalleryChoices=update;update();
 }
 async function uploadGalleryItem(item,signal){
  // A paused POST might already be on the server. Keep its promise and receipt
  // so resuming can join that same upload instead of sending the file twice.
  if(!item.upload){
   item.upload=request('upload',item.file,true)
    .then(photo=>{item.photo=photo;if(galleryBatch?.includes(item))updateGalleryStatus();})
    .finally(()=>{item.upload=null;});
  }
  let pause;
  const paused=new Promise(resolve=>{pause=resolve;signal.addEventListener('abort',pause,{once:true});});
  try{await Promise.race([item.upload,paused]);}finally{signal.removeEventListener('abort',pause);}
 }
 async function importGallery(){
  if(galleryController||!galleryBatch)return;
  const selected=galleryBatch.filter(item=>item.selected);
  if(!selected.length||selected.length>galleryRoom()){reviewGallery('请调整勾选的照片。');return;}
  const controller=new AbortController(),draft=state;galleryController=controller;galleryPhase='上传';updateGalleryStatus();
  refreshGalleryChoices=null;sizing.hidden=true;galleryChoices.replaceChildren();galleryContinue.hidden=true;galleryBack.textContent='暂停导入';galleryBack.disabled=false;
  try{
   for(const [index,item] of selected.entries()){
    if(controller.signal.aborted)break;
    if(item.ready)continue;
    const progress='已选 '+selected.length+' 张 · 第 '+(index+1)+' / '+selected.length+' 张';
    try{
     if(!item.photo){
      galleryStatus.textContent=progress+'，正在上传…';
      await uploadGalleryItem(item,controller.signal);
      if(controller.signal.aborted)break;
     }
     galleryStatus.textContent=progress+'，正在准备预览…';
     await loadPhoto(item.photo,controller.signal);item.ready=true;item.error='';
    }catch(error){
     if(controller.signal.aborted)break;
     item.error=item.photo?'预览未载入，可重试':error.message||'上传失败，可重试';
    }
   }
   if(controller.signal.aborted){reviewGallery('已暂停，选择仍保留。','已暂停');return;}
   if(selected.some(item=>!item.ready)){reviewGallery('部分照片未就绪。可重试，或取消勾选失败项。','导入受阻');return;}
   if(draft!==state){reviewGallery('当前作品已切换，请确认是否导入到此作品。');return;}
   if(selected.length>galleryRoom()){reviewGallery('当前可用位置已变化。');return;}
   galleryBack.disabled=true;galleryStatus.textContent='正在将 '+selected.length+' 张照片加入编辑器…';
   const added=await addPhotos(selected.map(item=>item.photo),true);
   if(added?.length!==selected.length||!added.every(p=>state.photos.includes(p)))throw Error('部分照片未加入编辑器，请检查可用位置并重试。');
   render();save();closeGallery();
  }catch(error){
   // A late editor error can occur after some photos were appended.
   galleryBatch=galleryBatch.filter(item=>{const retained=!item.photo||!state.photos.some(p=>p.src===item.photo.src);if(!retained&&item.previewURL)URL.revokeObjectURL(item.previewURL);return retained;});
   if(galleryBatch.length)reviewGallery(error.message||'导入未完成，选择仍保留。','导入受阻');
   else{closeGallery();emit('toast',error.message||'请检查已导入的照片');}
  }finally{galleryController=null;galleryBack.disabled=false;}
 }
 function receiveGallery(){
  if(!galleryWaiting||!galleryInput.files.length)return;
  const files=Array.from(galleryInput.files);galleryWaiting=false;
  const room=galleryRoom();let remaining=room;
  galleryBatch=files.map(file=>{
   const tooLarge=file.size>maxPhotoBytes,selected=!tooLarge&&remaining>0;
   if(selected)remaining--;
   return {file,selected,error:tooLarge?'超过单张 25 MB 上限':''};
  });
  reviewGallery('已选 '+files.length+' 张，可双指调整缩略图。');
 }
 // Keep the input in the document throughout the system picker. Some mobile
 // browsers restore focus before dispatching change; consume a result only once.
 galleryInput.addEventListener('input',receiveGallery);
 galleryInput.addEventListener('change',receiveGallery);
 galleryInput.addEventListener('cancel',()=>{receiveGallery();galleryWaiting=false;});
 window.addEventListener('focus',()=>{if(galleryWaiting)setTimeout(receiveGallery,0);});
 window.addEventListener('resize',()=>refreshGalleryChoices?.());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&galleryWaiting)receiveGallery();});
 document.getElementById('galleryCollapse').onclick=()=>galleryDialog.close();
 galleryContinue.onclick=importGallery;
 galleryBack.onclick=()=>{if(galleryController)galleryController.abort();else closeGallery();};
 galleryDialog.addEventListener('cancel',e=>{e.preventDefault();if(galleryController&&!galleryBack.disabled)galleryController.abort();});

 function pickTexture(){
  const input=document.createElement('input');input.type='file';input.accept='image/*';input.hidden=true;document.body.append(input);
  input.oncancel=()=>input.remove();
  input.onchange=async()=>{
   const file=input.files[0];input.remove();if(!file)return;
   emit('loading',true);
   try{if(file.size>maxPhotoBytes)throw Error('单张照片不能超过 25 MB');await emit('texture',[await request('upload',file,true)]);}
   catch(e){await emit('texture',[]);emit('toast',e.message);}finally{emit('loading',false);}
  };input.click();
 }
 const captureKey=()=> (window.STUDIO_DRAFT_KEY||'liuying-draft')+'-capture-result';let captureResult=null,capturePicking=false;
 try{captureResult=JSON.parse(localStorage.getItem(captureKey())||'null');}catch{}
 async function captureReady(){const result=captureResult;if(!result)return capturePicking;try{if(result.photos.length)await emit('photos',result.photos);}finally{await emit('captureFinished',result.finished);}return true;}
 function captureAck(id){if(captureResult?.finished.id!==id)return JSON.stringify({ok:true});try{localStorage.removeItem(captureKey());}catch{return JSON.stringify({error:'拍摄记录确认失败，可稍后恢复'});}captureResult=null;return JSON.stringify({ok:true});}
 function capture(limit){
  if(limit<1)return JSON.stringify({error:'最多保留 12 张照片'});
  if(capturePicking||captureResult)return JSON.stringify({error:'请先完成或恢复上次拍摄'});
  const id=randomId(),input=document.createElement('input');input.type='file';input.accept='image/*';input.setAttribute('capture','environment');let finished=false;capturePicking=true;
  const finish=async(value,photos=[])=>{if(finished)return;finished=true;capturePicking=false;captureResult={photos,finished:{id,...value}};try{localStorage.setItem(captureKey(),JSON.stringify(captureResult));}catch{}await captureReady();};
  input.oncancel=()=>finish({cancelled:true});input.onchange=async()=>{const file=input.files[0];if(!file){await finish({cancelled:true});return;}
   try{if(file.size>25*1024*1024)throw Error('单张照片不能超过 25 MB');const photo=await request('upload',file,true);await finish({},[{...photo,captureId:id}]);}
   catch(e){await finish({error:e.message||'无法读取拍摄照片'});}
  };try{input.click();}catch{capturePicking=false;return JSON.stringify({error:'无法打开相机或图片选择器'});}return JSON.stringify({ok:true,id});
 }
 window.Studio={
  state:()=>JSON.stringify(cached),landscape:()=>innerWidth>innerHeight&&innerWidth<1000,
  capture,captureReady,captureAck,pick,pickTexture,connect:()=>action('connect'),release:()=>action('release'),airprintLayout:splice=>request('airprint-layout',{splice}).then(refresh).catch(e=>emit('toast',e.message)),
  bluetoothSettings:()=>emit('toast','请在提供服务的设备上打开蓝牙设置'),
  cutout:source=>{setTimeout(()=>request('cutout',{source}).then(v=>emit('cutout',{source,images:v.images})).catch(e=>emit('cutoutError',{source,message:e.message})),0);return '{"ok":true}';},
  printBatch:async payload=>{try{const pages=JSON.parse(payload);const key=pendingPrint.requestId||(pendingPrint.requestId=randomId());const result=await request('print',{requestId:key,pages});await refresh();return JSON.stringify(result);}catch(e){return JSON.stringify({error:e.message});}},
  reprint:async payload=>{try{const result=await request('reprint',JSON.parse(payload));await refresh();return JSON.stringify(result);}catch(e){return JSON.stringify({error:e.message});}},
  reconcile:()=>action('reconcile'),cancel:()=>{if(confirm('取消自己的当前打印任务？'))action('cancel');},discardPrepared:()=>action('cancel'),resolveUnknown:()=>emit('toast','请在提供服务的设备上检查并处理未知任务')
 };
 function randomId(){const b=new Uint8Array(16);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');}
 let queueRequest=0;
 async function openQueue(){
  if(!native.canManageQueue)return;
  const serial=++queueRequest,current=()=>serial===queueRequest&&sheetKind==='hostQueue'&&!$('sheet').hidden;
  openSheet('hostQueue','本机打印队列','<p class="hint" role="status">正在读取打印队列…</p>');
  try{const value=await request('admin/queue');if(!current())return;if(!native.canManageQueue)throw Error('当前设备无法管理打印队列');
   const labels={queued:'等待打印',printing:'正在打印',uncertain:'待检查',done:'已完成',cancelled:'已取消',aborted:'未完成',rejected:'未接受'};
   openSheet('hostQueue','本机打印队列',(value.jobs.length?value.jobs.map((j,i)=>`<div class="field"><strong>${esc(j.title||'打印任务')}</strong><p>${esc([...new Set([labels[j.phase]||j.phase,printMessage(j)].filter(Boolean))].join(' · '))}</p>${j.phase==='uncertain'?`<button class="full-button secondary-button" data-query-job="${i}">查询打印机状态</button><button class="full-button secondary-button" data-resolve-job="${i}">已检查打印机，结束记录</button>`:''}</div>`).join(''):'<p class="hint">暂无打印任务</p>'));
   $('sheetBody').querySelectorAll('[data-query-job],[data-resolve-job]').forEach(button=>{button.onclick=async()=>{const resolve=button.hasAttribute('data-resolve-job'),job=value.jobs[+(resolve?button.dataset.resolveJob:button.dataset.queryJob)];if(resolve&&!confirm('确认已在打印机旁检查本次输出？此操作只结束未知记录，不会重新打印。'))return;button.disabled=true;try{await request(resolve?'admin/resolve':'admin/reconcile',{token:job.token,...(resolve?{confirmed:true}:{})});await refresh();if(sheetKind==='hostQueue')await openQueue();}catch(e){emit('toast',e.message);}finally{button.disabled=false;}};});
  }catch(e){if(current()){openSheet('hostQueue','本机打印队列','<p class="hint" role="status">'+esc(e.message||'打印队列暂时无法读取')+'</p><button class="full-button secondary-button" id="retryQueue">重新读取</button>');$('retryQueue').onclick=openQueue;}}
 }
 window.BrowserTransport={request,refresh,openQueue,openGallery};refresh();setInterval(refresh,1200);
})();
