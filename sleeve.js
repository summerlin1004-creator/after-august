'use strict';

function createPhotobook(art, url, motion) {
 const element=id=>document.getElementById(id);
 const canvas=element('photobook'), ctx=canvas.getContext('2d');
 const prev=element('earlier'), next=element('later'), zoom=element('zoomBook');
 const retry=element('retryBook'), label=element('folio'), status=element('bookStatus');
 const last=art.length-1, W=800, H=1000, pi=Math.PI;
 const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const mix=(a,b,t)=>a+(b-a)*t;
 const ease=t=>t*t*(3-2*t);
 const cover=n=>n===0||n===last;
 const offset=n=>n===0?-W/2:n===last?W/2:0;
 const folio=n=>n===0?'Cover':n===last?'Poster':String(n).padStart(2,'0')+' / '+String(last-1).padStart(2,'0');
 const cache=new Map();
 let index=1, active=false, opened=false, session=0, pending=false;
 let width,height,dpr,fit,frame=0,hand=null,flip=null,zoomed=false,magnify=1,panX=0,panY=0;
 let shadow;
 // Keep the facing pages and their immediate neighbours decoded.
 // The lawn image has a smaller native negative than the other photographs.
 // Use its lossless pixels and the original print crop before binding the leaves.
 // A bounded luminance correction offsets the softness of canvas enlargement.
 function lawnTexture(img){
  const source=document.createElement('canvas');
  source.width=img.naturalWidth;source.height=img.naturalHeight;
  const pen=source.getContext('2d',{willReadFrequently:true});
  pen.drawImage(img,0,0);
  const frame=pen.getImageData(0,0,source.width,source.height);
  const {data,width:w,height:h}=frame, luma=new Uint8Array(w*h);
  for(let j=0;j<luma.length;j++){
   const p=j*4;
   luma[j]=(data[p]*54+data[p+1]*183+data[p+2]*19)>>8;
  }
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x;
   const high=luma[i]-(luma[i-1]+luma[i+1]+luma[i-w]+luma[i+w])*.25;
   const lift=clamp(high*.42,-8,8);
   for(let c=0;c<3;c++)data[i*4+c]+=lift;
  }
  pen.putImageData(frame,0,0);
  const page=document.createElement('canvas');
  page.width=2812;page.height=1758;
  const p=page.getContext('2d');
  p.fillStyle='#fff';p.fillRect(0,0,2812,1758);
  p.imageSmoothingQuality='high';
  p.drawImage(source,55,25.7,1089.5,648.1,67,97,2678,1593);
  // Same dimensions and readiness checks for static and curling sheets.
  return Object.assign(page,{naturalWidth:page.width,naturalHeight:page.height,complete:true});
 }

 function get(n) {
  if(n<0||n>last)return Promise.resolve();
  if(!cache.has(n)){
   const img=new Image();
   img.decoding='async';
   img.src=url(n===4?'lawn.webp':art[n][0]+'.webp');
   const ready=img.decode().then(()=>{
    if(n!==4||cache.get(n)?.img!==img)return img;
    const source=lawnTexture(img);
    cache.get(n).img=source;
    return source;
   }).catch(async err=>{
    if(n===4&&cache.get(n)?.img===img){
     const fallback=new Image();
     fallback.src=url(art[n][0]+'.webp');
     try{
      await fallback.decode();
      if(cache.get(n)?.img===img)cache.get(n).img=fallback;
      return fallback;
     }catch{}
    }
    if(cache.get(n)?.img===img)cache.delete(n);
    throw err;
   });
   cache.set(n,{img,ready});
  }
  return cache.get(n).ready;
 }
 function warm() {
  for(const n of cache.keys())if(Math.abs(index-n)>1)cache.delete(n);
  get(index+1).catch(()=>{});
  get(index-1).catch(()=>{});
 }
 function announce(){
  prev.disabled=index===0;
  next.disabled=index===last;
  prev.setAttribute('aria-label',index===1?'Front cover':'Previous spread');
  next.setAttribute('aria-label',index===last-1?'Back poster':'Next spread');
  label.textContent=folio(index);
  status.textContent=folio(index)+'. '+art[index][1];
  canvas.setAttribute('aria-label',status.textContent);
 }
 function gradient(x,y,x1,y1,stops){
  const g=ctx.createLinearGradient(x,y,x1,y1);
  for(const [at,color] of stops)g.addColorStop(at,color);
  return g;
 }
 // Local units are fifths of a millimetre. Both halves share one bound edge.
 function outline(side,flat=false){
  const w=W*side;
  ctx.beginPath();
  if(flat){ctx.rect(Math.min(w,0),-500,W,H);return}
  ctx.moveTo(0,-489);
  ctx.bezierCurveTo(.035*w,-515,.125*w,-504,.24*w,-502);
  ctx.quadraticCurveTo(.65*w,-497,w,-496);
  ctx.lineTo(w,498);
  ctx.quadraticCurveTo(.47*w,498,.22*w,505);
  ctx.bezierCurveTo(.105*w,509,.033*w,517,0,491);
  ctx.closePath();
 }
 function makeShadow(){
  // A soft contact shadow, rasterised once rather than blurred on every frame.
  shadow=document.createElement('canvas');shadow.width=1120;shadow.height=1320;
  const s=shadow.getContext('2d');
  for(const [dx,dy,r,a] of [[19,38,48,.28],[7,17,15,.36],[2,9,5,.36]]){
   s.shadowColor='rgba(32,22,11,'+a+')';s.shadowOffsetX=dx;s.shadowOffsetY=dy;
   s.shadowBlur=r;s.fillRect(160,160,800,1000);
  }
  s.clearRect(160,160,800,1000);
 }
 function stack(side,n){
  if((n===0&&side<0)||(n===last&&side>0))return;
  if(!shadow)makeShadow();
  const x=side>0?0:-W;
  ctx.drawImage(shadow,x-160,-660);
  const count=cover(n)?5:3+Math.round(6*(side<0?n/last:1-n/last));
  ctx.save();
  for(let j=count;j>0;j--){
   ctx.save();
   ctx.translate(.68*side*j,1.55*j);
   outline(side,cover(n));
   ctx.fillStyle=j===count?'#17392c':j%2?'#bbb3a6':'#e9e3d9';
   ctx.fill();ctx.restore();
  }
  ctx.restore();
 }
 // Pre-filter only the linen print when it is displayed small.
 // A direct, rotated downscale can turn the fine weave into false ripples.
 const posterSizes=new WeakMap();
 function posterAtScale(image){
  const target=H*fit*dpr*magnify;
  while(image.height>target*1.68&&image.height>256){
   let half=posterSizes.get(image);
   if(!half){
    half=document.createElement('canvas');
    half.width=Math.round(image.width/2);half.height=Math.round(image.height/2);
    const pen=half.getContext('2d');
    pen.imageSmoothingQuality='high';
    pen.drawImage(image,0,0,half.width,half.height);
    posterSizes.set(image,half);
   }
   image=half;
  }
  return image;
 }
 // Keep the front and back artwork uncropped, including the fine lettering.
 function print(n,side) {
  if((!n&&side<0)||(n===last&&side>0))return;
  const img=cache.get(n)?.img;
  if(!img?.naturalWidth)return;
  const x=side<0?-W:0;
  ctx.save();outline(side,cover(n));ctx.clip();
  if(cover(n)){
   const w=Math.min(W,H*img.naturalWidth/img.naturalHeight);
   ctx.fillStyle=n===0?'#142e20':'#143a2a';ctx.fillRect(x,-500,W,H);
   ctx.drawImage(n===last?posterAtScale(img):img,x+(W-w)/2,-500,w,H);
  } else {
   ctx.drawImage(img,-W,-504,W*2,1008);
  }
  ctx.fillStyle=gradient(0,-509,0,510,[[0,'#ffe8ac0b'],[.28,'#f4ddad07'],[1,'#4e301415']]);
  ctx.fillRect(x,-510,W,1020);
  ctx.fillStyle=gradient(0,0,side*W,0,cover(n)?
   [[0,'#0005'],[.014,'#0001'],[.022,'#fff1'],[.031,'#0002'],[.05,'#0000'],[1,'#0000']]:
   [[0,'#1c1006a3'],[.009,'#22150858'],[.026,'#3928152c'],[.056,'#3b30130d'],
    [.086,'#fffffa0f'],[.15,'#ffffff00'],[.6,'#5d432005'],[.986,'#8c674305'],[1,'#3a240d1b']]);
  ctx.fillRect(x,-510,W,1020);
  ctx.restore();
 }
 function resting(left,right){
  stack(-1,left);stack(1,right);
  print(left,-1);print(right,1);
 }
 // Bend a sheet as a row of constant-length segments. Project its two
 // printed faces separately. The outside edge follows the reader's hand.
 function turning(dir,t,tilt){
  const count=Math.max(64,Math.min(128,Math.ceil(W*fit*dpr/6))), step=W/count, arc=Math.sin(pi*t);
  const knots=[];
  let x=0,z=0;
  for(let i=0;i<=count;i++){
   const u=i/count;
   const s=1/(1-z/5300);
   const center=-.031*z+tilt*z*.054;
   const half=(498-8*Math.exp(-48*u)+10*Math.sin(11*u)*Math.exp(-5*u))*s;
   knots.push({x:dir*x*s,top:center-half,h:half*2,z});
   const theta=pi*t+arc*1.93*(u+.5/count-.5);
   x+=Math.cos(theta)*step;z+=Math.sin(theta)*step;
  }
  const tip=knots[count], reach=Math.max(...knots.map(k=>k.x*dir));
  const left=Math.min(0,tip.x*dir),right=Math.max(0,reach);
  // Cast only onto the sheets below, including the part revealed by the curl.
  for(const side of [-1,1]){
   const n=side===dir?index+dir:index;
   if(n===0&&side<0||n===last&&side>0)continue;
   ctx.save();outline(side,cover(n));ctx.clip();
   const a=side===dir?right:-left;
   const fade=85+arc*210;
   ctx.globalAlpha=arc*.40;
   ctx.fillStyle=gradient(side*a,0,side*(a+fade),0,[[0,'#201408'],[.35,'#20140875'],[1,'#20140800']]);
   ctx.fillRect(side<0?-W:0,-510,W,1020);
   ctx.restore();
  }
  for(let i=0;i<count;i++){
   const a=knots[i],b=knots[i+1];
   const face=dir*(b.x-a.x)>=0?dir:-dir;
   const n=face===dir?index:index+dir, image=cache.get(n)?.img;
   if(!image)continue;
   const sheet=n===last?posterAtScale(image):image;
   const iw=sheet.width,ih=sheet.height;
   const cell=cover(n)?iw:iw/2;
   const j=face>0?i:count-i-1;
   const pageWidth=cover(n)?Math.min(W,H*iw/ih):W;
   const margin=(W-pageWidth)/2;
   const u0=clamp((step*j-margin)/pageWidth);
   const u1=clamp((step*(j+1)-margin)/pageWidth);
   const sx=(cover(n)||face<0?0:cell)+u0*cell;
   const dx=Math.min(a.x,b.x),dw=Math.abs(b.x-a.x);
   if(dw<.015)continue;
   const y=(a.top+b.top)*.5,h=(a.h+b.h)*.5;
   const extend=.88/(fit*dpr*magnify);
   if(u1>u0)ctx.drawImage(sheet,sx,0,cell*(u1-u0),ih,dx,y,dw+extend,h);
   else {ctx.fillStyle='#143a2a';ctx.fillRect(dx,y,dw+extend,h)}
   const norm=1-Math.min(1,dw/step);
   const shade=norm*.41+arc*(face===dir ? .06 : .14)-arc*.16*Math.exp(-Math.pow((i/count-.68)/.19,2));
   ctx.fillStyle=shade>0?'rgba(37,22,10,'+shade+')':'rgba(255,251,230,'+(-shade)+')';
   ctx.fillRect(dx,y,dw+extend,h);
  }
 }

 function render(){
  if(!active)return;
  ctx.resetTransform();
  ctx.imageSmoothingQuality=flip?'medium':'high';
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const dir=flip?.dir||0, t=flip?.t||0;
  ctx.setTransform(dpr,0,0,dpr,dpr*(width/2+panX),dpr*(height/2-4+panY));
  ctx.scale(fit*magnify,fit*magnify);
  ctx.rotate(-.022*(1-clamp((magnify-1)*2)));
  ctx.translate(mix(offset(index),offset(index+dir),t),0);
  if(t<=0)resting(index,index);
  else if(t>=1)resting(index+dir,index+dir);
  else {
   resting(dir<0?index-1:index,dir>0?index+1:index);
   turning(dir,t,flip.tilt);
  }
 }
 function bounds(){
  const k=fit*magnify;
  const dx=Math.max(0,k*(cover(index)?400:800)-width*.46);
  const dy=Math.max(0,k*500-height*.5+76);
  panX=clamp(panX,-dx,dx);panY=clamp(panY,-dy,dy);
 }
 function size(){
  if(!active)return;
  width=canvas.clientWidth;height=canvas.clientHeight;
  dpr=Math.min(window.devicePixelRatio||1,3,5120/Math.max(width,height),Math.sqrt(12500000/(width*height)));
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  fit=Math.min((width<720 ? .924 : .887)*width/1600,height*.777/1000,(height-118)/1010);
  fit=Math.max(.08,fit);
  if(zoomed){magnify=zoomFactor();bounds()}
  render();
 }
 let queued=0;
 function requestRender(){
  if(!queued)queued=requestAnimationFrame(()=>{queued=0;render()});
 }
 function animate(ms,draw,finish){
  cancelAnimationFrame(queued);queued=0;
  const then=performance.now();
  function tick(now){
   const t=motion.matches?1:clamp((now-then)/ms);
   draw(ease(t));render();
   if(t<1)frame=requestAnimationFrame(tick);
   else {frame=0;finish?.()}
  }
  frame=requestAnimationFrame(tick);
 }
 function settle(commit,duration){
  const start=flip.t, dir=flip.dir;
  animate(duration??(155+Math.abs((commit?1:0)-start)*335),
   t=>{flip.t=mix(start,commit?1:0,t)},()=>{
    if(commit){index+=dir;opened=true}
    flip=null;
    warm();announce();render();
   });
 }
 function zoomFactor(){
  return Math.max(1.9, Math.min(width/850,(height-146)/1000)/fit);
 }
 function setZoom(on,done){
  if(!active||pending||hand||frame||flip)return;
  zoomed=on;
  element('sleeve').classList.toggle('magnified',on);
  zoom.textContent=on?'Zoom out':'Zoom in';
  zoom.setAttribute('aria-pressed',on);
  const from=magnify, to=on?zoomFactor():1;
  const x=panX,y=panY;
  const endX=on&&!cover(index)&&width<height*.8?Math.min(400*fit*to,800*fit*to-width*.46):0;
  animate(280,t=>{
   magnify=mix(from,to,t);panX=mix(x,endX,t);panY=mix(y,0,t);
  },done);
 }
 function resetZoom(){
  zoomed=false;magnify=1;panX=panY=0;
  element('sleeve').classList.remove('magnified');
  zoom.textContent='Zoom in';zoom.setAttribute('aria-pressed',false);
 }
 function fail(fn){
  pending=false;hand=flip=null;
  retry.hidden=false;
  retry.onclick=()=>{retry.hidden=true;fn()};
  status.textContent='Page unavailable. Try again.';
  render();
 }
 function available(dir){return index+dir>=0&&index+dir<=last}
 async function turn(dir,tilt=.55,opening=false){
  if(!active||hand||pending||frame||!available(dir))return;
  if(zoomed){setZoom(false,()=>turn(dir,tilt));return}
  const id=session;
  retry.hidden=true;pending=true;
  try{await get(index+dir)}
  catch{if(id===session)fail(()=>turn(dir));return}
  if(id!==session)return;
  pending=false;
  flip={dir,t:0,tilt};
  settle(true,opening?695:undefined);
 }
 function sideAt(e){
  return index===0?1:index===last?-1:e.clientX>width/2?1:-1;
 }
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button||pending||frame||hand||!active)return;
  if(!zoomed&&Math.abs(e.clientY-height*.5)>Math.max(105,fit*560))return;
  hand={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now(),ox:panX,oy:panY,
   side:sideAt(e),tilt:clamp((e.clientY-height/2)/(fit*460),-1,1),moved:false};
  canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{
  if(!hand||e.pointerId!==hand.id)return;
  const dx=e.clientX-hand.x,dy=e.clientY-hand.y;
  if(!hand.moved&&Math.hypot(dx,dy)<6)return;
  hand.moved=true;
  if(zoomed){panX=hand.ox+dx;panY=hand.oy+dy;bounds();requestRender();return}
  if(Math.abs(dx)<3&&!flip)return;
  const dir=flip?.dir||-Math.sign(dx);
  if(!available(dir)||motion.matches)return;
  const img=cache.get(index+dir)?.img;
  if(!img?.complete||!img.naturalWidth||(index+dir===4&&img.naturalWidth<2000))return;
  const t=clamp(-dx*dir/(fit*W*1.55),0,.998);
  flip={dir,t,tilt:clamp(hand.tilt+dy/(fit*400),-1,1)};
  requestRender();
 };
 function release(e,cancel){
  if(!hand||hand.id!==e.pointerId)return;
  const h=hand;hand=null;
  if(zoomed){
   if(!cancel&&!h.moved)setZoom(false);
   return;
  }
  const dx=e.clientX-h.x;
  const dir=flip?.dir||-Math.sign(dx);
  const speed=Math.abs(dx)/Math.max(performance.now()-h.time,1);
  const enough=-dir*dx>Math.min(100,fit*W*.29)||(speed>.36&&-dir*dx>21);
  if(flip)settle(!cancel&&enough);
  else if(!cancel){
   if(!h.moved)turn(h.side,h.tilt);
   else if(enough)turn(dir,h.tilt);
  }
 }
 canvas.onpointerup=e=>release(e,false);
 canvas.onpointercancel=canvas.onlostpointercapture=e=>release(e,true);
 prev.onclick=()=>turn(-1);
 next.onclick=()=>turn(1);
 zoom.onclick=()=>setZoom(!zoomed);
 window.addEventListener('resize',size);
 function close(){
  session++;active=false;pending=false;
  cancelAnimationFrame(frame);frame=0;cancelAnimationFrame(queued);queued=0;
  hand=flip=null;resetZoom();
  retry.hidden=true;retry.onclick=null;
  canvas.width=canvas.height=1;
  cache.clear();
 }
 async function open(){
  close();active=true;pending=true;
  const id=session;
  const intro=!opened&&!motion.matches;
  if(intro){index=0;get(1).catch(()=>{})}
  size();announce();
  try{
   await get(index);
   if(id!==session)return;
   render();pending=false;warm();
   if(intro)turn(1,.72,true);else opened=true;
  }catch{if(id===session)fail(open)}
 }
 return {turn,open,close,unzoom(){if(!zoomed)return false;setZoom(false);return true}};
}
