import {YouTubePlayer} from './youtube.js';
import {NativeVideoPlayer} from './native.js';
import {HlsPlayer} from './hls.js';
const classes={youtube:YouTubePlayer,mp4:NativeVideoPlayer,hls:HlsPlayer};
export class PlayerManager{
 constructor(mount,status){this.mount=mount;this.status=status;this.token=0;}
 open(source,options){
  this.close();const token=this.token;
  const player=this.current=new classes[source.type](this.mount,(...args)=>{if(token===this.token)this.status(...args);});
  this.mount.hidden=false;
  const load=player.load(source,options);
  // Keep native MP4 play() in the actual click handler; do not replay after a failed click.
  if(source.type==='mp4')this.playExact(player,token);
  else if(source.type==='hls')Promise.resolve(load).then(()=>{
   if(this.token!==token||document.hidden||player.hls||this.held)return;
   return this.playExact(player,token);
  }).catch(()=>{});
  Promise.resolve(load).catch(e=>{if(this.token===token)this.status('error',e.message);});
  return player;
 }
 playExact(player=this.current,token=this.token){
  if(!player||document.hidden)return;
  return Promise.resolve(player.play()).catch(e=>{
   if(token!==this.token||e.name==='AbortError')return;
   this.status(e.name==='NotAllowedError'?'native-blocked':'error',
     e.name==='NotAllowedError'?'Playback was blocked. Tap Play in the player when parked.':
     'The browser could not start this video. Check the link or try a test clip.');
  });
 }
 pause(){this.held=true;this.current?.pause();}
 close(){this.token++;this.held=false;this.current?.destroy();this.current=null;this.mount.replaceChildren();this.mount.hidden=true;}
}
