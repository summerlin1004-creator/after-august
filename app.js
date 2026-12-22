'use strict';
(()=>{
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const two=n=>String(n).padStart(2,'0'), mod=(i,l)=>(i%l+l)%l, limit=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const src=file=>window.portfolioFiles?.[file]||'assets/'+file+(file==='poster.webp'?'?v=03-wide':'');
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
let hintState=null;
function prompt(text){
 if(hintState===text)return;
 hintState=text;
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
   if(sequence===load)move();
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
 pose+=limit(max-pose,-dt/360,dt/485);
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
 if(pose!==max)anim=requestAnimationFrame(step);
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
 grip.style.transform='translate3d('+(e.clientX-10)+'px,'+(e.clientY-10)+'px,0)';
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
let trackPosition=0,trackDuration=0,pausePending=false;
function spin(time){
 spinId=0;
 if(page!=='disc')return;
 if(!reduce.matches&&!turning&&playing&&spinTime&&time)rotation+=Math.min(time-spinTime,50)*.014;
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
// On compact displays, keep one set of controls and a direct link to the same track.
const compact=matchMedia('(max-aspect-ratio:1/1), (max-height:575px)');
function manual(){
 if(playing)return;
 clearTimeout(watchdog);if(!ready)embedFailed=true;intent=false;music();
 if(page==='desk')go('disc');
 if(page==='disc'||page==='desk')message(embedFailed||compact.matches?'Preview unavailable. Open this track on Spotify.':'Tap Play inside the Spotify player.');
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
 if(widget)widget.title='Spotify preview';
 if(!widget||!widget.getAttribute('src'))return;
 const address=new URL(widget.src,document.baseURI);
 if(address.hostname!=='open.spotify.com'||address.searchParams.get('locale')==='en')return;
 address.searchParams.set('locale','en');
 widget.src=address.href;
}
const languageWatcher=new MutationObserver(englishPlayer);
languageWatcher.observe($('#stream'),{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
function playingTrack(){
 if(playing||pausePending)return;
 clearTimeout(watchdog);playing=intent=true;music();
}
function playbackUpdate({data:d}){
 if(d.playingURI&&d.playingURI!==uri(song))return;
 if(d.isBuffering)return;
 if(pausePending){
  if(d.isPaused)pausePending=false;
  return;
 }
 // Spotify reports the preview's own duration. At completion the cursor
 // can reach the end before a pause, or reset to zero with the pause.
 const previous=trackPosition;
 if(d.duration>0)trackDuration=d.duration;
 if(Number.isFinite(d.position))trackPosition=d.position;
 const atEnd=trackDuration>0&&trackPosition>=trackDuration-(d.isPaused?50:0);
 const reset=d.isPaused&&trackPosition===0&&previous>0;
 if(playing&&intent&&(atEnd||reset)){
  choose(song+1,true);
  return;
 }
 if(!d.isPaused)playingTrack();
 else if(playing){playing=intent=false;music()}
}
window.onSpotifyIframeApiReady=player=>{
 api=player;
 loaded=song;
 api.createController($('#mount'),{uri:uri(song),width:'100%',height:80,locale:'en'},ctl=>{
  controller=ctl;
  ctl.addListener('ready',()=>{
   ready=true;embedFailed=false;$('#stream').classList.add('ready');
   if(song!==loaded){loaded=song;ctl.loadUri(uri(song),false,0,'dark')}
   if(intent&&!playing){ctl.play();waitForPlay()}
  });
  ctl.addListener('playback_started',e=>{
   if(e.data.playingURI&&e.data.playingURI!==uri(song))return;
   playingTrack();
  });
  ctl.addListener('playback_update',playbackUpdate);
 });
};
function choose(i,start=intent){
 const next=mod(i,tracks.length);
 if(next!==song){trackPosition=trackDuration=0;playing=false}
 song=next;intent=start;pausePending=false;clearTimeout(watchdog);
 if(embedFailed&&start){
  intent=false;music();window.open($('#listen').href,'_blank','noopener,noreferrer');return;
 }
 requestMusic();
 if(ready&&controller){
  if(loaded!==song){
   loaded=song;controller.loadUri(uri(song),false,0,'dark');
  }
  if(start){
   if(trackPosition>0)controller.resume();else controller.play();
  }else{pausePending=playing;playing=false;controller.pause()}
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
 const b=turning?.box||wheel.getBoundingClientRect();
 return Math.atan2(e.clientY-b.y-b.height/2,e.clientX-b.x-b.width/2)*180/Math.PI;
}
wheel.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 wheel.setPointerCapture(e.pointerId);
 turning={box:wheel.getBoundingClientRect(),id:e.pointerId,angle:angle(e),start:rotation,delta:0,moved:false};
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
 if(turning.moved){
  if(steps)choose(song+steps);
 }else toggle();
 turning=null;
};
wheel.onpointercancel=()=>turning=null;
wheel.onclick=e=>{if(!e.detail)toggle()};
/* One frame cursor and one visitor print per cartridge, only for this visit. */
const strip=$('#strip'),rail=$('#rail'),cells=[],tins=all('.cassette');
const rolls=[exposures,returnTrip],places=[0,0],prints=['',''];
let reel=0,position=0,photo=0,drag,flipped=false,swapping=false;
let retract;
const filmPath=()=>'roll/'+(reel+1);
const shot=()=>prints[reel];
let queuedDrag=0,marked=-1;
function positionFilm(value,animate=true){
 position=limit(value,0,7);
 const n=Math.round(position);
 strip.classList.toggle('drag',!animate||reduce.matches);
 // Keep fractions of a pixel through resize, including high density screens.
 strip.style.transform='translate3d(calc(var(--pitch) * '+(position+1.65)+'),0,0)';
 if(n===marked)return;
 marked=n;
 $('#enlarge').textContent=n===7&&!shot()?'Camera':'Open '+two(n+1);
 $('#pull').textContent=n===7?'Roll back':'Pull film';
 $('#rewind').disabled=n===0;
 const follow=cells.includes(document.activeElement);
 cells.forEach((c,i)=>{c.tabIndex=i===n?0:-1;c.setAttribute('aria-current',String(i===n))});
 if(follow)cells[n].focus({preventScroll:true});
}
function stopDrag(){
 cancelAnimationFrame(queuedDrag);queuedDrag=0;drag=null;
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
// Read positions twice per swap. Only the transforms are animated.
function anchors(){
 return tins.map(tin=>{
  const metal=tin.querySelector('.metal'),rect=metal.getBoundingClientRect();
  return {metal,x:rect.left+rect.width/2,y:rect.top+rect.height/2,
   size:metal.firstElementChild.offsetWidth,angle:parseFloat(getComputedStyle(metal.firstElementChild).rotate)||0};
 });
}
const easeOut='cubic-bezier(.22,.76,.22,1)';
function loadRoll(n,animate=false){
 retract?.cancel();retract=null;
 const before=animate&&!reduce.matches?anchors():null;
 places[reel]=Math.round(position);
 reel=n;position=places[n];stopDrag();marked=-1;
 rail.dataset.reel=String(n+1);
 $('#rollNumber').textContent='Roll '+two(n+1);
 tins.forEach((tin,i)=>{
  const selected=i===reel;
  tin.setAttribute('aria-pressed',selected);
  tin.setAttribute('aria-label',(selected?'Rewind roll ':'Load roll ')+two(i+1)+(i?' in brick red':' in green'));

 });
 for(let i=0;i<7;i++){
  const [name,alt]=rolls[n][i],img=cells[i].querySelector('img');
  img.loading=Math.abs(position-i)<=1?'eager':'lazy';
  img.alt=alt;img.src=src(name+'.webp');
  cells[i].setAttribute('aria-label','Frame '+two(i+1)+'. '+alt);
 }
 updateCell();positionFilm(position,false);
 if(!before)return;
 const after=anchors();
 after.forEach(({metal,x,y,angle,size},i)=>{
  const from=before[i],active=i===reel;
  const dx=from.x-x,dy=from.y-y,s=from.size/size,a=from.angle-angle;
  const transform=(x,y,r,k)=>'translate3d('+x+'px,'+y+'px,0) rotate('+r+'deg) scale('+k+')';
  metal.animate([
   {transform:transform(dx,dy,a,s)},
   {transform:transform(dx*.52+(active?1:-1)*Math.min(50,innerWidth*.08),dy*.52-22,a*.5,(s+1)*.53),offset:.48},
   {transform:'none'}
  ],{duration:460,easing:'cubic-bezier(.38,.06,.16,1)',fill:'backwards'});
  if(!active)metal.nextElementSibling.animate([{opacity:0},{opacity:1}],{delay:275,duration:165,fill:'backwards'});
 });
 swapping=true;
 const feed=$('#feed');
 const run=feed.animate([{transform:'translateX(-100%)'},{transform:'none'}],{duration:380,delay:325,fill:'backwards',easing:easeOut});
 run.finished.catch(()=>{}).finally(()=>{swapping=false});
}
async function exchange(n){
 if(swapping||n===reel||drag)return;
 const old=reel;
 if(!reduce.matches){
  swapping=true;
  retract=$('#feed').animate([{transform:'none'},{transform:'translateX(-100%)'}],
   {duration:200,easing:'cubic-bezier(.52,.1,.82,.52)',fill:'forwards'});
  await retract.finished.catch(()=>{});
  swapping=false;
  if(page==='roll'&&old===reel)go('roll/'+(n+1));else retract?.cancel();
 }else go('roll/'+(n+1));
}
tins.forEach((tin,n)=>tin.onclick=()=>{if(n!==reel)exchange(n);else if(!drag&&!swapping)positionFilm(0)});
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
 if(e.button||!e.isPrimary||swapping||drag)return;
 e.preventDefault();
 const step=parseFloat(getComputedStyle(rail).height);
 const offset=new DOMMatrixReadOnly(getComputedStyle(strip).transform).m41;
 rail.setPointerCapture(e.pointerId);
 const at=limit(offset/step-1.65,0,7);
 drag={at,step,x:e.clientX,target:cells.indexOf(e.target.closest('.cell')),id:e.pointerId,distance:0};
 positionFilm(at,false);
};
rail.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return;
 drag.distance=e.clientX-drag.x;
 if(!queuedDrag)queuedDrag=requestAnimationFrame(()=>{
  queuedDrag=0;
  if(drag)positionFilm(drag.at+drag.distance/drag.step,false);
 });
};
rail.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return;
 const {at,step,target,x}=drag,distance=e.clientX-x;stopDrag();
 if(Math.abs(distance)<6&&target!==-1){openFrame(target);return}
 let snap=Math.round(at+distance/step);
 if(snap===Math.round(at)&&Math.abs(distance)>Math.min(46,step*.14))snap+=Math.sign(distance);
 positionFilm(snap);
};
rail.onlostpointercapture=rail.onpointercancel=()=>{if(drag){stopDrag();positionFilm(Math.round(position))}};
$('#rewind').onclick=()=>{if(!drag&&!swapping)positionFilm(0)};
$('#pull').onclick=()=>{if(!drag&&!swapping)positionFilm(position>=7?6:Math.round(position)+1)};
$('#enlarge').onclick=()=>openFrame(Math.round(position));
function turn(value){
 flipped=value;$('#printPage').classList.toggle('flipped',value);
 $('#printPage').setAttribute('aria-label',value?(photo===7?'You were here.':rolls[reel][photo][2])+' Show front.':'Turn photograph over');
 $('#flip').textContent=value?'Photograph':'Turn over';
}
let printSerial=0;
function slidePrint(from){
 const box=$('#lightbox');
 box.getAnimations().forEach(a=>a.cancel());
 box.style.transform='';
 if(reduce.matches||!from)return;
 box.animate([{transform:'translate3d('+from+'px,0,0) rotate('+(from>0?1.6:-1.6)+'deg)',opacity:.66},
  {transform:'none',opacity:1}],{duration:330,easing:easeOut});
}
function print(i,previous){
 slidePrint(previous==='print'?Math.sign(i-photo)*Math.min(100,innerWidth*.18):0);
 if(flipped){
  const b=$('#printPage');
  b.style.transition='none';turn(false);
  requestAnimationFrame(()=>{b.style.transition=''});
 }
 position=photo=i;
 const [name,alt,line]=rolls[reel][i],picture=$('#photo'),serial=++printSerial;
 const preview=i===7?shot():src(name+'.webp');
 picture.alt=alt;
 if(previous==='print'&&i!==7){
  const thumb=cells[i].querySelector('img');
  if(thumb.complete&&thumb.naturalWidth)picture.src=preview;
  else loadImage(preview).then(()=>{
   if(serial===printSerial&&picture.src!==new URL(src(name+'-print.webp'),document.baseURI).href)picture.src=preview;
  }).catch(()=>{});
 }else picture.src=preview;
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
 if(page==='roll'){if(swapping||drag)return;positionFilm(Math.round(position)+delta)}
 if(page==='sleeve')reader.turn(delta);
 if(page==='print'){if(delta>0)$('#after').click();else if(photo>0)openFrame(photo-1)}
 if(page==='disc')choose(song+delta);
}
{
 const b=$('#printPage');
 let down;
 const tap=()=>turn(!flipped);
 const box=$('#lightbox');
 b.onpointerdown=e=>{
  if(!e.isPrimary||e.button)return;
  down={x:e.clientX,id:e.pointerId};b.setPointerCapture(e.pointerId);
 };
 b.onpointermove=e=>{
  if(e.pointerId!==down?.id||reduce.matches)return;
  const dx=e.clientX-down.x;
  if(Math.abs(dx)<5)return;
  const offset=limit(dx*(photo===0&&dx>0 ? .12 : .4),-110,110);
  box.style.transform='translate3d('+offset+'px,0,0) rotate('+offset*.019+'deg)';
 };
 b.onpointerup=e=>{
  if(e.pointerId!==down?.id)return;
  const dx=e.clientX-down.x;down=null;
  box.style.transform='';
  if(Math.abs(dx)>32){
   if(photo===0&&dx>0)slidePrint(dx*.12);
   else change(-Math.sign(dx));
  }else if(Math.abs(dx)<9)tap();
 };
 b.onlostpointercapture=b.onpointercancel=()=>{down=null;box.style.transform=''};
 b.onclick=e=>{if(!e.detail)tap()};
}
// Consume one trackpad gesture, including its momentum tail. A mouse notch
// after a pause, or a deliberate reversal, starts a new gesture.
let wheelAt=-1000,integral=0,wheelUsed=false,wheelDir=0;
addEventListener('wheel',e=>{
 if(!['disc','roll','print','sleeve'].includes(page)||e.ctrlKey||e.metaKey)return;
 const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
 if(!d)return;
 const now=performance.now(),dir=Math.sign(d);
 if(now-wheelAt>130||dir!==wheelDir){integral=0;wheelUsed=false}
 wheelAt=now;wheelDir=dir;
 integral+=Math.abs(d)*(e.deltaMode===0?1:32);
 if(!wheelUsed&&integral>=24){change(dir);wheelUsed=true}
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
 if(stock!==index&&!reduce.matches&&page==='camera'){
  view.getAnimations().forEach(a=>a.cancel());
  view.animate([{opacity:.63},{opacity:1}],{duration:195,easing:'ease-out'});
 }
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
 position=7;marked=-1;updateCell();cameraScreen('done');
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
 if(dest!=='roll')retract?.cancel();
 if(chosen!==reel)loadRoll(chosen,page==='roll'&&dest==='roll');
 if(dest==='print'&&slot===7&&!shot())dest='camera';
 const from=page;
 if(from==='sleeve'&&dest!=='sleeve')reader.close();
 if(from==='camera'&&dest!=='camera'){stop();imported=null}
 if(from==='desk'&&document.activeElement?.classList.contains('spot'))lastFocus=document.activeElement;
 reset();stopDrag();turning=null;show($('#notice'),false);
 page=dest;
 for(const section of all('main section'))show(section,section.id===page);
 document.body.classList.toggle('dark',page==='camera');
 const desk=page==='desk';
 show($('#mark'),desk);show($('#back'),!desk);
 const backToFilm=page==='print'||(page==='camera'&&!!id);
 $('#back').href=backToFilm?'#'+filmPath():'#desk';$('#back').textContent=backToFilm?'Back to film':'Put down';
 $('#see').href='#'+filmPath();
 document.title=({roll:'Film',disc:'Listen',print:'Frame '+two(slot+1),camera:'Camera',sleeve:'Sleeve',desk:'V'})[page]+' — After August';
 if(page==='print')print(slot,from);
 if(page==='roll'){
  marked=-1;positionFilm(Math.round(position),false);
  if((!from||from==='desk')&&!reduce.matches){
   $('#feed').animate([{transform:'translateX(-15%)'},{transform:'none'}],{duration:460,easing:easeOut});
  }
 }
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
// The first ripple starts at the return stroke of the shared A on the printed poster.
// The water is rendered on a small grid. The lettering stays at its original resolution.
function prologue(){
 const root=document.documentElement,curtain=$('#arrival');
 if(!curtain)return;
 if(!root.classList.contains('arriving')||reduce.matches||page!=='desk'){
  root.classList.remove('arriving');curtain.remove();return;
 }
 const surface=$('#wake'),ink=$('#titleInk'),header=$('header'),main=$('main');
 const began=performance.now();
 let frame=0,ended=false,letterTime=0,deskReady=false;
 let width,height,water,field,exitTime=0;
 const smooth=x=>{x=limit(x);return x*x*(3-2*x)};
 const finish=()=>{
  if(ended)return;
  ended=true;clearTimeout(watch);cancelAnimationFrame(frame);
  root.classList.remove('arriving');curtain.remove();
  header.inert=main.inert=false;
  removeEventListener('keydown',skip,true);
  removeEventListener('hashchange',finish);
  removeEventListener('pagehide',finish);
  reduce.removeEventListener('change',finish);
 };
 function skip(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key!=='Tab'){e.preventDefault();e.stopImmediatePropagation()}
  finish();
 }
 const watch=setTimeout(finish,4200);
 try{
  curtain.onclick=finish;
  addEventListener('keydown',skip,true);
  addEventListener('hashchange',finish);
  addEventListener('pagehide',finish);
  reduce.addEventListener('change',finish);
  header.inert=main.inert=true;
  $('#rest').decode().then(()=>{deskReady=true},()=>{deskReady=true});
  loadImage(src('poster.webp')).then(poster=>{
   if(ended||exitTime)return;
   const c=ink.getContext('2d');
   // Keep the complete shared A in frame on the taller A1 print.
   const sw=poster.naturalWidth*.968,sh=sw*ink.height/ink.width;
   const sx=(poster.naturalWidth-sw)/2,sy=poster.naturalHeight*.49-sh/2;
   c.drawImage(poster,sx,sy,sw,sh,0,0,ink.width,ink.height);
   // Key the lemon ink from the same web edition as the back of the book.
   const print=c.getImageData(0,0,1042,864),rgba=print.data;
   for(let i=0;i<rgba.length;i+=4){
    const r=rgba[i],g=rgba[i+1],b=rgba[i+2];
    const a=smooth((Math.min(r-b,g-b+28)-58)/123);
    rgba[i]=Math.max(224,r+5);rgba[i+1]=Math.max(183,g+4);rgba[i+2]=Math.min(b+9,68);rgba[i+3]=255*a;
   }
   c.putImageData(print,0,0);
   letterTime=performance.now();
  }).catch(()=>{});
  weave();
  paint(began);
 }catch{finish()}

 function weave(){
  const tile=element('canvas'),side=tile.width=tile.height=256;
  const pen=tile.getContext('2d'),data=pen.createImageData(side,side);
  let seed=317;
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296-.5}
  const warp=Array.from({length:side},(_,i)=>rnd()*32+Math.cos(i*Math.PI/2)*15);
  for(let y=0;y<side;y++){
   const weft=22*rnd()+8*Math.sin(y*Math.PI/2);
   for(let x=0;x<side;x++){
    const k=(x+y*side)*4;
    data.data[k]=data.data[k+1]=data.data[k+2]=128+warp[x]+weft+103*rnd();
    data.data[k+3]=255;
   }
  }
  pen.putImageData(data,0,0);
  curtain.style.setProperty('--weave','url('+tile.toDataURL()+')');
 }

 function size(){
  width=innerWidth;height=innerHeight;
  const scale=Math.min(1,Math.sqrt(110000/(width*height)));
  const w=surface.width=Math.ceil(width*scale),h=surface.height=Math.ceil(height*scale);
  const sign=Math.min(width*.79,height*.65,880);
  ink.style.width=sign+'px';
  const cx=width*.5-sign*.443,cy=height*.5+sign*.211;
  const gap=sign*.287,aspect=width<height ? .83 : .69;
  const radius=new Uint16Array(w*h),tone=new Float32Array(w*h),glint=new Float32Array(w*h);
  const base=new Float32Array(w*h);
  let max=0;
  for(let i=0;i<w*h;i++){
   const x=((i%w+.5)*width/w-cx)/gap,y=((Math.floor(i/w)+.5)*height/h-cy)/gap;
   const v=(y+.13*x)/aspect,u=x+.08*y;
   const d=Math.hypot(u,v),a=Math.atan2(v,u);
   const w1=Math.sin(a*3+.44*d),w2=Math.sin(a*5-.69*d);
   const thread=Math.sin(u*6.2+v*1.37+Math.sin(v*5))+Math.cos(v*5-u*3.4);
   const variation=.071*w1+.053*w2+.026*Math.sin(a*7+1.86*d)+.009*thread;
   const dist=d+variation*Math.min(1,d)+.012*d*Math.sin(u+v);
   radius[i]=Math.round(dist*128);max=Math.max(max,radius[i]);
   // Reflections alternate between the green shade and a warm patch of sun.
   tone[i]=smooth(.34+.50*Math.sin(a*2-d*1.58)+.31*w1+.055*thread);
   glint[i]=limit(.53+.23*w2+.24*Math.cos(a*2+d*1.78)+.075*thread+.08*Math.sin(a*9-d),.06,1);
   base[i]=.52+.12*Math.cos(u*.94+v*.68)+.13*w2*Math.min(1,d)+.09*Math.sin(u*.5-v)+.035*thread-.04*d;
  }
  water=surface.getContext('2d');
  field={radius,tone,glint,base,max,bitmap:water.createImageData(w,h),crest:new Float32Array(max+1),alpha:new Uint8Array(max+1)};
 }

 function paint(now){
  if(ended)return;
  try{
   if(width!==innerWidth||height!==innerHeight)size();
   const ms=Math.max(now-began,0);
   if(!exitTime&&((deskReady&&ms>=1650&&(letterTime&&now-letterTime>975||ms>2130))||ms>=3060))exitTime=now;
   const exit=exitTime?limit((now-exitTime)/720):0;
   if(exit>=1){finish();return}
   const {radius,tone,glint,base,max,bitmap,crest,alpha}=field;
   const front=.68+7.6*(1-Math.exp(-ms/1120))+.00016*ms;
   const edge=(max/128+1.6)*exit*exit;
   // A shared radial profile keeps trigonometry out of the per-pixel animation loop.
   for(let j=0;j<=max;j++){
    const d=j/128,age=front-d,phase=(d-.21*front+.068*Math.sin(d*1.7-ms*.0013))*6.283;
    const peak=Math.max(0,Math.cos(phase));
    const wave=.66*peak*peak+.31*Math.pow(peak,8)+.12*Math.sin(phase)-.09;
    crest[j]=smooth(age+.43)*(.67+.31*Math.cos(.83*age))*wave+
     .46*Math.exp(-age*age*6)+.87*exit*Math.exp(-Math.pow(d-edge-.36,2)*7);
    alpha[j]=255*(1-smooth(exit*exit))*(1-smooth((edge-d)/1.35));
   }
   const p=bitmap.data;
   for(let i=0,k=0;i<radius.length;i++,k+=4){
    const j=radius[i],l=base[i],t=tone[i],light=glint[i]*crest[j];
    p[k]=15+26*l+light*(37+100*t);
    p[k+1]=38+36*l+light*(71+42*t);
    p[k+2]=30+22*l+light*(64-41*t);
    p[k+3]=alpha[j];
   }
   water.putImageData(bitmap,0,0);
   if(!curtain.classList.contains('flowing'))curtain.classList.add('flowing');
   ink.style.opacity=letterTime?smooth((now-letterTime)/420)*(1-smooth(exit/.55)):0;
   if(exit)curtain.style.setProperty('--wet',String(1-smooth(exit)));
   frame=requestAnimationFrame(paint);
  }catch{finish()}
 }
}
prologue();


})();
