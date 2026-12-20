const nativeErrors={1:'Playback was stopped. Tap Retry to load again.',2:'This video could not be downloaded. The connection may be down or the link may have expired.',3:'The browser could not decode this video. Try H.264 video and AAC audio.',4:'This source or codec is not playable here. Check that the link opens, then try the local test clips.'};
export class NativeVideoPlayer{
 constructor(mount,notify){
  this.notify=notify;this.video=document.createElement('video');
  this.video.playsInline=true;this.video.preload='metadata';this.video.controls=false;this.video.tabIndex=0;
  this.video.setAttribute('aria-label','Video');
  mount.replaceChildren(this.video);
  this.controller=new AbortController();
  const add=(name,fn)=>this.video.addEventListener(name,fn,{signal:this.controller.signal});
  for(const event of ['loadedmetadata','canplay','playing','pause','ended','progress','timeupdate','durationchange','waiting','volumechange','ratechange','seeking']){
   add(event,()=>notify(event));
  }
  add('error',()=>{if(!this.managesHls)notify('error',nativeErrors[this.video.error?.code]||'This browser could not play the video.');});
 }
 load(source){this.video.src=source.url;}
 play(){return this.video.play();}
 pause(){this.video.pause();}
 seek(t){
  if(!Number.isFinite(t))return;
  try{this.video.currentTime=Math.max(0,t);}catch{}
 }
 goLive(){
  const ranges=this.video.seekable;
  if(ranges.length)this.seek(ranges.end(ranges.length-1)-0.1);
 }
 get live(){return this.video.duration===Infinity;}
 setVolume(n){this.video.volume=Math.max(0,Math.min(1,n));}
 setMuted(m){this.video.muted=!!m;}
 getCurrentTime(){return this.video.currentTime||0;}
 getDuration(){return this.video.duration;}
 getState(){return this.video.ended?'ended':this.video.paused?'paused':'playing';}
 get buffer(){
  const {currentTime,buffered}=this.video;
  for(let i=0;i<buffered.length;i++)if(buffered.start(i)<=currentTime+0.06&&buffered.end(i)>=currentTime)return buffered.end(i)-currentTime;
  return 0;
 }
 get resolution(){return this.video.videoWidth?this.video.videoWidth+' × '+this.video.videoHeight:null;}
 get drops(){return this.video.getVideoPlaybackQuality?.()?.droppedVideoFrames??null;}
 destroy(){this.controller.abort();this.pause();this.video.removeAttribute('src');this.video.load();this.video.remove();}
}
