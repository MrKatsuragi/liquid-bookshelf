import {readFile,writeFile} from 'node:fs/promises';
process.env.LIQUID_BOOKSHELF_HARNESS = '1'; // the shell layout steps aside for fixture pages
import {spawn} from 'node:child_process';
import {cacheBrowserDriver} from './cache-browser-driver.mjs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),page=new URL('app/(shell)/page.js',root),original=await readFile(page);
const browser=await cacheBrowserDriver('private-cache',process.env.WEBKIT_MODULE?fileURLToPath(new URL('.git/webkit-cache-browser',root)):null);
const evaluate=async code=>JSON.parse((await browser('eval',code)).trim());
let server,checks=0;const slices=[];
try{
await writeFile(page,`'use client';
import {useEffect,useState} from 'react';
import {createPrivateLibraryCache,changedBookIds,mergeLibraryManifest} from '@/lib/cache/private-library';
import {lockDailyBook} from '@/lib/daily-book';
import {Cover,PrivateCoverCacheContext} from '@/components/bookshelf-app';
import LibraryHighlights from '@/components/library-highlights';
import BookCommunity from '@/components/book-community';
import {createTranslator} from '@/lib/i18n';
const seed=[{id:'a',user_id:'owner-a',title:'Alpha',author:'Ada',updated_at:'v1',cover_path:'owner-a/a.png',is_read:false},{id:'b',user_id:'owner-a',title:'Beta',author:'Ada',updated_at:'v1',cover_path:'owner-a/b.png',is_read:false},{id:'c',user_id:'owner-a',title:'Gamma',author:'Ada',updated_at:'v1',cover_path:'owner-a/c.png',is_read:true}];
export default function Harness(){const [scope,setScope]=useState(null),[books,setBooks]=useState([]),[daily,setDaily]=useState(null),[ready,setReady]=useState(false);useEffect(()=>{window.__server=seed;window.__auth=null;window.__checks={signs:0,downloads:0,fullRows:0,manifests:0};const nativeFetch=window.__nativeCacheFetch||(window.__nativeCacheFetch=window.fetch.bind(window));window.fetch=async(url,opts)=>{if(String(url).includes('cache-image'))window.__checks.downloads++;return nativeFetch(url,opts)};window.__login=async(id)=>{scope?.dispose();window.__auth=id;const cache=createPrivateLibraryCache(id,()=>window.__auth===id);window.__cache=cache;setScope(cache);const cached=await cache.readLibrary();window.__cachedBeforeSync=cached;setBooks(cached?.books||[]);window.__sync=async()=>{const manifest=window.__server.filter(b=>b.user_id===id).map(b=>({id:b.id,updated_at:b.updated_at,cover_path:b.cover_path,cover_url:b.cover_url,book_tags:[],book_categories:[]}));window.__checks.manifests++;const local=await cache.readLibrary();const ids=changedBookIds(local?.books||[],manifest);window.__checks.fullRows+=ids.length;const rows=window.__server.filter(b=>ids.includes(b.id));const merged=mergeLibraryManifest(local?.books||[],rows,manifest,[],[]);setBooks(merged);await cache.saveLibrary(merged,[],[]);await cache.pruneImages(merged,undefined);const today=await cache.getDaily('2026-09-18'),previous=await cache.getDaily('2026-09-17');const lock=lockDailyBook(merged,id,'2026-09-18',today,previous);setDaily(lock);if(lock)await cache.saveDaily(lock);return {ids,books:merged,lock};};return cached;};window.__logout=()=>{window.__auth=null;window.__cache?.dispose();window.__cache=null;setScope(null);setBooks([]);setDaily(null)};window.__resetCounts=()=>{window.__checks={signs:0,downloads:0,fullRows:0,manifests:0}};setReady(true);return()=>window.__cache?.dispose();},[]);const selected=books.find(b=>b.id===daily?.selected_book_id);const resolve=async path=>{window.__checks.signs++;return '/liquid-bookshelf-icon.png?cache-image='+encodeURIComponent(path)};return <main className="app-shell"><output id="ready">{String(ready)}</output><PrivateCoverCacheContext.Provider value={scope?{cache:scope,resolveCover:resolve}:null}><LibraryHighlights dailyBook={selected} books={books} renderCover={book=><Cover book={book} large priority />} discoveryDemo cover={selected?<Cover book={selected} large priority="eager"/>:null} badges={<span>Unread</span>} onOpen={()=>{}} t={createTranslator('en')}/><section id="library" className="book-grid">{books.map(book=><article className="book-card" key={book.id}><Cover book={book} priority="eager"/><h2>{book.title}</h2></article>)}</section></PrivateCoverCacheContext.Provider><BookCommunity entity={null} userId={scope?.userId}/></main>}`);
server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','localhost','--port','3014'],{cwd:root,stdio:['ignore','pipe','pipe']});server.stdout.on('data',c=>process.stdout.write(c));server.stderr.on('data',c=>process.stderr.write(c));
let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch('http://localhost:3014')).ok}catch{}if(ready)break;await new Promise(r=>setTimeout(r,500))}assert.ok(ready);
await browser('open','http://localhost:3014');await browser('wait','--load','networkidle');
await evaluate(`new Promise((resolve,reject)=>{const request=indexedDB.deleteDatabase('liquid-bookshelf-cache');request.onsuccess=()=>resolve(true);request.onerror=reject})`);
assert.equal(await evaluate(`document.querySelectorAll('#library .book-card').length`),0);checks++;
await evaluate(`window.__login('owner-a').then(()=>window.__sync())`);await browser('wait','1000');
const first=await evaluate('window.__checks');assert.deepEqual(first,{signs:3,downloads:3,fullRows:3,manifests:1});checks+=4;
const originalPick=await evaluate(`window.__cache.getDaily('2026-09-18')`);assert.ok(originalPick.selected_book_id);checks++;
await browser('click','.discovery-card-next .discovery-card-hit');await browser('wait','400');assert.deepEqual(await evaluate(`window.__cache.getDaily('2026-09-18')`),originalPick);assert.equal(await evaluate(`window.__checks.signs`),3);checks+=2;

