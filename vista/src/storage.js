const KEY='vista.v1';
export const defaults={profile:'balanced',quality:'auto',volume:80,remember:true};
function restore(){
 try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');return v&&typeof v==='object'?v:{};}catch{return {};}
}
const saved=restore();
export const prefs={...defaults,...saved.prefs};
if(!['low','balanced','high'].includes(prefs.profile))prefs.profile='balanced';
if(!['auto','480','720','1080'].includes(prefs.quality))prefs.quality='auto';
prefs.volume=Math.max(0,Math.min(100,Number(prefs.volume)||0));
prefs.remember=prefs.remember!==false;
let library=new Map((Array.isArray(saved.library)?saved.library:[]).filter(x=>x&&x.persist&&typeof x.id==='string').map(x=>[x.id,x]));
export function flush(){
 try{localStorage.setItem(KEY,JSON.stringify({prefs,library:[...library.values()].filter(x=>x.persist)}));}catch{}
}
export function getSaved(id){return library.get(id);}
export function markFavorite(source){
 const prev=library.get(source.id);
 const next={...prev,...source,favorite:!prev?.favorite};
 library.set(source.id,next);prune();flush();return next.favorite;
}
export function touchHistory(source){
 library.set(source.id,{...library.get(source.id),...source,lastPlayed:Date.now()});prune();flush();
}
export function setPosition(id,time,duration){
 if(!prefs.remember||!library.has(id)||!Number.isFinite(duration)||!Number.isFinite(time))return;
 const row=library.get(id);
 row.lastPosition=time<1||duration-time<2?0:time;
 row.duration=duration;flush();
}
export function listSaved(mode){
 return [...library.values()].filter(x=>mode==='favorites'?x.favorite:!!x.lastPlayed)
  .sort((a,b)=>(b.lastPlayed||0)-(a.lastPlayed||0));
}
function prune(){
 for(const row of listSaved('recents').slice(50)){
  if(row.favorite){delete row.lastPlayed;delete row.lastPosition;delete row.duration;}else library.delete(row.id);
 }
 for(const row of listSaved('favorites').slice(200)){if(row.lastPlayed)row.favorite=false;else library.delete(row.id);}
 for(const row of library.values()){if(!row.favorite&&!row.lastPlayed)library.delete(row.id);}
}
export function clearSaved(mode){
 for(const [key,row] of library){
  if(mode==='favorites')row.favorite=false;
  else {delete row.lastPlayed;delete row.lastPosition;delete row.duration;}
  if(!row.favorite&&!row.lastPlayed)library.delete(key);
 }
 flush();
}
export function forgetPositions(){for(const row of library.values()){delete row.lastPosition;delete row.duration;}flush();}
export function resetData(){Object.assign(prefs,defaults);library.clear();try{localStorage.removeItem(KEY);}catch{}}
