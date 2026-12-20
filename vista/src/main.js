import {createSamples,resolveSource,isTesla,parseM3U,fetchM3U,profiles} from './sources.js';
import {prefs,getSaved,markFavorite,flush,touchHistory,setPosition,listSaved,clearSaved,forgetPositions,resetData} from './storage.js';
import {PlayerManager} from './players/manager.js';
import {drawIcons,icon,setIcon} from './icons.js';

const $=id=>document.getElementById(id);
const samples=createSamples();
const stage=$('stage'), dialog=$('dialog'), body=$('panel-body');
let selected=samples.youtube, mode, list=[], lastError='', timer, poll, lastSaved=0;
let started=false, seeking=false, taps={time:0,side:0}, playlistSeq=0, confirmation;
let controlsHidden=false, terminal=false, pendingQuality=-1;
const manager=new PlayerManager($('mount'),event);
const current=()=>manager.current;
drawIcons();
document.documentElement.classList.toggle('tesla',isTesla);
function applyProfile(){document.documentElement.classList.toggle('profile-low',prefs.profile==='low');}
applyProfile();

function button(label,fn,cls){
 const el=document.createElement('button');el.type='button';el.textContent=label;
 if(cls)el.className=cls;el.addEventListener('click',fn);return el;
}
function p(text){const el=document.createElement('p');el.textContent=text;return el;}
function input(type,label,value){
 const el=document.createElement('input');el.type=type;el.setAttribute('aria-label',label);
 if(value!=null)el.value=value;return el;
}
function option(label,value,selected){const o=new Option(label,value);o.selected=String(value)===String(selected);return o;}
function select(label,choices,selected,fn){
 const el=document.createElement('select');el.setAttribute('aria-label',label);
 for(const [value,name] of choices)el.add(option(name,value,selected));
 el.addEventListener('change',()=>fn(el.value));return el;
}
function labelRow(text,el){const row=document.createElement('label');row.className='setting';row.append(text,el);return row;}
function time(t){
 if(!Number.isFinite(t))return '0:00';
 t=Math.max(0,Math.floor(t));const mm=Math.floor(t/60),ss=String(t%60).padStart(2,'0');
 return mm>=60?Math.floor(mm/60)+':'+String(mm%60).padStart(2,'0')+':'+ss:mm+':'+ss;
}
function openLink(anchor,source){
 anchor.href=source.url;
 anchor.textContent=source.type==='youtube'?'Open in YouTube ↗':'Open original ↗';
}
function favoriteUI(){
 const f=!!getSaved(selected.id)?.favorite;
 for(const el of [$('favorite'),$('source-favorite')]){
  el.setAttribute('aria-pressed',String(f));
  el.setAttribute('aria-label',f?'Remove from favorites':'Add to favorites');
 }
}
function savePosition(){
 if(started&&current())setPosition(selected.id,current().getCurrentTime(),current().getDuration());
}
function showNotice(text,kind='loading'){
 const notice=$('notice');notice.hidden=false;
 notice.classList.toggle('error',kind==='error');
 $('notice-kind').textContent=({loading:'CONNECTING',error:'PLAYBACK ERROR',action:'PLAYBACK PAUSED'})[kind];
 $('notice-text').textContent=text;
 $('retry').hidden=kind!=='error';
 $('test-switch').hidden=kind!=='error';
 $('notice-diag').hidden=kind!=='error';
 $('notice-open').hidden=kind!=='error';
 if(kind==='error')openLink($('notice-open'),selected);
}
function clearTimer(){clearTimeout(timer);timer=null;}
function clearNotice(){clearTimer();$('notice').hidden=true;}
function slowGuard(text,doShow=true){
 clearTimer();
 if(doShow)showNotice(text);
 timer=setTimeout(()=>{
  terminal=true;manager.pause();
  // Remove partially loaded media on a startup failure (including a stale YouTube iframe).
  if(!started){manager.close();$('poster').hidden=false;$('player-tools').hidden=false;$('native-controls').hidden=true;}
  event('error','Playback is taking too long. Check your connection and retry, or run a local test clip.');
 },16500);
}
function showNative(){controlsHidden=false;$('native-controls').hidden=!current()?.video;}
function event(name,message,code){
 const player=current();
 if(name==='error'){
  lastError=(code?'YouTube '+code+': ':'')+message;
  clearTimer();terminal=true;manager.pause();showNotice(message,'error');return;
 }
 if(name==='youtube-blocked'){
  // Keep all playback controls inside the approved provider's iframe.
  clearNotice();$('form-note').textContent='YouTube is ready. Press Play inside the player.';return;
 }
 if(name==='native-blocked'){clearNotice();showNative();$('form-note').textContent=message;return;}
 if(name==='hls-ready'){
  if(!document.hidden&&!manager.held&&!terminal)manager.playExact();return;
 }
 if(terminal)return;
 if(name==='waiting'&&!document.hidden&&!manager.held){
  if(!timer)slowGuard('Buffering…',!started);return;
 }
 if(name==='loadedmetadata'&&player?.video){
  const pos=getSaved(selected.id)?.lastPosition;
  if(prefs.remember&&pos>0&&pos<player.getDuration()-2)player.seek(pos);
 }
 if(name==='canplay')clearNotice();
 if(name==='playing'){
  if(document.hidden){manager.pause();return;}
  clearNotice();$('form-note').textContent='';
  if(!started){started=true;touchHistory(selected);lastSaved=Date.now();}
 }
 if(name==='pause'||name==='ended'){savePosition();if(started)clearNotice();showNative();}
 refreshControls();
}
function refreshControls(){
 const player=current();if(!player)return;
 if(started&&Date.now()-lastSaved>3500){savePosition();lastSaved=Date.now();}
 const v=player.video;if(!v)return;
 const seek=$('seek'), duration=v.duration, live=player.live;
 const min=live&&v.seekable.length?v.seekable.start(v.seekable.length-1):0;
 const max=live&&v.seekable.length?v.seekable.end(v.seekable.length-1):Number.isFinite(duration)&&duration>0?duration:1;
 if(!seeking){seek.min=String(min);seek.max=String(max);seek.value=String(v.currentTime||0);}
 seek.disabled=!(max>min+0.15)||v.readyState===0;
 const pct=t=>Math.max(0,Math.min(100,100*(t-min)/(max-min||1)))+'%';
 seek.style.setProperty('--progress',pct(v.currentTime));
 seek.style.setProperty('--buffer',pct(v.currentTime+player.buffer));
 $('readout').textContent=live?'LIVE'+(max-v.currentTime>5?' · −'+time(max-v.currentTime):''):time(v.currentTime)+' / '+time(duration);
 $('buffered').textContent=player.buffer>0?Math.round(player.buffer)+'s buffered':'';
 $('live').hidden=!live;
 $('quality').hidden=!player.qualities?.length;
 $('quality').textContent=pendingQuality<0?'Auto':player.qualities?.find(q=>q.i===pendingQuality)?.name.split(' ')[0]||'Quality';
 $('speed').textContent=v.playbackRate+'×';
 $('volume').value=String(Math.round(v.volume*100));
 setIcon($('toggle'),v.paused?'play':'pause');
 $('toggle').setAttribute('aria-label',v.paused?'Play':'Pause');
 setIcon($('mute'),v.muted||v.volume===0?'mute':'volume');
 $('mute').setAttribute('aria-label',v.muted?'Unmute':'Mute');
}
function confirmPark(source){
 if(!isTesla){open(source);return;}
 openPanel('park');
 confirmation=source;
}
function open(source){
 closePanel();
 savePosition();clearInterval(poll);clearNotice();terminal=false;lastError='';
 selected=source;started=false;lastSaved=0;taps={time:0,side:0};pendingQuality=-1;controlsHidden=false;
 $('poster').hidden=true;$('player-tools').hidden=true;
 $('native-controls').hidden=source.type==='youtube';
 $('source-line').hidden=false;
 $('source-name').textContent=source.title;
 openLink($('original'),source);
 favoriteUI();
 $('form-note').textContent='';
 if(source.type==='youtube'){
  // Do not cover the provider’s controls or brand while connecting.
  slowGuard('Connecting to YouTube…',false);
 }else{
  slowGuard(source.type==='hls'?'Opening HLS stream…':'Loading video…');
 }
 const start=source.start||((prefs.remember&&source.type==='youtube')?getSaved(source.id)?.lastPosition:0);
 const p=manager.open(source,{profile:profiles[prefs.profile],quality:prefs.quality,volume:prefs.volume/100,start,requiresProviderPlay:isTesla});
 p.setVolume(prefs.volume/100);
 if(p.video){
  const mark=()=>{if(!current()?.video)return;controlsHidden=!controlsHidden;$('native-controls').hidden=controlsHidden;};
  p.video.addEventListener('click',e=>{
   const rect=e.currentTarget.getBoundingClientRect();
   const side=(e.clientX-rect.left)/rect.width<.5?-1:1;
   const now=performance.now();
   if(now-taps.time<320&&side===taps.side){seekBy(side*10);showNative();taps={time:0,side:0};}
   else{taps={time:now,side};mark();}
  });
  p.video.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();toggleNative();}});
  refreshControls();
 }
 poll=setInterval(()=>{if(!document.hidden&&current()?.getState()==='playing'){if(source.type==='youtube'&&!started)event('playing');else if(Date.now()-lastSaved>4000){savePosition();lastSaved=Date.now();}}},1000);
}
function seekBy(amount){const v=current()?.video;if(v){const limit=Number.isFinite(v.duration)?v.duration:Infinity;current().seek(Math.min(limit,v.currentTime+amount));}}
function toggleNative(){
 const v=current()?.video;if(!v)return;
 if(v.paused){
  if(terminal){confirmPark(selected);return;}
  manager.held=false;
  manager.playExact();
 }else manager.pause();
}
function fullscreen(){
 if(document.fullscreenElement){document.exitFullscreen?.().catch(()=>{});return;}
 if(stage.requestFullscreen){
  stage.requestFullscreen().catch(()=>{
   $('form-note').textContent='This browser blocked fullscreen. You can continue in the page.';
  });
 }else if(current()?.video?.webkitEnterFullscreen){try{current().video.webkitEnterFullscreen();}catch{$('form-note').textContent='Fullscreen is unavailable.';}}
 else $('form-note').textContent='Fullscreen is unavailable in this browser.';
}
$('source-form').addEventListener('submit',e=>{
 e.preventDefault();
 try{const s=resolveSource($('link').value);confirmPark(s.id===samples.youtube.id?{...s,title:samples.youtube.title}:s);}
 catch(error){$('form-note').textContent=error.message;$('link').focus();}
});
$('paste').addEventListener('click',async()=>{
 try{const t=await navigator.clipboard.readText();$('link').value=t.trim();$('form-note').textContent='';}
 catch{$('form-note').textContent='Clipboard access is unavailable. Paste into the link field manually.';}
 $('link').focus();
});
$('poster-play').addEventListener('click',()=>confirmPark(selected));
for(const b of document.querySelectorAll('[data-sample]'))b.addEventListener('click',()=>{confirmPark(samples[b.dataset.sample]);stage.scrollIntoView({block:'nearest'});});
for(const id of ['favorite','source-favorite'])$(id).addEventListener('click',()=>{
 const f=markFavorite(selected);favoriteUI();
 $('form-note').textContent=f?(selected.persist?'Added to favorites.':'Added for this tab only. External media links are not stored on this device.'):'Removed from favorites.';
});
for(const id of ['fullscreen','native-fullscreen'])$(id).addEventListener('click',fullscreen);
$('retry').addEventListener('click',()=>confirmPark(selected));
$('test-switch').addEventListener('click',()=>{$('clips').scrollIntoView({block:'start'});document.querySelector('[data-sample]').focus({preventScroll:true});});
$('toggle').addEventListener('click',toggleNative);
$('rewind').addEventListener('click',()=>seekBy(-10));
$('forward').addEventListener('click',()=>seekBy(10));
$('live').addEventListener('click',()=>current()?.goLive());
$('mute').addEventListener('click',()=>{if(current()?.video)current().setMuted(!current().video.muted);});
$('volume').addEventListener('input',e=>current()?.setVolume(Number(e.target.value)/100));
$('seek').addEventListener('input',()=>{seeking=true;});
$('seek').addEventListener('change',e=>{current()?.seek(Number(e.target.value));seeking=false;});
$('speed').addEventListener('click',()=>openPanel('speed'));
$('quality').addEventListener('click',()=>openPanel('quality'));
for(const b of document.querySelectorAll('[data-panel]'))b.addEventListener('click',()=>openPanel(b.dataset.panel));
$('close-panel').addEventListener('click',closePanel);
dialog.addEventListener('close',()=>{if(!dialog.open){mode=undefined;confirmation=undefined;}});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){savePosition();manager.pause();clearNotice();}
 // No automatic resume on visibility changes, wake, or connection recovery.
});
window.addEventListener('pagehide',()=>{savePosition();manager.pause();});
window.addEventListener('offline',()=>{
 if(current()&&(!started||current().getState()!=='paused'))event('error','You’re offline. Reconnect and tap Retry.');
 if(mode==='diagnostics')openPanel(mode);
});
window.addEventListener('online',()=>{if(mode==='diagnostics')openPanel(mode);});
window.addEventListener('resize',()=>{if(mode==='diagnostics')openPanel(mode);});
function closePanel(){if(dialog.open)dialog.close();mode=undefined;confirmation=undefined;}
function openPanel(which){
 mode=which;
 const titles={recents:'Recent videos',favorites:'Favorites',settings:'Settings',diagnostics:'Playback diagnostics',playlist:'My playlist',quality:'Stream quality',speed:'Playback speed',park:'Confirm parked use'};
 $('panel-title').textContent=titles[which];body.replaceChildren();
 if(!dialog.open){
  if(typeof dialog.showModal==='function')dialog.showModal();
  else dialog.setAttribute('open','');
 }
 if(which==='recents'||which==='favorites')renderSaved(which);
 else if(which==='settings')renderSettings();
 else if(which==='diagnostics')renderDiagnostics();
 else if(which==='playlist')renderPlaylist();
 else if(which==='park'){
  body.append(p('Put the vehicle in Park before watching on this screen. Vista cannot detect gear position and does not override vehicle restrictions.'),button('I’m parked',()=>{const source=confirmation;if(source)open(source);},'primary'),button('Cancel',closePanel));
 }else{
  const wrap=document.createElement('div');wrap.className='choices';
  const v=current()?.video;
  if(which==='speed'&&v)for(const speed of [0.5,0.75,1,1.25,1.5,2]){
   const b=button(speed+'×',()=>{v.playbackRate=speed;closePanel();refreshControls();});
   b.setAttribute('aria-pressed',String(v.playbackRate===speed));wrap.append(b);
  }
  if(which==='quality')for(const q of [{i:-1,name:'Auto'},...(current()?.qualities||[])]){
   const b=button(q.name,()=>{pendingQuality=q.i;current()?.setQuality(q.i);closePanel();refreshControls();});
   b.setAttribute('aria-pressed',String(pendingQuality===q.i));wrap.append(b);
  }
  body.append(wrap);
 }
}
function renderSaved(which){
 const search=input('search','Search saved videos');search.placeholder='Search saved videos';
 const wrap=document.createElement('div');wrap.className='library';
 const render=()=>{
  wrap.replaceChildren();const term=search.value.trim().toLowerCase();
  const filtered=listSaved(which).filter(x=>x.title.toLowerCase().includes(term));
  for(const saved of filtered){
   // Persist only canonical YouTube IDs and the locally bundled sample IDs. Re-resolve before navigating.
   let s=saved;
   if(saved.persist){
    if(saved.sample)s=samples[saved.sample];
    else try{s={...resolveSource(saved.url),title:saved.title};}catch{continue;}
    if(!s)continue;
   }
   const row=document.createElement('div');row.className='saved-row';
   const start=prefs.remember&&saved.lastPosition>0?' · Resume '+time(saved.lastPosition):'';
   row.append(button(s.title+start,()=>confirmPark(s)),button(saved.favorite?'Remove ★':'Save ☆',()=>{markFavorite(s);favoriteUI();render();}));
   wrap.append(row);
  }
  if(!wrap.children.length)wrap.append(p(term?'No saved videos match.':which==='recents'?'Videos appear here after playback starts.':'Save a video with the star button.'));
 };
 search.addEventListener('input',render);
 body.append(search,wrap,p('YouTube and built-in clips may be saved on this device. Direct external links and imported channels stay in this tab.'));render();
}
function confirmLocal(label,fn){
 body.replaceChildren(p(label),button('Confirm',()=>{fn();openPanel('settings');},'danger'),button('Cancel',()=>openPanel('settings')));
}
function renderSettings(){
 body.append(
 labelRow('Performance profile',select('Performance profile',Object.entries(profiles).map(([k,v])=>[k,v.label]),prefs.profile,v=>{prefs.profile=v;flush();applyProfile();})),
 labelRow('Preferred stream quality',select('Preferred stream quality',[['auto','Profile default'],['480','480p'],['720','720p'],['1080','1080p']],prefs.quality,v=>{prefs.quality=v;flush();})),
 p('Profile and quality apply to supported HLS streams when a clip is next opened. YouTube manages its own quality.'),
 );
 const volume=input('range','Default volume',prefs.volume);volume.min='0';volume.max='100';
 volume.addEventListener('input',()=>{prefs.volume=Number(volume.value);flush();});
 const remember=input('checkbox','Remember playback position');remember.checked=prefs.remember;
 remember.addEventListener('change',()=>{prefs.remember=remember.checked;if(!remember.checked)forgetPositions();else flush();});
 body.append(labelRow('Default volume',volume),labelRow('Remember playback position',remember),
 button('Playback diagnostics',()=>openPanel('diagnostics')),
 button('Clear history',()=>confirmLocal('Clear recent videos and resume positions on this device?',()=>clearSaved('recents'))),
 button('Clear favorites',()=>confirmLocal('Remove all favorites on this device?',()=>{clearSaved('favorites');favoriteUI();})),
 button('Reset application',()=>confirmLocal('Clear all Vista settings, favorites, history and imported channels?',()=>{
  resetData();manager.close();clearInterval(poll);clearNotice();selected=samples.youtube;started=false;list=[];playlistSeq++;
  $('poster').hidden=false;$('player-tools').hidden=false;$('source-line').hidden=true;$('native-controls').hidden=true;
  $('link').value='';$('form-note').textContent='';lastError='';favoriteUI();applyProfile();
 }), 'danger'));
}
function diagnosticData(){
 const video=document.createElement('video');const p=current();
 return [
 ['Browser',navigator.userAgent],['Tesla browser',isTesla?'Detected · gear state unknown':'Not detected'],
 ['Screen',screen.width+' × '+screen.height],['Viewport',innerWidth+' × '+innerHeight],['Device pixel ratio',String(devicePixelRatio)],
 ['Online',navigator.onLine?'Yes':'No'],['Media Source Extensions',('MediaSource' in window||'ManagedMediaSource' in window)?'Available':'No'],
 ['Native HLS',video.canPlayType('application/vnd.apple.mpegurl')||'No'],
 ['H.264',video.canPlayType('video/mp4; codecs="avc1.42E01E"')||'No'],['AAC',video.canPlayType('audio/mp4; codecs="mp4a.40.2"')||'No'],
 ['Fullscreen',document.fullscreenEnabled||video.webkitEnterFullscreen?'Available':'No'],
 ['Active player',p?selected.type.toUpperCase():'None'],['Resolution',p?.resolution||'Not reported'],
 ['Ahead buffered',p?Math.round(p.buffer*10)/10+' s':'Not reported'],['Dropped frames',String(p?.drops??'Not reported')],
 ['Last playback error',lastError||'None'],
 ];
}
function renderDiagnostics(){
 const dl=document.createElement('dl');dl.className='diag';const rows=diagnosticData();
 for(const [k,v] of rows){const term=document.createElement('dt');term.textContent=k;const value=document.createElement('dd');value.textContent=v;dl.append(term,value);}
 body.append(p('Diagnostics stay on this device unless you choose to share them.'),dl,button('Copy Diagnostics',async()=>{
  const text=diagnosticData().map(x=>x.join(': ')).join('\n');
  try{await navigator.clipboard.writeText(text);body.append(p('Copied.'));}
  catch{const ta=document.createElement('textarea');ta.value=text;ta.readOnly=true;body.append(ta);ta.select();}
 }));
}
function renderPlaylist(){
 const search=input('search','Search channels');search.placeholder='Search names or groups';
 const status=p('Import a playlist you are authorized to use. Channels are kept only in this tab.');
 const text=document.createElement('textarea');text.setAttribute('aria-label','M3U playlist text');text.placeholder='Paste M3U content';
 const url=input('url','HTTPS playlist URL');url.placeholder='https://…/playlist.m3u';
 const file=input('file','Upload M3U playlist');file.accept='.m3u,.txt,.m3u8';
 const wrap=document.createElement('div');wrap.className='library';
 const render=()=>{
  wrap.replaceChildren();
  const term=search.value.trim().toLowerCase();
  const filtered=list.filter(s=>(s.title+' '+s.group).toLowerCase().includes(term));
  for(const s of filtered){
   const row=document.createElement('div');row.className='saved-row';
   const start=button(s.title+' · '+s.group,()=>confirmPark(s));
   if(s.logo){
    const img=document.createElement('img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=s.logo;
    img.addEventListener('error',()=>img.remove(),{once:true});start.prepend(img);
   }
   const heart=button(getSaved(s.id)?.favorite?'★':'☆',()=>{markFavorite(s);favoriteUI();render();});
   heart.setAttribute('aria-label',getSaved(s.id)?.favorite?'Remove favorite':'Favorite channel');
   row.append(start,heart);wrap.append(row);
  }
  if(list.length&&!filtered.length)wrap.append(p('No channels match.'));
 };
 const load=async get=>{
  const n=++playlistSeq;status.textContent='Reading playlist…';
  try{const next=await get();if(n!==playlistSeq)return;list=next;status.textContent=list.length+' channels ready in this tab.';render();}
  catch(e){if(n===playlistSeq)status.textContent=e.message;}
 };
 search.addEventListener('input',render);
 file.addEventListener('change',async()=>{
  const f=file.files?.[0];if(!f)return;
  await load(async()=>{if(f.size>500000)throw new Error('Playlist must be 500 KB or smaller.');return parseM3U(await f.text());});
 });
 body.append(status,text,button('Import pasted playlist',()=>load(()=>parseM3U(text.value))),
  url,button('Load HTTPS playlist',()=>load(()=>fetchM3U(url.value))),
  labelRow('Upload M3U file',file),search,wrap);
 render();
}
