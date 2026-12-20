const messages={
 2:'This is not a valid YouTube video ID.',
 5:'YouTube could not play the video in this browser. Try opening it on YouTube.',
 100:'This YouTube video is private, was removed, or is unavailable.',
 101:'The video owner does not allow playback on other sites. Open it on YouTube.',
 150:'The video owner does not allow playback on other sites. Open it on YouTube.',
 153:'YouTube could not verify the embedding page. Open the HTTPS Vista site directly or open the video on YouTube.',
};
let api;
function loadAPI(){
 if(window.YT?.Player)return Promise.resolve(window.YT);
 if(api)return api;
 api=new Promise((resolve,reject)=>{
  const s=document.createElement('script');
  const timer=setTimeout(()=>{s.remove();reject(new Error('YouTube did not respond. Check the connection or try another clip.'));},12000);
  window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(window.YT);};
  s.onerror=()=>{clearTimeout(timer);s.remove();reject(new Error('YouTube is unavailable on this network. Try the local media tests.'));};
  s.src='https://www.youtube.com/iframe_api';document.head.append(s);
 }).catch(e=>{api=null;throw e;});
 return api;
}
export class YouTubePlayer{
 constructor(mount,notify){this.mount=mount;this.notify=notify;}
 async load(source,{volume,start,requiresProviderPlay}){
  const iframe=this.iframe=document.createElement('iframe');
  const url=new URL('https://www.youtube.com/embed/'+source.videoId);
  // Creating this iframe follows an explicit Play action, never a page load or browser return.
  const params={enablejsapi:'1',origin:location.origin,playsinline:'1',autoplay:requiresProviderPlay?'0':'1',start:String(Math.floor(start||0))};
  url.search=new URLSearchParams(params).toString();
  iframe.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
  iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.src=url.href;iframe.title=source.title;
  this.mount.replaceChildren(iframe);
  const YT=await loadAPI();
  if(this.destroyed)return;
  this.player=new YT.Player(iframe,{events:{
   onReady:()=>{if(this.destroyed)return;this.setVolume(volume);if(this.hold||document.hidden)this.pause();this.notify('canplay');},
   onStateChange:e=>{if(this.destroyed)return;const s=({[-1]:'waiting',0:'ended',1:'playing',2:'pause',3:'waiting',5:'canplay'})[e.data];if(s)this.notify(s);},
   onError:e=>{if(!this.destroyed)this.notify('error',messages[e.data]||'YouTube reported a playback error. Open the video on YouTube.',e.data);},
   onAutoplayBlocked:()=>{if(!this.destroyed)this.notify('youtube-blocked');}
  }});
 }
 play(){this.hold=false;this.player?.playVideo?.();return Promise.resolve();}
 pause(){this.hold=true;this.player?.pauseVideo?.();}
 seek(t){this.player?.seekTo?.(t,true);}
 setVolume(n){this.player?.setVolume?.(n*100);}
 setMuted(m){if(m)this.player?.mute?.();else this.player?.unMute?.();}
 getCurrentTime(){return this.player?.getCurrentTime?.()||0;}
 getDuration(){return this.player?.getDuration?.()||0;}
 getState(){return this.player?.getPlayerState?.()===1?'playing':'paused';}
 get resolution(){const q=this.player?.getPlaybackQuality?.();return q&&q!=='unknown'?q:null;}
 get buffer(){return Math.max(0,(this.player?.getVideoLoadedFraction?.()||0)*this.getDuration()-this.getCurrentTime());}
 destroy(){this.destroyed=true;try{this.player?.destroy?.();}catch{}this.iframe?.remove();}
}
