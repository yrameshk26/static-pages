const ytHosts=new Set(['www.youtube.com','youtube.com','m.youtube.com','youtu.be']);
const ytId=/^[A-Za-z0-9_-]{11}$/;
export function httpsURL(input,base) {
 if(typeof input!=='string'||input.length>4096)throw new Error('Enter a valid HTTPS link.');
 let url;
 try{url=base?new URL(input.trim(),base):new URL(input.trim());}catch{throw new Error('Enter a full HTTPS link.');}
 if(url.protocol!=='https:'||url.username||url.password)throw new Error('Only HTTPS links without embedded credentials are allowed.');
 return url;
}
function timestamp(s) {
 if(!s)return 0;
 if(/^\d+s?$/i.test(s))return Math.min(43200,Number.parseInt(s,10));
 const m=s.match(/^(?:(\d{1,5})h)?(?:(\d{1,5})m)?(?:(\d{1,5})s)?$/i);
 return m?Math.min(43200,3600*(+m[1]||0)+60*(+m[2]||0)+(+m[3]||0)):0;
}
export function resolveSource(input,base) {
 const u=httpsURL(input,base);
 if(ytHosts.has(u.hostname)){
  const parts=u.pathname.split('/').filter(Boolean);
  const id=u.hostname==='youtu.be'&&parts.length===1?parts[0]:
   u.pathname==='/watch'?u.searchParams.get('v'):parts.length===2&&['shorts','live','embed'].includes(parts[0])?parts[1]:null;
  if(!id||!ytId.test(id))throw new Error('This YouTube link does not contain a valid video ID.');
  const start=timestamp(u.searchParams.get('t')||u.searchParams.get('start')||new URLSearchParams(u.hash.slice(1)).get('t'));
  return {type:'youtube',id:'yt:'+id,videoId:id,start,url:'https://www.youtube.com/watch?v='+id+(start?'&t='+start+'s':''),title:'YouTube · '+id,persist:true};
 }
 const ext=u.pathname.toLowerCase();
 const type=ext.endsWith('.mp4')?'mp4':ext.endsWith('.m3u8')?'hls':null;
 if(!type)throw new Error('Link must be YouTube, a direct .mp4 video, or a .m3u8 HLS stream. For M3U channel lists, choose My playlist.');
 let title=u.pathname.split('/').pop();
 try{title=decodeURIComponent(title);}catch{}
 // Do not write any query/fragment URLs to disk. Some providers also sign URLs in a path.
 // As a result, direct external links are session-only by default, unless added by a future opt-in.
 return {type,id:u.href,url:u.href,title:title.slice(0,120),persist:false};
}
export function createSamples(base=new URL('../',import.meta.url)) {
 const nasa=resolveSource('https://www.youtube.com/watch?v=yQNEKTOL_oA');
 return {
  youtube:{...nasa,title:'Earth from Space in 4K – Expedition 65 Edition'},
  mp4:{type:'mp4',id:'sample:mp4',title:'Flower · Local MP4',url:new URL('samples/flower.mp4',base).href,persist:true,sample:'mp4'},
  hls:{type:'hls',id:'sample:hls',title:'Flower · Local HLS',url:new URL('samples/flower.m3u8',base).href,persist:true,sample:'hls'},
 };
}
export const isTesla=/Tesla/i.test(globalThis.navigator?.userAgent||'');
export const profiles={
 low:{label:'Low power',height:480,forward:10,back:5},
 balanced:{label:'Balanced',height:720,forward:20,back:10},
 high:{label:'High quality',height:1080,forward:30,back:20},
};
export function parseM3U(text,base) {
 if(typeof text!=='string'||text.length>500000)throw new Error('Playlist must be 500 KB or smaller.');
 if(!text.trimStart().startsWith('#EXTM3U'))throw new Error('Paste an extended M3U file beginning with #EXTM3U.');
 if(/^#EXT-X-/m.test(text))throw new Error('This is an HLS stream, not a channel list. Paste its .m3u8 link in the main player.');
 const out=[]; let attrs=null;const seen=new Set();
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim();
  if(line.startsWith('#EXTINF:')){
   const divider=line.match(/^#EXTINF:(?:[^",]|"[^"]*")*,/);
   const prefix=divider?.[0]||line;
   const param=(key)=>prefix.match(new RegExp(key+'="([^"]*)"','i'))?.[1]?.slice(0,170);
   attrs={title:(divider?line.slice(prefix.length).trim():param('tvg-name'))?.slice(0,120),group:param('group-title')};
   try{attrs.logo=httpsURL(param('tvg-logo'),base).href;}catch{}
  }else if(line&&!line.startsWith('#')){
   const meta=attrs;attrs=null;
   try{
    const s=resolveSource(line,base);
    if(seen.has(s.id))continue;
    out.push({...s,...(meta?.title?{title:meta.title}:{}),group:meta?.group||'Ungrouped',logo:meta?.logo,persist:false});
    seen.add(s.id);if(out.length===300)break;
   }catch{}
  }
 }
 if(!out.length)throw new Error('No supported HTTPS YouTube, MP4, or HLS channels were found.');
 return out;
}
export async function fetchM3U(input) {
 const url=httpsURL(input);
 const c=new AbortController();const timer=setTimeout(()=>c.abort(),10000);
 try {
  const r=await fetch(url,{credentials:'omit',signal:c.signal,referrerPolicy:'no-referrer'});
  if(!r.ok||!r.body)throw new Error('Network response could not be used.');
  const d=new TextDecoder();let result='';let count=0;
  const reader=r.body.getReader();
  while(true){const {value,done}=await reader.read();if(done)break;count+=value.length;
   if(count>500000){await reader.cancel();throw new Error('Playlist is larger than 500 KB.');}
   result+=d.decode(value,{stream:true});}
  return parseM3U(result+d.decode(),r.url);
 }catch(e){
  if(e instanceof TypeError||e.name==='AbortError')throw new Error('The playlist could not be read. Check the connection or upload the file if the server blocks cross-origin access.');
  throw e;
 }finally{clearTimeout(timer);}
}