assert.equal(await evaluate(`new Set([...document.querySelectorAll('.discovery-stage img')].map(i=>i.src)).size`),3);checks++;
await evaluate(`window.__cache.resolveImage('avatars','owner-a/avatar.png','path-v1',async()=>{window.__checks.signs++;return '/liquid-bookshelf-icon.png?cache-image=avatar'})`);await browser('wait','200');
await evaluate(`window.__logout();window.__resetCounts();true`);assert.equal(await evaluate(`document.querySelectorAll('#library .book-card').length`),0);checks++;
const cached=await evaluate(`window.__login('owner-a')`);assert.equal(cached.books.length,3);checks++;
await browser('wait','200');assert.equal(await evaluate(`document.querySelectorAll('#library .book-card').length`),3);checks++;
await evaluate(`window.__sync()`);await evaluate(`window.__cache.resolveImage('avatars','owner-a/avatar.png','path-v1',async()=>{window.__checks.signs++;return '/liquid-bookshelf-icon.png?cache-image=avatar'})`);await browser('wait','600');
const second=await evaluate('window.__checks');assert.deepEqual(second,{signs:0,downloads:0,fullRows:0,manifests:1});checks+=4;
assert.deepEqual(await evaluate(`window.__cache.getDaily('2026-09-18')`),originalPick);checks++;
// Page reload starts signed out; persisted library is inaccessible until matching auth is verified.
await browser('reload');await browser('wait','--load','networkidle');assert.equal(await evaluate(`document.querySelectorAll('#library .book-card').length`),0);checks++;
assert.equal((await evaluate(`window.__login('owner-a')`)).books.length,3);await evaluate(`window.__sync()`);await browser('wait','500');assert.deepEqual(await evaluate('window.__checks'),{signs:0,downloads:0,fullRows:0,manifests:1});checks+=5;
// Other user's cache and IDs cannot leak into another namespace.
await evaluate(`window.__logout();true`);assert.equal(await evaluate(`window.__login('owner-b')`),null);checks++;
await evaluate(`window.__server.push({id:'z',user_id:'owner-b',title:'Private B',author:'B',updated_at:'b1',cover_path:'owner-b/z.png'});window.__sync()`);await browser('wait','400');assert.deepEqual(await evaluate(`[...document.querySelectorAll('#library h2')].map(e=>e.textContent)`),['Private B']);checks++;
await evaluate(`window.__logout();window.__login('owner-a').then(()=>window.__sync())`);await browser('wait','400');assert.equal(await evaluate(`document.querySelector('#library').textContent.includes('Private B')`),false);checks++;
// One changed row, no unchanged cover download/sign; lock remains fixed.
await evaluate(`window.__resetCounts();window.__server[0]={...window.__server[0],title:'Alpha edited',updated_at:'v2'};window.__sync()`);await browser('wait','300');assert.deepEqual(await evaluate('window.__checks'),{signs:0,downloads:0,fullRows:1,manifests:1});checks+=4;
assert.deepEqual(await evaluate(`window.__cache.getDaily('2026-09-18')`),originalPick);checks++;
await evaluate(`window.__resetCounts();window.__server.push({id:'new',user_id:'owner-a',title:'New unread',author:'Ada',updated_at:'v1',is_read:false});window.__sync()`);assert.equal(await evaluate('window.__checks.fullRows'),1);assert.deepEqual(await evaluate(`window.__cache.getDaily('2026-09-18')`),originalPick);checks+=2;
await evaluate(`window.__resetCounts();window.__server[1]={...window.__server[1],cover_path:'owner-a/new-cover.png',updated_at:'v2'};window.__sync()`);await browser('wait','500');assert.deepEqual(await evaluate('window.__checks'),{signs:1,downloads:1,fullRows:1,manifests:1});checks+=4;
// Actual selected deletion permits exactly one replacement.
await evaluate(`window.__server=window.__server.filter(b=>b.id!==${JSON.stringify(originalPick.selected_book_id)});window.__resetCounts();window.__sync()`);const replacement=await evaluate(`window.__cache.getDaily('2026-09-18')`);assert.notEqual(replacement.selected_book_id,originalPick.selected_book_id);assert.equal(await evaluate('window.__checks.fullRows'),0);checks+=2;
await evaluate(`window.__sync()`);assert.deepEqual(await evaluate(`window.__cache.getDaily('2026-09-18')`),replacement);checks++;
// Current-user clear does not touch other user's stored cache or server data. Daily pick remains locked.
const serverBefore=await evaluate(`JSON.stringify(window.__server)`);await evaluate(`window.__cache.clearLibrary()`);assert.equal(await evaluate(`window.__cache.readLibrary()`),null);assert.deepEqual(await evaluate(`window.__cache.getDaily('2026-09-18')`),replacement);assert.equal(await evaluate(`JSON.stringify(window.__server)`),serverBefore);checks+=3;
await evaluate(`window.__logout();window.__login('owner-b')`);assert.equal(await evaluate(`window.__cachedBeforeSync.books[0].title`),'Private B');checks++;
await evaluate(`window.__logout();window.__resetCounts();window.__login('owner-a').then(()=>window.__sync())`);await browser('wait','400');assert.equal(await evaluate('window.__checks.fullRows'),3);checks++;
// Both themes, iPhone/iPad/desktop widths. Stage spans available shell content, one centered focused face.
for(const [width,height] of [[390,844],[430,932],[700,900],[768,1024],[820,1180],[1180,820],[1440,900]]){
 await browser('set','viewport',String(width),String(height));await browser('wait','650');
 for(const theme of ['light','dark']){
 const shape=await evaluate(`(()=>{document.documentElement.dataset.resolvedTheme='${theme}';const stage=document.querySelector('.discovery-stage'),active=document.querySelector('.discovery-card-center'),left=document.querySelector('.discovery-card-previous'),right=document.querySelector('.discovery-card-next');const s=stage.getBoundingClientRect(),a=active.getBoundingClientRect();return{stage:s.width,active:a.width,center:Math.abs((a.left+a.right)/2-(s.left+s.right)/2),overflow:document.documentElement.scrollWidth>innerWidth,left:getComputedStyle(left).transform,right:getComputedStyle(right).transform,bg:getComputedStyle(active).backgroundColor,slice:(Math.min(left.getBoundingClientRect().right,a.left)-Math.max(s.left,left.getBoundingClientRect().left))/left.getBoundingClientRect().width*100,below:document.querySelector('#library').getBoundingClientRect().top>=s.bottom}})()`);
 assert.ok(shape.stage>shape.active&&shape.center<2&&!shape.overflow&&shape.below);assert.ok(shape.left.includes('matrix(')&&shape.right.includes('matrix('));assert.ok(shape.bg!=='rgba(0, 0, 0, 0)');assert.ok(shape.slice>=10&&shape.slice<=50,JSON.stringify(shape));slices.push({width,theme,visiblePercent:Math.round(shape.slice*10)/10});checks+=4;
 }
}
const empty=await evaluate(`(()=>{const e=document.querySelector('.community-unmatched');return {text:e.textContent,height:e.getBoundingClientRect().height,size:parseFloat(getComputedStyle(e.querySelector('h3')).fontSize)}})()`);assert.ok(empty.text.includes('Community ratings aren’t available')&&empty.text.includes('Add an ISBN or edition metadata in Edit Book')&&empty.height>=240&&empty.size>=20);checks++;
// Compatible legacy public covers persist too, without requesting a signed URL.
await evaluate(`window.__server.push({id:'public',user_id:'owner-a',title:'Legacy public',author:'Ada',updated_at:'v1',cover_url:'/liquid-bookshelf-icon.png?cache-image=public'});window.__resetCounts();window.__sync()`);await browser('wait','400');assert.deepEqual(await evaluate('window.__checks'),{signs:0,downloads:1,fullRows:1,manifests:1});checks+=4;
await evaluate(`window.__logout();window.__resetCounts();window.__login('owner-a').then(()=>window.__sync())`);await browser('wait','400');assert.deepEqual(await evaluate('window.__checks'),{signs:0,downloads:0,fullRows:0,manifests:1});checks+=4;
// Corrupt metadata falls back to the authoritative sync rather than reaching the UI.
await evaluate(`new Promise((resolve,reject)=>{const r=indexedDB.open('liquid-bookshelf-cache',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('books','readwrite');tx.objectStore('books').put({key:['owner-a','new'],userId:'owner-a',value:{id:'new',title:null,author:'Ada'}});tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=reject}})`);assert.equal(await evaluate(`window.__cache.readLibrary()`),null);checks++;
// Denied/unavailable IndexedDB retains the normal signed-image URL fallback.
assert.deepEqual(await evaluate(`(async()=>{const descriptor=Object.getOwnPropertyDescriptor(window,'indexedDB');Object.defineProperty(window,'indexedDB',{value:undefined,configurable:true});const cache=window.__cache;const library=await cache.readLibrary();const image=await cache.resolveImage('book-covers','owner-a/uncached.png','v1',async()=>'/liquid-bookshelf-icon.png?fallback');if(descriptor)Object.defineProperty(window,'indexedDB',descriptor);else delete window.indexedDB;return {library,image}})()`),{library:null,image:'/liquid-bookshelf-icon.png?fallback'});checks+=2;
// Long-session image writes enforce the object-count bound even without another library sync.
await evaluate(`new Promise((resolve,reject)=>{const r=indexedDB.open('liquid-bookshelf-cache',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('images','readwrite'),store=tx.objectStore('images');for(let i=0;i<501;i++)store.put({key:JSON.stringify(['owner-a','book-covers','owner-a/pressure-'+i,'v1']),userId:'owner-a',bucket:'book-covers',path:'owner-a/pressure-'+i,version:'v1',blob:new Blob(['x'],{type:'image/png'}),size:1,touched:1});tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=reject}})`);
await evaluate(`window.__cache.resolveImage('book-covers','owner-a/bounded.png','v1',async()=>'/liquid-bookshelf-icon.png?cache-image=bounded')`);
assert.equal(await evaluate(`new Promise(resolve=>{const r=indexedDB.open('liquid-bookshelf-cache',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('images');tx.objectStore('images').index('user').count('owner-a').onsuccess=e=>{resolve(e.target.result);db.close()}}})`),500);checks++;
// Runtime auth loss blocks a late image resolution; no cross-account signed URL or blob returns.
assert.equal(await evaluate(`(async()=>{const cache=window.__cache;window.__auth=null;return cache.resolveImage('book-covers','owner-a/blocked.png','v1',async()=>'/liquid-bookshelf-icon.png')})()`),'');checks++;
console.log(JSON.stringify({checks,firstLogin:first,secondLogin:second,slices}));
}catch(error){try{console.log(await browser('snapshot'));console.log(await browser('screenshot'))}catch{}throw error}finally{await writeFile(page,original);try{await browser('close')}catch{}server?.kill()}
