import {NativeVideoPlayer} from './native.js';
const vendorURL=new URL('../../vendor/hls.min.js',import.meta.url);
let loading;
function loadLib(){
 if(window.Hls)return Promise.resolve(window.Hls);
 if(loading)return loading;
 loading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const end=(fn,v)=>{clearTimeout(timer);fn(v);};
  const timer=setTimeout(()=>{script.remove();end(reject,new Error('HLS support did not load. Tap Retry to try again.'));},8000);
  script.onload=()=>window.Hls?end(resolve,window.Hls):end(reject,new Error('HLS library is unavailable.'));
  script.onerror=()=>end(reject,new Error('HLS support could not be loaded.'));
  script.src=vendorURL.href;document.head.append(script);
 }).catch(e=>{loading=null;throw e;});
 return loading;
}
export class HlsPlayer extends NativeVideoPlayer{
 async load(source,{profile,quality}){
  if(this.video.canPlayType('application/vnd.apple.mpegurl')){super.load(source);return;}
  this.managesHls=true;
  const Hls=await loadLib();
  if(this.destroyed)return;
  if(!Hls.isSupported())throw new Error('HLS streaming is unavailable in this browser. Try the MP4 test.');
  // HLS retries only fetch data; never issue play() from a network recovery callback.
  const retry={maxNumRetry:2,retryDelayMs:800,maxRetryDelayMs:3200,backoff:'exponential'};
  const policy={default:{maxTimeToFirstByteMs:5500,maxLoadTimeMs:9500,timeoutRetry:retry,errorRetry:retry}};
  const h=this.hls=new Hls({maxBufferLength:profile.forward,maxMaxBufferLength:profile.forward+10,backBufferLength:profile.back,maxBufferSize:20*1000*1000,capLevelToPlayerSize:true,manifestLoadPolicy:policy,playlistLoadPolicy:policy,fragLoadPolicy:policy});
  h.on(Hls.Events.MEDIA_ATTACHED,()=>h.loadSource(source.url));
  h.on(Hls.Events.MANIFEST_PARSED,()=>{
   const limit=quality==='auto'?profile.height:Number(quality);
   const cap=h.levels.reduce((best,x,i)=>x.height<=limit&&(best<0||x.height>=h.levels[best].height)?i:best,-1);
   if(cap>=0)h.autoLevelCapping=cap;
   this.notify('qualities');this.notify('hls-ready');
  });
  h.on(Hls.Events.LEVEL_LOADED,(_e,x)=>{this.hlsLive=x.details.live;this.notify('progress');});
  h.on(Hls.Events.ERROR,(_e,d)=>{
   if(!d.fatal||this.destroyed)return;
   if(d.type===Hls.ErrorTypes.MEDIA_ERROR&&!this.mediaRecovered){this.mediaRecovered=true;h.recoverMediaError();return;}
   h.stopLoad();
   this.notify('error',d.type===Hls.ErrorTypes.NETWORK_ERROR
    ? (navigator.onLine?'HLS could not load its playlist or segments. Check the URL, expiry, and cross-origin access (CORS).':'You’re offline. Reconnect and tap Retry.')
    :'The HLS stream could not be decoded. Try the local MP4 test.');
  });
  h.attachMedia(this.video);
 }
 get live(){return this.hlsLive??super.live;}
 get qualities(){return this.hls?.levels?.map((x,i)=>({i,name:x.height?x.height+'p · '+Math.round(x.bitrate/1000)+' kbps':Math.round(x.bitrate/1000)+' kbps'}))||[];}
 setQuality(i){if(this.hls)this.hls.nextLevel=i;}
 goLive(){const p=this.hls?.liveSyncPosition;if(Number.isFinite(p))this.seek(p);else super.goLive();}
 destroy(){this.destroyed=true;this.hls?.destroy();this.hls=null;super.destroy();}
}
