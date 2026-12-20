import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSource,parseM3U,createSamples} from '../src/sources.js';
const id='yQNEKTOL_oA';
test('validates all six documented YouTube link forms',()=>{
 const links=[
 `https://www.youtube.com/watch?v=${id}`,`https://youtu.be/${id}`,
 `https://youtube.com/shorts/${id}`,`https://www.youtube.com/embed/${id}`,
 `https://www.youtube.com/live/${id}`,`https://m.youtube.com/watch?v=${id}`];
 for(const u of links)assert.equal(resolveSource(u).videoId,id);
});
test('preserves timestamps and strips unrelated YouTube parameters',()=>{
 const s=resolveSource(`https://youtu.be/${id}?t=1h2m3s&notstored=true`);
 assert.equal(s.start,3723);assert.equal(s.url,`https://www.youtube.com/watch?v=${id}&t=3723s`);
 assert.equal(resolveSource(`https://youtu.be/${id}#t=2m7s`).start,127);
});
test('rejects malformed, insecure and spoofed links',()=>{
 for(const u of ['','javascript:alert(1)','data:video/mp4;base64,a','https://alice:secret@example.com/a.mp4','http://example.com/a.mp4',`https://youtube.com.evil.test/watch?v=${id}`,'https://example.com/x','https://youtu.be/ABC','https://youtu.be/yQNEKTOL_oA/extra'])assert.throws(()=>resolveSource(u),u);
});
test('external direct media and credentials-bearing signatures are not persisted',()=>{
 for(const url of ['https://example.com/path-signed-token/a.MP4','https://example.com/a.m3u8?sig=secret','https://example.com/a.m3u8#t=30'])assert.equal(resolveSource(url).persist,false);
});
test('test sources are subdirectory safe',()=>{
 const s=createSamples(new URL('https://example.com/path/vista/'));
 assert.equal(s.mp4.url,'https://example.com/path/vista/samples/flower.mp4');
 assert.equal(s.hls.url,'https://example.com/path/vista/samples/flower.m3u8');
});
test('playlist fields, relative routes, safe logos, duplicates and malformed entries',()=>{
 const s=parseM3U('#EXTM3U\r\n#EXTINF:-1 group-title="Nature, now" tvg-logo="https://cdn.example/logo.png",Hello, Earth\r\nclips/test.m3u8\r\n#EXTINF:0 tvg-logo="javascript:alert(1)",Second\r\nhttps://cdn.example/film.mp4\r\nhttps://cdn.example/film.mp4\r\nhttp://cdn.example/no.mp4','https://cdn.example/index.m3u');
 assert.deepEqual(s.map(x=>[x.title,x.group,x.logo,x.persist]),[['Hello, Earth','Nature, now','https://cdn.example/logo.png',false],['Second','Ungrouped',undefined,false]]);
 assert.equal(s[0].url,'https://cdn.example/clips/test.m3u8');
 assert.throws(()=>parseM3U('#EXTM3U\n#EXT-X-TARGETDURATION:2\na.mp4','https://example.com/'));
 assert.throws(()=>parseM3U('x'.repeat(500001)));
});
const backing=new Map();
globalThis.localStorage={getItem:k=>backing.get(k),setItem:(k,v)=>backing.set(k,v),removeItem:k=>backing.delete(k)};
const store=await import('../src/storage.js');
test('local history is bounded, shares no external media links, and can be cleared',()=>{
 const local=createSamples().youtube;
 store.markFavorite(local);store.touchHistory(local);store.setPosition(local.id,12,60);
 assert.equal(store.getSaved(local.id).lastPosition,12);
 for(let i=0;i<55;i++)store.touchHistory(resolveSource(`https://example.com/hidden-${i}.mp4?token=secret`));
 assert.equal(store.listSaved('recents').length,50);
 assert.equal(store.listSaved('favorites').length,1);
 assert.doesNotMatch([...backing.values()].join(''),/hidden-|token=/);
 store.clearSaved('recents');assert.equal(store.listSaved('recents').length,0);assert.equal(store.listSaved('favorites').length,1);
 store.resetData();assert.equal(backing.size,0);
});
