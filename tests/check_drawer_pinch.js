/* Input ownership and density limits; layout/real touch are covered separately. */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
class Element {
 constructor(name){this.name=name;this.listeners={};this.children=[];this.hidden=false;this.dataset={};this.attrs={};this.properties={};this.clientWidth=300;this.clientHeight=400;this.scrollTop=0;this.isConnected=true;const set=new Set();this.classList={contains:k=>set.has(k),add:(...ks)=>ks.forEach(k=>set.add(k)),remove:(...ks)=>ks.forEach(k=>set.delete(k)),toggle:(k,v)=>v?set.add(k):set.delete(k)};this.style={setProperty:(k,v)=>this.properties[k]=String(v),removeProperty:k=>delete this.properties[k]};}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f);}setAttribute(k,v){this.attrs[k]=v;}
 contains(el){return el===this||this.children.some(c=>c.contains(el));}
 closest(selector){if(selector==='button')return this.name==='card'?this:null;if(selector.includes('.template-grid'))return this.name==='grid'?this:this.parent?.closest(selector);return null;}
 querySelector(s){if(s==='header')return header;return null;}
 querySelectorAll(s){return s.includes('.template-grid')?[grid]:[];}
 getBoundingClientRect(){return {top:100,left:0,width:this.name==='card'?94:300,height:100};}
}
const doc=new Element('document'),sheet=new Element('sheet'),body=new Element('body'),handle=new Element('handle'),header=new Element('header'),grid=new Element('grid'),card=new Element('card');
card.parent=grid;grid.children=[card];body.children=[grid];sheet.children=[handle,header,body];doc.body=new Element('documentBody');doc.elementFromPoint=()=>card;body.firstElementChild=grid;
const window=new Element('window');window.visualViewport={height:800,addEventListener(){}};let resets=0,closed=0;window.EffectBrowser={resetGesture:()=>resets++};
const context={window,document:doc,$:id=>({sheet,sheetBody:body,sheetHandle:handle}[id]),innerHeight:800,performance:{now:()=>1000},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout(){},closeSheet:()=>closed++};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/drawer.js'),'utf8'),context);
window.Drawer.open('templates',false);
function emit(type,points,target=card){const event={type,target,touches:points.map(([clientX,clientY])=>({clientX,clientY})),cancelable:true,blocked:false,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.blocked=true;}};for(const listener of doc.listeners[type]||[]){listener(event);if(event.blocked)break;}return event;}
const two=distance=>[[100,200-distance/2],[100,200+distance/2]];
assert(!emit('touchstart',[[100,200]]).blocked,'single finger remains available');
assert(emit('touchstart',two(20)).blocked);assert.equal(resets,1);
emit('touchmove',two(200));assert.equal(grid.properties['--gallery-columns'],'1','pinch out reaches one item');
assert(emit('touchend',[[100,200]]).blocked);assert(emit('touchmove',[[140,200]]).blocked,'remaining finger cannot scroll or dismiss');
emit('touchend',[]);assert(emit('click',[]).blocked,'pinch release cannot select');assert.equal(closed,0);
emit('touchstart',two(200));emit('touchmove',two(10));assert.equal(grid.properties['--gallery-columns'],'6','pinch in is clamped to readable dense cells');emit('touchend',[]);
const previous=grid.properties['--gallery-columns'];emit('touchstart',two(30));emit('touchstart',[[90,180],[110,220],[100,240]]);emit('touchmove',two(250));assert.equal(grid.properties['--gallery-columns'],previous,'third finger cancels scaling');emit('touchcancel',[]);
assert(!emit('touchmove',[[100,200]]).blocked,'cancel releases ownership');
window.Drawer.reset();window.Drawer.open('filters',false);grid.properties={};emit('touchstart',two(20));emit('touchmove',two(200));emit('touchend',[]);assert.equal(grid.properties['--gallery-columns'],'1');
window.Drawer.reset();window.Drawer.open('templates',false);assert.equal(grid.properties['--gallery-columns'],'6','each gallery remembers its density');
const snapped=window.Drawer.height();header.setPointerCapture=()=>{};
for(const f of header.listeners.pointerdown)f({target:header,button:0,clientY:200,pointerId:1,preventDefault(){}});
for(const f of header.listeners.pointermove)f({clientY:140,pointerId:1,preventDefault(){}});
assert(window.Drawer.height()>snapped);
emit('touchstart',two(30));assert.equal(window.Drawer.height(),snapped,'adding second finger restores the drawer snap height');
emit('touchmove',two(160));emit('touchend',[[100,200]]);emit('touchend',[]);assert.equal(window.Drawer.height(),snapped);
console.log('PASS drawer pinch: single-item/dense bounds, input ownership, trailing finger, click suppression, third finger/cancel and per-gallery memory');
