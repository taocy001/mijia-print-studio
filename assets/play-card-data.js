/* Portable, deterministic content for printable card activities. No device state. */
window.PlayCardData=(()=>{
 const catalog=[
  {id:'deck',name:'插画扑克牌',group:'创意收藏',description:'十副画牌 · 单张、混搭、同点数或全副',rule:'四寸拼接相纸，上下各一张竖牌。',widthMM:76,heightMM:102},
  {id:'poker',name:'花色插画对牌',group:'创意收藏',description:'一张四寸拼接纸，两幅花色插画',rule:'每组两幅，上下满版。',widthMM:102,heightMM:76},
  {id:'business',name:'个人名片',group:'日常实用',description:'把姓名、身份与联系方式交到对方手中',rule:'填写信息，沿裁切线剪下即可使用。',widthMM:85,heightMM:50},
  {id:'memory',name:'记忆配对',group:'聚会游戏',description:'用自己的照片玩翻牌找朋友',rule:'每张照片生成一对；翻面混放，每次翻两张，相同即可收走。',widthMM:40,heightMM:40},
  {id:'task',name:'任务抽签',group:'聚会游戏',description:'把家务、约会或聚会交给一张签',rule:'剪开后折起混放，每人抽一张，完成卡上的任务。',widthMM:65,heightMM:40},
  {id:'coupon',name:'心愿兑换券',group:'心意赠礼',description:'送出可以兑现的小小心意',rule:'每行内容生成一张券；兑现后在核销框打勾。',widthMM:85,heightMM:45},
  {id:'bookmark',name:'照片书签',group:'心意赠礼',description:'让照片陪你读到下一章',rule:'每张照片生成一枚书签，沿裁切线剪下使用。',widthMM:35,heightMM:125},
  {id:'story',name:'故事接龙',group:'聚会游戏',description:'人物、地点、意外，抽出来就是一个故事',rule:'人物、地点、事件分三堆；各抽一张开场，轮流再抽一张续写故事。',widthMM:45,heightMM:60},
  {id:'bingo',name:'派对宾果',group:'聚会游戏',description:'每人一张不同的九宫格',rule:'中央格免费；主持人从同一条目池抽取并读出，玩家划掉对应格，横竖斜连成一线获胜。',widthMM:90,heightMM:90}
 ];
 const taskPresets={
  chores:['给家里的植物浇水','整理一处小角落','洗好这一餐的碗','把垃圾分类带走','叠好晾干的衣服','为家人准备一杯水'],
  date:['一起散步，找三种颜色','互相拍一张喜欢的照片','分享最近最开心的小事','一起尝一种没吃过的点心','各选一首歌放给对方听','一起计划下一次小旅行'],
  party:['用三个词介绍自己','分享一个最近笑出声的瞬间','模仿一种动物，让大家猜','夸一夸左边的朋友','用哼唱让大家猜一首歌','和大家一起摆一个合照姿势']
 };
 const storyGroups=[
  ['人物',['会打喷嚏的机器人','忘记咒语的魔法师','想上月球的小猫','怕黑的夜班守卫','只会倒着走的侦探','送错包裹的企鹅']],
  ['地点',['漂浮在云上的面包店','没有出口的糖果城堡','会移动的图书馆','海底的旧火车站','凌晨才开放的游乐园','藏在书页里的森林']],
  ['事件',['所有人突然只能唱歌','收到一封明天寄来的信','影子偷偷离家出走了','一扇门通向十年前','天空开始下彩色面条','发现口袋里多了一颗星星']]
 ];
 const bingoLines=['一起大笑','有人说“再来一张”','听到喜欢的歌','有人分享旅行故事','有人戴着眼镜','有人穿了蓝色','喝了一杯水','有人夸今天的食物','拍了一张合照','有人说“好久不见”','学到一个新名字','有人分享宠物照片'];
 const pokerSeries={
  sail:{name:'黑桃夜航',suit:'♠',rank:'A',titles:['借一帆月光','在灯亮时归港']},
  post:{name:'红桃邮局',suit:'♥',rank:'Q',titles:['把信寄给云','山谷收件处']},
  grove:{name:'梅花小林',suit:'♣',rank:'J',titles:['春天长出耳朵','秋天藏起尾巴']},
  stars:{name:'方块天文台',suit:'♦',rank:'K',titles:['收集一颗星','让星光落地']}
 };
 const styles={deck:Object.keys(DeckCatalog),poker:Object.keys(pokerSeries),business:['clean','creative'],memory:['photo'],task:['chores','date','party'],coupon:['warm'],bookmark:['photo'],story:['wonder'],bingo:['party']};
 const limits={title:32,subtitle:80,body:160,name:32,role:48,phone:40,email:100,recipient:40,expiry:40};
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const cleanText=(v,max)=>typeof v==='string'?[...v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'')].slice(0,max).join(''):undefined;
 function defaults(kind){
  const base={title:'',subtitle:'',body:'',name:'',role:'',phone:'',email:'',recipient:'',expiry:'',style:styles[kind]?.[0]||'classic',seed:19661,count:4,lines:''};
  if(kind==='deck')DeckPrint.clean(base,{});
  if(kind==='business')Object.assign(base,{title:'个人名片',count:2});
  if(kind==='memory')Object.assign(base,{title:'翻开好时光'});
  if(kind==='task')Object.assign(base,{title:'今天轮到你',subtitle:'抽一张，做点不一样的事'});
  if(kind==='coupon')Object.assign(base,{title:'心愿兑换券',lines:'免洗碗一次\n一起去看日落\n一顿为你做的早餐\n一起看你选的电影\n认真听你说一件心事\n陪你去想去的地方'});
  if(kind==='bookmark')Object.assign(base,{title:'读到这里',subtitle:'下一页，也有好故事'});
  if(kind==='story')Object.assign(base,{title:'故事接龙',lines:storyGroups.flatMap(([category,prompts])=>prompts.map(prompt=>category+'｜'+prompt)).join('\n')});
  if(kind==='bingo')Object.assign(base,{title:'派对宾果',lines:bingoLines.join('\n')});
  return base;
 }
 function cleanConfig(kind,value){
  const out=defaults(kind);if(!plain(value))return out;
  for(const [key,max] of Object.entries(limits))if(own(value,key)){const text=cleanText(value[key],max);if(text!==undefined)out[key]=text;}
  if(kind==='poker'&&out.title==='我们的扑克牌'&&['classic','photo'].includes(value.style))out.title='';
  if(own(value,'style')&&styles[kind]?.includes(value.style))out.style=value.style;
  if(kind==='deck')DeckPrint.clean(out,value);
  if(own(value,'seed')&&Number.isSafeInteger(value.seed)&&value.seed>=1&&value.seed<=2147483647)out.seed=value.seed;
  if(own(value,'count')&&Number.isInteger(value.count)&&value.count>=2&&value.count<=6)out.count=value.count;
  if(own(value,'lines')&&typeof value.lines==='string')out.lines=value.lines.replace(/\r\n?/g,'\n').split('\n').slice(0,54).map(line=>cleanText(line,100)).join('\n');
  return out;
 }
 // Persist/export this map independently from the ordinary card title fields.
 function normalize(value){const out={};for(const entry of catalog)out[entry.id]=cleanConfig(entry.id,plain(value)&&own(value,entry.id)?value[entry.id]:null);return out;}
 function lines(kind,config){const c=cleanConfig(kind,config),list=c.lines.split('\n').map(s=>s.trim()).filter(Boolean);return list.length?list:kind==='task'?[...taskPresets[c.style]]:kind==='bingo'?[...bingoLines]:['coupon','story'].includes(kind)?defaults(kind).lines.split('\n'):[];}
 function random(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
 function shuffle(values,rng){const copy=[...values];for(let i=copy.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
 function items(kind,config,photos=[]){
  if(!catalog.some(entry=>entry.id===kind))return [];
  const c=cleanConfig(kind,config),total=Array.isArray(photos)?Math.min(12,photos.length):0,result=[];
  const add=(value={})=>result.push({kind,index:result.length,title:c.title,subtitle:c.subtitle,body:c.body,...value});
  if(kind==='deck')return DeckPrint.items(c);
  if(kind==='poker'){
   const series=pokerSeries[c.style];
   for(const [panel,title] of series.titles.entries())add({panel,series:c.style,suit:series.suit,rank:series.rank,title:(panel?c.subtitle:c.title)||title});
  }else if(kind==='business'){for(let i=0;i<c.count;i++)add({title:c.name.trim()||'你的名字',subtitle:c.role,body:[c.phone,c.email,c.body].filter(Boolean).join('\n'),...(total?{photoIndex:0}:{})});}
  else if(kind==='memory'){if(total){for(let i=0;i<Math.min(total,6);i++)for(let twin=0;twin<2;twin++)add({photoIndex:i,pairKey:'photo-'+i});}else{for(const [i,[symbol,body]] of [['circle','●'],['triangle','▲'],['square','■'],['diamond','◆'],['star','★'],['heart','♥']].entries())for(let twin=0;twin<2;twin++)add({symbol,body,pairKey:'shape-'+i});}}
  else if(kind==='task'||kind==='coupon')for(const value of lines(kind,c))add({body:value,...(kind==='coupon'?{subtitle:[c.recipient&&'赠予：'+c.recipient,c.expiry&&'有效期：'+c.expiry,c.subtitle].filter(Boolean).join('\n')}:{})});
  else if(kind==='bookmark'){for(let i=0;i<Math.max(1,total);i++)add({...(total?{photoIndex:i}:{}),body:[c.body,c.name].filter(Boolean).join('\n')});}
  else if(kind==='story'){let unclassified=0;for(const line of lines(kind,c)){const match=line.match(/^(人物|地点|事件)\s*[｜|：:]\s*(.*)$/),category=match?match[1]:storyGroups[unclassified++%3][0],prompt=(match?match[2]:line).trim();if(prompt)add({title:category,subtitle:c.title,body:prompt});}}
  else if(kind==='bingo'){
   const pool=[...new Set(lines(kind,c))].filter(value=>value!=='自由格');if(pool.length<8)throw Error('宾果至少需要 8 条不同内容，请补充后再打印');
   const rng=random(c.seed),seen=new Set();
   for(let i=0;i<c.count;i++){
    let cells,key,attempt=0;
    do{cells=shuffle(pool,rng).slice(0,8);key=JSON.stringify(cells);attempt++;}while(seen.has(key)&&attempt<32);
    // The deterministic fallback also guarantees distinct boards for adversarial seeds.
    while(seen.has(key)){cells.push(cells.shift());key=JSON.stringify(cells);}
    seen.add(key);cells.splice(4,0,'自由格');add({cells,subtitle:c.subtitle||'横、竖、斜连成一线就获胜'});
   }
  }
  return result;
 }
 function fields(kind){
  const shared=['title','subtitle'];
  return ({deck:['style','face','lowerDeck','lowerFace','scope'],poker:[...shared,'style'],business:['name','role','phone','email','body','style','count'],memory:shared,task:[...shared,'style','lines'],coupon:[...shared,'recipient','expiry','lines'],bookmark:[...shared,'name','body'],story:['title','lines'],bingo:[...shared,'lines','count','seed']})[kind]||[];
 }
 return {catalog,pokerSeries,defaults,normalize,items,fields,lines,styles,taskPresets};
})();
