'use strict';
(()=>{
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const two=n=>String(n).padStart(2,'0'), mod=(i,l)=>(i%l+l)%l, limit=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const src=file=>window.portfolioFiles?.[file]||'assets/'+file;
const reduce=matchMedia('(prefers-reduced-motion: reduce)'), portrait=matchMedia('(max-aspect-ratio:1/1)');
const element=(tag,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;return e};
const button=(label,action)=>{const b=element('button');b.textContent=label;b.onclick=action;return b};
const loadImage=async url=>{const img=new Image();img.src=url;await img.decode();return img};
const show=(node,on)=>node.hidden=!on;
let page='',lastFocus,noticeTimer;
function message(text){
 clearTimeout(noticeTimer);$('#notice').textContent=text;show($('#notice'),true);
 noticeTimer=setTimeout(()=>show($('#notice'),false),3900);
}
function go(name){if(location.hash==='#'+name)route();else location.hash=name}
const home=$('#desk'),table=$('#table'),moving=$('#moving'),grip=$('#grip'),hint=$('#hint');
const actions={film:'Pull film',cd:'Listen',cam:'Take a photo'};
function prompt(text){
 const labels=hint.children;
 show(labels[0],!text);show(labels[1],text==='hold');show(labels[2],!!text&&text!=='hold');
 labels[2].textContent=text||'';
}
// Pre-rendered geometry. Only decode the current gesture, and keep the rest compressed.
const caches=new Map();
let sequence,active=0,pose=0,goal=0,anim=0,then=0,press,opening=false,linger=0;
function getSequence(key){
 if(caches.has(key))return caches.get(key);
 const request=(async()=>{
  const url=src(key+'.bin');
  let buffer;
  if(url.startsWith('data:')){
   const binary=atob(url.slice(url.indexOf(',')+1)),bytes=new Uint8Array(binary.length);
   for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
   buffer=bytes.buffer;
  }else{
   const res=await fetch(url,{credentials:'same-origin'});
   if(!res.ok)throw new Error('Motion unavailable');
   buffer=await res.arrayBuffer();
  }
  const data=new DataView(buffer),frames=[];
  for(let pos=0;pos<data.byteLength;){
   const size=data.getUint32(pos,true);pos+=4;
   frames.push(new Blob([new Uint8Array(buffer,pos,size)],{type:'image/webp'}));pos+=size;
  }
  if(frames.length!==22)throw new Error('Incomplete movement');
  return frames;
 })();
 caches.set(key,request);request.catch(()=>caches.delete(key));return request;
}
async function decode(blob){
 const url=URL.createObjectURL(blob);
 try{return await loadImage(url)}finally{URL.revokeObjectURL(url)}
}
const prefix=()=>portrait.matches?'p':'d';
async function cue(obj){
 const key=prefix()+obj;
 if(sequence?.key===key)return sequence;
 const load={key,pics:[],ready:false};sequence=load;
 try{
  const blobs=await getSequence(key);
  for(let i=0;i<blobs.length;i+=4){
   if(sequence!==load)return;
   load.pics.push(...await Promise.all(blobs.slice(i,i+4).map(decode)));
   if(load.pics.length===4)move();
  }
  load.ready=true;
 }catch{
  if(sequence===load){sequence=null;if(press)prompt('Tap to open');if(opening)go(opening)}
 }
 return load;
}
function move(){
 if(!anim&&(press||opening||pose>0)){then=performance.now();anim=requestAnimationFrame(step)}
}
function step(now){
 anim=0;
 const pics=sequence?.pics||[],dt=limit(now-then,1,48);then=now;
 if(goal>0&&!pics.length)return;
 const max=Math.min(goal,pics.length/22);
 pose+=limit(max-pose,-dt/420,dt/575);
 if(Math.abs(max-pose)<.001)pose=max;
 const frame=Math.min(pics.length,Math.round((pose*pose*(3-2*pose))*22));
 if(frame!==active){
  active=frame;show(moving,!!frame);
  if(frame){
   const shot=pics[frame-1];
   if(moving.width!==shot.naturalWidth||moving.height!==shot.naturalHeight){moving.width=shot.naturalWidth;moving.height=shot.naturalHeight}
   moving.getContext('2d',{alpha:false}).drawImage(shot,0,0);
  }
 }
 if(opening&&pose>=.995){go(opening);return}
 if(pose!==goal)anim=requestAnimationFrame(step);
}
function reset(){
 clearTimeout(linger);cancelAnimationFrame(anim);anim=active=goal=pose=0;press=null;opening=false;
 show(moving,false);show(grip,false);prompt('');
}
function resize(){
 const w=innerWidth,h=innerHeight,p=portrait.matches,r=p?9/16:16/9;
 const width=p?Math.min(w*1.10,Math.max(w,h*r),h*.83):Math.min(w*1.10,Math.max(w,h*r),h*2.21);
 table.style.width=width+'px';
 const blendX=width<w-1,blendY=width/r<h-1;
 const mask=(blendX||blendY)?'linear-gradient('+(blendX?'to right':'to bottom')+',transparent,#000 7%,#000 93%,transparent)':'none';
 table.style.maskImage=mask;table.style.webkitMaskImage=mask;
 if(sequence&&!sequence.key.startsWith(prefix())){reset();sequence=null}
 if(page==='roll')positionFilm(position,false);
 if(page==='camera')previewStill();
}
function target(e){
 grip.style.left=e.clientX+'px';grip.style.top=e.clientY+'px';
}
for(const a of all('[data-object]')){
 const obj=a.dataset.object;
 const pre=()=>{if(!press&&!opening){prompt(actions[obj]);if(!reduce.matches&&pose===0)cue(obj)}};
 a.onpointerenter=e=>{if(e.pointerType==='mouse')pre()};
 a.onfocus=()=>{if(a.matches(':focus-visible'))pre()};
 a.onblur=a.onpointerleave=()=>{if(!press&&!opening)prompt('')};
 a.oncontextmenu=a.ondragstart=e=>e.preventDefault();
 a.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||press||opening)return;
  e.preventDefault();lastFocus=a;a.setPointerCapture(e.pointerId);
  if(sequence?.key!==prefix()+obj)reset();
  press={id:e.pointerId,x:e.clientX,y:e.clientY,start:performance.now(),pull:false};
  prompt('hold');target(e);show(grip,!reduce.matches);
  if(!reduce.matches){goal=1;cue(obj);move()}
 };
 a.onpointermove=e=>{
  if(press?.id!==e.pointerId)return;
  target(e);press.pull=Math.hypot(e.clientX-press.x,e.clientY-press.y)>Math.min(65,innerWidth*.105);
  prompt(press.pull?'Release to open':'hold');
 };
 function release(e,cancel){
  if(press?.id!==e.pointerId)return;
  const open=!cancel&&(press.pull||performance.now()-press.start<325);
  press=null;show(grip,false);prompt('');
  if(!open){goal=0;move();return}
  opening=a.hash.slice(1);
  if(reduce.matches||!sequence){go(opening);return}
  goal=1;move();linger=setTimeout(()=>{if(opening)go(opening)},880);
 }
 a.onpointerup=e=>release(e,false);a.onlostpointercapture=a.onpointercancel=e=>release(e,true);
 a.onclick=e=>{e.preventDefault();if(e.detail===0&&!opening&&!press){lastFocus=a;go(a.hash.slice(1))}};
}
$('.paper').onpointerenter=()=>{if(!press&&!opening)prompt('Open sleeve')};
$('.paper').onpointerleave=()=>{if(!press&&!opening)prompt('')};
window.addEventListener('blur',()=>{if(press)reset()});
addEventListener('load',()=>{
 if(navigator.connection?.saveData||reduce.matches||window.portfolioFiles)return;
 setTimeout(async()=>{for(const obj of ['cd','film','cam']){
  if(page!=='desk')break;
  try{await getSequence(prefix()+obj)}catch{}
 }},450);
});
/* Use Spotify's public embed. No audio recordings are hosted in this repository. */
const ids=['4HAOgAnILvXCbSODMoRnmD','54bg1e6ABcZfpU3yzwxnPf','7pgbDdy7ax962o9d2xJceV','7t9hbnKhVdoxLHKXYViq24','44qft85MML0XWA8hiRFsuK','4Z3VIu0oYzM45D1e0BlnTE'];
const wheel=$('#wheel'),trackButtons=[],uri=i=>'spotify:track:'+ids[i];
let song=0,loaded=-1,intent=false,playing=false,rotation=0,spinId=0,spinTime=0,turning;
let controller=null,api=null,started=false,ready=false,watchdog,embedFailed=false;
function spin(time){
 spinId=0;
 if(page!=='disc')return;
 if(!reduce.matches&&playing&&spinTime&&time)rotation+=Math.min(time-spinTime,50)*.014;
 spinTime=time||0;
 $('#wheel img').style.transform='rotate('+rotation+'deg)';
 if(playing&&!reduce.matches)spinId=requestAnimationFrame(spin);
}
function music(){
 for(const [i,b]of trackButtons.entries())b.setAttribute('aria-current',String(song===i));
 const word=intent?'Pause':'Play';
 $('#sound').setAttribute('aria-label',word+' '+tracks[song][0]);show($('#sound img'),!intent);
 show($('#sound span'),intent);$('#toggle').textContent=word;
 wheel.setAttribute('aria-label',word+' '+tracks[song][0]+'. Turn to select a track.');
 $('#listen').href='https://open.spotify.com/track/'+ids[song];
 if(!spinId)spin();
}
function manual(){
 if(playing)return;
 clearTimeout(watchdog);intent=false;music();
 if(page==='desk')go('disc');
 if(page==='disc')message(embedFailed?'Open the selected track on Spotify.':'Tap Play inside the Spotify player.');
}
function waitForPlay(){
 clearTimeout(watchdog);watchdog=setTimeout(manual,5000);
}
function requestMusic(){
 if(started)return;
 started=true;
 const s=element('script');s.src='https://open.spotify.com/embed/iframe-api/v1';s.async=true;
 s.onerror=()=>{embedFailed=true;if(intent)manual()};
 document.head.append(s);
}
// Spotify's default interface follows the browser locale, including on a track change.
function englishPlayer(){
 const widget=$('#stream iframe');
 if(!widget||!widget.getAttribute('src'))return;
 const address=new URL(widget.src,document.baseURI);
 if(address.hostname!=='open.spotify.com'||address.searchParams.get('locale')==='en')return;
 address.searchParams.set('locale','en');
 widget.src=address.href;
}
const languageWatcher=new MutationObserver(englishPlayer);
languageWatcher.observe($('#stream'),{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
window.onSpotifyIframeApiReady=player=>{
 api=player;
 loaded=song;
 api.createController($('#mount'),{uri:uri(song),width:'100%',height:80,locale:'en'},ctl=>{
  controller=ctl;
  ctl.addListener('ready',()=>{
   ready=true;
   if(song!==loaded){loaded=song;ctl.loadUri(uri(song),false,0,'dark')}
   if(intent){ctl.play();waitForPlay()}
  });
  ctl.addListener('playback_started',e=>{
   if(e.data.playingURI&&e.data.playingURI!==uri(song))return;
   clearTimeout(watchdog);playing=intent=true;music();
  });
  ctl.addListener('playback_update',e=>{
   const d=e.data;
   if(d.playingURI&&d.playingURI!==uri(song))return;
   if(d.isBuffering)return;
   if(!d.isPaused){clearTimeout(watchdog);playing=intent=true}
   else if(playing){playing=intent=false}
   music();
  });
 });
};
function choose(i,start=intent){
 song=mod(i,tracks.length);intent=start;clearTimeout(watchdog);
 if(embedFailed&&start){
  intent=false;music();window.open($('#listen').href,'_blank','noopener,noreferrer');return;
 }
 requestMusic();
 if(ready&&controller){
  if(loaded!==song){
   playing=false;loaded=song;controller.loadUri(uri(song),false,0,'dark');
  }
  if(start)controller.play();else{playing=false;controller.pause()}
 }
 if(start)waitForPlay();
 music();
}
function toggle(){choose(song,!intent)}
tracks.forEach(([name,artist],i)=>{
 const line=element('li'),b=button('',()=>choose(i,i===song?!intent:true)),title=element('span');
 title.textContent=name;
 if(i>=3){const credit=element('small');credit.textContent=artist;title.append(credit)}
 b.dataset.number=two(i+1);b.append(title);line.append(b);$('#songs').append(line);trackButtons.push(b);
});
$('#sound').onclick=$('#toggle').onclick=toggle;
$('#next').onclick=()=>choose(song+1);$('#prev').onclick=()=>choose(song-1);
function angle(e){
 const b=wheel.getBoundingClientRect();
 return Math.atan2(e.clientY-b.y-b.height/2,e.clientX-b.x-b.width/2)*180/Math.PI;
}
wheel.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 wheel.setPointerCapture(e.pointerId);
 turning={id:e.pointerId,angle:angle(e),start:rotation,delta:0,moved:false};
};
wheel.onpointermove=e=>{
 if(turning?.id!==e.pointerId)return;
 const a=angle(e);turning.delta+=mod(a-turning.angle+180,360)-180;turning.angle=a;
 if(Math.abs(turning.delta)>8)turning.moved=true;
 rotation=turning.start+turning.delta;if(!spinId)spin();
};
wheel.onpointerup=e=>{
 if(turning?.id!==e.pointerId)return;
 const steps=Math.round(turning.delta/48);
 if(turning.moved){if(steps)choose(song+steps)}else toggle();
 turning=null;
};
wheel.onpointercancel=()=>turning=null;
wheel.onclick=e=>{if(!e.detail)toggle()};
/* One frame cursor and one visitor print per cartridge, only for this visit. */
const strip=$('#strip'),rail=$('#rail'),cells=[],tins=all('.cassette');
const rolls=[exposures,returnTrip],places=[0,0],prints=['',''];
let reel=0,position=0,photo=0,drag,flipped=false,swapping=false;
const filmPath=()=>'roll/'+(reel+1);
const shot=()=>prints[reel];
function positionFilm(value,animate=true){
 position=limit(value,0,7);
 const n=Math.round(position),step=rail.offsetHeight;
 strip.classList.toggle('drag',!animate||reduce.matches);
 strip.style.transform='translate3d('+(position+1.74)*step+'px,0,0)';
 $('#enlarge').textContent=n===7&&!shot()?'Camera':'Open '+two(n+1);
 $('#pull').textContent=n===7?'Roll back':'Pull film';
 $('#rewind').disabled=n===0;
 cells.forEach((c,i)=>{c.tabIndex=i===n?0:-1;c.setAttribute('aria-current',String(i===n))});
}
function openFrame(i){
 if(swapping)return;
 position=limit(i,0,7);
 go(position===7&&!shot()?'camera/'+(reel+1):'print/'+(position+1)+'/'+(reel+1));
}
function updateCell(){
 const b=cells[7];b.replaceChildren();
 if(shot()){const img=new Image();img.src=shot();img.alt='Your photograph';b.append(img)}
 else{const mark=element('span');mark.textContent='One left.';b.append(mark)}
 const num=element('small');num.textContent='08';b.append(num);
 b.setAttribute('aria-label',shot()?'Your photograph':'Use the last exposure');
}
function loadRoll(n,animate=false){
 places[reel]=Math.round(position);
 reel=n;position=places[n];drag=null;
 rail.dataset.reel=String(n+1);
 tins.forEach((tin,i)=>{
  const selected=i===reel;
  tin.setAttribute('aria-pressed',selected);
  tin.setAttribute('aria-label',(selected?'Roll ':'Load roll ')+two(i+1)+(i?' in brick red':' in green'));
  tin.querySelector('span').textContent=(selected?'Roll ':'Load ')+two(i+1);
 });
 for(let i=0;i<7;i++){
  const [name,alt]=rolls[n][i],img=cells[i].querySelector('img');
  img.alt=alt;img.src=src(name+'.webp');
  cells[i].setAttribute('aria-label','Frame '+two(i+1)+'. '+alt);
 }
 updateCell();positionFilm(position,false);
 if(animate&&!reduce.matches){
  $('#slot').animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],
   {duration:520,delay:260,fill:'backwards',easing:'cubic-bezier(.2,.65,.22,1)'});
 }
}
async function exchange(n){
 if(swapping||n===reel||drag)return;
 swapping=true;
 if(!reduce.matches){
  const retract=$('#slot').animate([{clipPath:'inset(0 0 0 0)'},{clipPath:'inset(0 100% 0 0)'}],
   {duration:255,easing:'ease-in',fill:'forwards'});
  await retract.finished.catch(()=>{});retract.cancel();
 }
 swapping=false;
 if(page==='roll'&&n!==reel)go('roll/'+(n+1));
}
tins.forEach((tin,n)=>tin.onclick=()=>{if(n===reel)positionFilm(0);else exchange(n)});
for(let i=0;i<8;i++){
 const b=button('',e=>{if(e.detail===0)openFrame(i)});b.className='cell';
 if(i<7){
  const img=new Image();img.loading='lazy';img.decoding='async';
  const num=element('small');num.textContent=two(i+1);b.append(img,num);
 }
 cells.push(b);strip.append(b);
}
loadRoll(0);
rail.onpointerdown=e=>{
 if(e.button||!e.isPrimary||swapping||e.target.closest('.cassette'))return;
 rail.setPointerCapture(e.pointerId);
 drag={at:position,x:e.clientX,target:cells.indexOf(e.target.closest('.cell')),id:e.pointerId,distance:0};
};
rail.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return;
 drag.distance=e.clientX-drag.x;
 positionFilm(drag.at+drag.distance/rail.offsetHeight,false);
};
rail.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return;
 const {distance,at,target}=drag;drag=null;
 if(Math.abs(distance)<6&&target!==-1){openFrame(target);return}
 let snap=Math.round(position);
 if(snap===at&&Math.abs(distance)>Math.min(44,rail.offsetHeight*.14))snap+=Math.sign(distance);
 positionFilm(snap);
};
rail.onpointercancel=()=>{drag=null;positionFilm(Math.round(position))};
$('#rewind').onclick=()=>positionFilm(0);
$('#pull').onclick=()=>positionFilm(position>=7?6:Math.round(position)+1);
$('#enlarge').onclick=()=>openFrame(Math.round(position));
function turn(value){
 flipped=value;$('#printPage').classList.toggle('flipped',value);
 $('#printPage').setAttribute('aria-label',value?(photo===7?'You were here.':rolls[reel][photo][2])+' Show front.':'Turn photograph over');
 $('#flip').textContent=value?'Photograph':'Turn over';
}
let printSerial=0;
function print(i){
 position=photo=i;
 const [name,alt,line]=rolls[reel][i],picture=$('#photo'),serial=++printSerial;
 picture.src=i===7?shot():src(name+'.webp');picture.alt=alt;
 // Keep the contact print visible until the full scan is decoded.
 if(i!==7)loadImage(src(name+'-print.webp')).then(img=>{
  if(page==='print'&&serial===printSerial)picture.src=img.src;
 }).catch(()=>{});
 $('#verse').textContent=i===7?'You were here.':line;
 $('#stamp').textContent='Roll '+two(reel+1)+'  ·  '+two(i+1)+' / 08';
 $('#after').textContent=i===7?'Finish':i===6&&!shot()?'Camera':'Next';
 $('#before').disabled=i===0;turn(false);
}
$('#before').onclick=()=>openFrame(photo-1);
$('#after').onclick=()=>photo===7?go(filmPath()):openFrame(photo+1);
$('#flip').onclick=()=>turn(!flipped);
const reader=createPhotobook(book,src,reduce);
function change(delta){
 if(page==='roll'){if(swapping)return;positionFilm(Math.round(position)+delta);if(cells.includes(document.activeElement))cells[Math.round(position)].focus({preventScroll:true})}
 if(page==='sleeve')reader.turn(delta);
 if(page==='print'){if(delta>0)$('#after').click();else if(photo>0)openFrame(photo-1)}
 if(page==='disc')choose(song+delta);
}
{
 const b=$('#printPage');
 let down;
 const tap=()=>turn(!flipped);
 b.onpointerdown=e=>{if(e.isPrimary&&!e.button){down=e.clientX;b.setPointerCapture(e.pointerId)}};
 b.onpointerup=e=>{
  if(down==null)return;
  const dx=e.clientX-down;down=null;
  if(Math.abs(dx)>32)change(-Math.sign(dx));else tap();
 };
 b.onpointercancel=()=>down=null;
 b.onclick=e=>{if(!e.detail)tap()};
}
let wheelAt=-1000;
addEventListener('wheel',e=>{
 if(!['disc','roll','print','sleeve'].includes(page)||e.ctrlKey)return;
 const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
 if(performance.now()-wheelAt>340&&Math.abs(d)>4){wheelAt=performance.now();change(Math.sign(d))}
},{passive:true});
/* The negative and the developed print remain in this document only. */
const video=$('video'),view=$('#view'),stockButtons=[],upload=$('#file');
let stock=0,stream=null,front=true,token=0,mode='idle',previewFrame=0,previewAt=0,imported=null;
const printLogo=new Image();printLogo.src=src('en-clair-title.png');
const sample=new Image();sample.onload=()=>{if(page==='camera')previewStill()};sample.src=src('window.webp');
function stop(){
 ++token;cancelAnimationFrame(previewFrame);
 if(stream)for(const track of stream.getTracks())track.stop();
 stream=null;video.srcObject=null;
}
function cameraScreen(next){
 mode=next;
 const done=next==='done',pending=next==='pending';
 show($('#stock'),!done&&!pending);show($('#finder'),!done);
 show($('#sight'),next==='live'||next==='import');show($('#gate'),next==='idle');
 show($('#live'),next==='live'||next==='import');show($('#cancel'),pending);
 $('#live').classList.toggle('importing',next==='import');show($('#switch'),next==='live');show($('#review'),done);show($('#result'),done);
 $('#private').textContent=done?'Frame 08 · Save before leaving.':pending?'Waiting for the camera…':'Only on this device.';
 if(!done)previewStill();
}
function cameraIdle(){stop();imported=null;cameraScreen('idle')}
function expose(source,target,mirror,stockId,grain){
 const w=target.width,h=target.height,sw=source.videoWidth||source.naturalWidth,sh=source.videoHeight||source.naturalHeight;
 if(!sw||!sh)return false;
 const c=target.getContext('2d',{willReadFrequently:true}),scale=Math.max(w/sw,h/sh);
 c.save();if(mirror){c.translate(w,0);c.scale(-1,1)}
 c.drawImage(source,(w-sw*scale)/2,(h-sh*scale)/2,sw*scale,sh*scale);c.restore();
 const rgba=c.getImageData(0,0,w,h),d=rgba.data;
 let seed=grain>1?Math.random()*2147483647:205;
 for(let i=0;i<d.length;i+=4){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const n=(seed/4294967296-.5)*grain*10,r=d[i],g=d[i+1],b=d[i+2],l=r*.26+g*.62+b*.12;
  if(stockId===2)d[i]=d[i+1]=d[i+2]=l*1.11-11+n;
  else if(stockId===1){d[i]=r*.88+l*.03+5+n;d[i+1]=g*.97+7+n;d[i+2]=b*1.01+11+n}
  else{d[i]=r*1.015+14+n;d[i+1]=g*.984+7+n;d[i+2]=b*.89+5+n}
 }
 c.putImageData(rgba,0,0);return true;
}
const mirror=()=>mode==='live'&&(stream?.getVideoTracks()[0]?.getSettings?.().facingMode|| (front?'user':'environment'))==='user';
function previewStill(){
 const vertical=portrait.matches,w=vertical?432:640,h=vertical?576:480;
 if(view.width!==w){view.width=w;view.height=h}
 if(mode==='live'){if(video.readyState>=2)expose(video,view,mirror(),stock,1)}
 else if(mode==='import'&&imported)expose(imported,view,false,stock,1);
 else if(sample.naturalWidth)expose(sample,view,false,stock,1);
}
function preview(now){
 if(mode!=='live')return;
 if(now-previewAt>=50){previewStill();previewAt=now}
 previewFrame=requestAnimationFrame(preview);
}
function chooseStock(index){
 stock=index;stockButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(stock===i)));previewStill();
}
stocks.forEach((name,i)=>{const b=button(name,()=>chooseStock(i));stockButtons.push(b);$('#stock').append(b)});
async function openCamera(){
 stop();const key=token;
 if(!navigator.mediaDevices?.getUserMedia){cameraIdle();message('Camera unavailable. Try Import photo.');return}
 cameraScreen('pending');
 try{
  const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:front?'user':'environment'},width:{ideal:1920},height:{ideal:1440}},audio:false});
  if(key!==token||page!=='camera'||document.hidden){feed.getTracks().forEach(t=>t.stop());return}
  stream=feed;video.srcObject=stream;
  feed.getVideoTracks()[0].onended=()=>{if(token===key)cameraIdle()};
  await video.play();
  if(token===key){cameraScreen('live');preview(0)}
 }catch(e){
  if(token!==key)return;
  cameraIdle();message(e.name==='NotAllowedError'?'Camera access declined. Try Import photo.':'No camera found. Try Import photo.');
 }
}
$('#start').onclick=openCamera;
$('#switch').onclick=()=>{front=!front;openCamera()};
$('#end').onclick=$('#cancel button').onclick=cameraIdle;
$('#import').onclick=()=>upload.click();
upload.onchange=async()=>{
 const file=upload.files[0];if(!file)return;
 const url=URL.createObjectURL(file);upload.value='';const serial=++token;
 try{const img=await loadImage(url);if(serial!==token||page!=='camera')return;imported=img;cameraScreen('import')}
 catch{message('Try a JPEG or PNG photograph.')}finally{URL.revokeObjectURL(url)}
};
$('#shutter').onclick=()=>{
 if(!['live','import'].includes(mode))return;
 const raw=element('canvas'),out=element('canvas');
 const w=raw.width=portrait.matches?1200:1600,h=raw.height=portrait.matches?1600:1200;
 if(!expose(imported||video,raw,mirror(),stock,2.15)){message('Wait for the viewfinder.');return}
 stop();imported=null;
 out.width=w+94;out.height=h+160;
 const c=out.getContext('2d');
 c.fillStyle='#f6f1df';c.fillRect(0,0,out.width,out.height);c.drawImage(raw,47,45);
 c.fillStyle='#1c3526';c.font='29px Type,monospace';
 if(printLogo.naturalWidth)c.drawImage(printLogo,48,h+70,342,67);else c.fillText('After August',48,h+112);
 const date=new Date();
 c.textAlign='right';c.fillText(stocks[stock]+'    '+[date.getFullYear(),two(date.getMonth()+1),two(date.getDate())].join('.')+'    '+two(reel+1)+'-08',w+45,h+112);
 
 prints[reel]=out.toDataURL('image/jpeg',.95);
 setPrint();
 position=7;updateCell();cameraScreen('done');
};
function setPrint(){
 const data=shot();
 if(!data){$('#result').removeAttribute('src');$('#save').removeAttribute('href');return}
 $('#result').src=data;$('#save').href=data;
 $('#save').download='After-August-'+two(reel+1)+'-08-'+Date.now()+'.jpg';
}
$('#retake').onclick=cameraIdle;
$('#see').onclick=()=>{position=7};
addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&page==='camera'&&['pending','live'].includes(mode))cameraIdle()});
function route(){
 const [raw,id,rollId]=location.hash.slice(1).split('/');
 let dest=['desk','sleeve','disc','print','roll','camera'].includes(raw)?raw:'desk';
 const slot=limit((Number(id)||1)-1,0,7)|0;
 const code=dest==='print'?rollId:(dest==='roll'||dest==='camera')?id:null;
 const chosen=code==='2'?1:code==='1'?0:reel;
 if(chosen!==reel)loadRoll(chosen,page==='roll'&&dest==='roll');
 if(dest==='print'&&slot===7&&!shot())dest='camera';
 const from=page;
 if(from==='sleeve'&&dest!=='sleeve')reader.close();
 if(from==='camera'&&dest!=='camera'){stop();imported=null}
 if(from==='desk'&&document.activeElement?.classList.contains('spot'))lastFocus=document.activeElement;
 reset();drag=null;turning=null;show($('#notice'),false);
 page=dest;
 for(const section of all('main section'))show(section,section.id===page);
 document.body.classList.toggle('dark',page==='camera');
 const desk=page==='desk';
 show($('#mark'),desk);show($('#back'),!desk);
 const backToFilm=page==='print'||(page==='camera'&&!!id);
 $('#back').href=backToFilm?'#'+filmPath():'#desk';$('#back').textContent=backToFilm?'Back to film':'Put down';
 $('#see').href='#'+filmPath();
 document.title=({roll:'Film',disc:'Listen',print:'Frame '+two(slot+1),camera:'Camera',sleeve:'Sleeve',desk:'V'})[page]+' — After August';
 if(page==='print')print(slot);
 if(page==='roll')positionFilm(Math.round(position),false);
 if(page==='disc'){music();requestMusic()}
 if(page==='sleeve')reader.open();
 if(page==='camera'){setPrint();cameraScreen(shot()?'done':'idle')}
 if(from)(desk&&lastFocus?lastFocus:$('#'+page)).focus({preventScroll:true});
}
addEventListener('hashchange',route);
addEventListener('keydown',e=>{
 if(e.metaKey||e.altKey||e.ctrlKey)return;
 if(e.key==='Escape'){
  if(page==='sleeve'&&reader.unzoom())return;
  if(press||opening){reset();return}
  if(page==='camera'&&['live','pending','import'].includes(mode)){cameraIdle();return}
  go($('#back').hash.slice(1));
 }
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  e.preventDefault();
  if(page==='desk'){
   const links=all('.spot'),i=links.indexOf(document.activeElement);
   links[mod(i+(e.key==='ArrowLeft'?-1:1),links.length)].focus();return
  }
  const k=e.key==='ArrowRight'?1:-1;
  if(page==='camera'&&mode!=='done')chooseStock(mod(stock+k,3));else change(k);
 }
 if(e.code==='Space'&&!e.target.closest('button,a,input')){
  e.preventDefault();
  if(page==='camera'&&['live','import'].includes(mode))$('#shutter').click();
  else if(page==='print')turn(!flipped);
  else if(page==='roll')openFrame(Math.round(position));else toggle();
 }
});
addEventListener('resize',resize);portrait.addEventListener('change',resize);
resize();music();chooseStock(0);route();
})();
