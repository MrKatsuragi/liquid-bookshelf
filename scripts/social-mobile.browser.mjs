import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';import {cacheBrowserDriver} from './cache-browser-driver.mjs';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),client=new URL('lib/supabase/browser.js',root),original=await readFile(client);
const profile=fileURLToPath(new URL(process.env.WEBKIT_MODULE?'.git/webkit-social-mobile':'.git/synthetic-cache-browser',root));
const browser=await cacheBrowserDriver('social-mobile',profile);
const evaluate=async code=>JSON.parse((await browser('eval',code)).trim());const click=async selector=>{await evaluate(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:'center'});true`);return browser('click',selector)};
let server,checks=0;
try{
await writeFile(client,`import {CURRENT_RELEASE_ID} from '@/lib/release';
export function isSupabaseConfigured(){return true;}
export function createSupabaseBrowserClient(){if(typeof window==='undefined')return null;if(window.__fakeSupabase)return window.__fakeSupabase;window.__user=null;window.__counts={rows:0,signs:0,downloads:0,manifest:0};window.__delay=0;window.__failAuth=false;window.__fixtureTags=Array.from({length:1001},(_,i)=>({id:'tag-'+i,user_id:'test-user-a',name:'Tag '+i}));window.__fixtureBooks=[{id:'alpha',user_id:'test-user-a',title:'Yahudi Tarihi ve Kültürü',book_tags:[{tag_id:'tag-1000'}],author:'Ada',publisher:'Local',language:'en',publication_year:'2026',isbn:'9780140328721',cover_path:'test-user-a/alpha.png',cover_url:'',is_read:false,status:'owned',created_at:'2026-01-01',updated_at:'v1'},{id:'beta',user_id:'test-user-a',title:'Crime and Punishment',author:'Ada',cover_path:'test-user-a/beta.png',cover_url:'',is_read:false,status:'owned',created_at:'2026-01-02',updated_at:'v1'}];const listeners=new Set();const session=()=>window.__user?{user:{id:window.__user,email:window.__user+'@example.test',user_metadata:{},app_metadata:{},created_at:'2026-01-01'},access_token:'synthetic',expires_at:Math.floor(Date.now()/1000)+3600}:null;window.__loginAs=id=>{window.__user=id;for(const cb of listeners)cb('SIGNED_IN',session())};window.__logout=()=>{window.__user=null;for(const cb of listeners)cb('SIGNED_OUT',null)};window.__resetCounts=()=>window.__counts={rows:0,signs:0,downloads:0,manifest:0};const native=window.fetch.bind(window);window.fetch=async(url,opts)=>{const u=new URL(String(url),location.origin);if(u.pathname==='/api/admin/me')return new Response(JSON.stringify({isAdmin:false}));if(u.searchParams.has('fixture-image'))window.__counts.downloads++;if(u.pathname==='/api/book-search')return new Response(JSON.stringify({results:[]}));if(u.pathname==='/api/community')return Response.json({demo:true,available:false,comments:[],summary:{average:4,count:3}});return native(url,opts)};
const auth={getSession:async()=>({data:{session:session()},error:null}),getUser:async()=>window.__failAuth?{data:{user:null},error:{code:'401',message:'session expired'}}:{data:{user:session()?.user},error:null},refreshSession:async()=>window.__failAuth?{data:{session:null},error:{code:'401'}}:{data:{session:session()},error:null},getUserIdentities:async()=>({data:{identities:[]},error:null}),onAuthStateChange:cb=>{listeners.add(cb);return {data:{subscription:{unsubscribe:()=>listeners.delete(cb)}}}},signOut:async()=>{window.__logout();return {error:null}},updateUser:async()=>({data:{user:session()?.user},error:null})};
const from=table=>{let columns='*',filterUser,filterIds,one=false,patch,bounds=[0,Infinity];const query={select:c=>{columns=c;return query},eq:(key,value)=>{if(key==='user_id')filterUser=value;if(key==='id')filterIds=[value];return query},in:(key,value)=>{if(key==='id')filterIds=value;return query},order:()=>query,range:(start,end)=>{bounds=[start,end];return query},maybeSingle:()=>{one=true;return query},single:()=>{one=true;return query},update:value=>{patch=value;return query},upsert:()=>query,delete:()=>query,then:(resolve,reject)=>Promise.resolve().then(async()=>{let data=[];if(table==='profiles')data=[{username:'Reader '+filterUser,avatar_path:filterUser+'/avatar.png',profile_avatar_id:null,app_language:'en',onboarding_completed_at:'2026-01-01',last_seen_release:CURRENT_RELEASE_ID}];if(table==='tags')data=window.__fixtureTags.filter(t=>t.user_id===filterUser).slice(bounds[0],bounds[1]+1);if(table==='books'){let rows=window.__fixtureBooks.filter(b=>b.user_id===filterUser||!filterUser&&b.user_id===window.__user).filter(b=>!filterIds||filterIds.includes(b.id));if(patch){rows=rows.map(b=>Object.assign(b,patch,{updated_at:'v'+Date.now()}));}if(columns==='*'){window.__counts.rows+=rows.length;data=rows.map(b=>({...b}));}else if(columns==='id,updated_at'){data=rows.map(b=>({id:b.id,updated_at:b.updated_at}));}else{window.__counts.manifest++;await new Promise(r=>setTimeout(r,window.__delay));data=rows.map(b=>({id:b.id,updated_at:b.updated_at,cover_path:b.cover_path,cover_url:b.cover_url,book_tags:b.book_tags||[],book_categories:[]}));}}return {data:one?data[0]||null:data,error:null}}).then(resolve,reject)};return query};const storage={from:()=>({createSignedUrl:async path=>{window.__counts.signs++;return {data:{signedUrl:'/liquid-bookshelf-icon.png?fixture-image='+encodeURIComponent(path)},error:null}}})};return window.__fakeSupabase={auth,from,storage};}`);
server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','localhost','--port','3018'],{cwd:root,stdio:['ignore','pipe','pipe']});server.stdout.on('data',c=>process.stdout.write(c));server.stderr.on('data',c=>process.stderr.write(c));let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch('http://localhost:3018')).ok}catch{}if(ready)break;await new Promise(r=>setTimeout(r,500))}assert.ok(ready);
await browser('open','http://localhost:3018');await browser('wait','--load','networkidle');await evaluate(`new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase('liquid-bookshelf-cache');r.onsuccess=()=>resolve(true);r.onerror=reject})`);
await evaluate(`window.__loginAs('test-user-a');true`);await browser('wait','1500');assert.equal(await evaluate(`document.querySelectorAll('.book-card').length`),2);checks++;
const first=await evaluate('window.__counts');assert.deepEqual(first,{rows:2,signs:3,downloads:3,manifest:1});checks+=4;
const stored=await evaluate(`new Promise(resolve=>{const r=indexedDB.open('liquid-bookshelf-cache',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction(['library','books']),values={};tx.objectStore('library').get('test-user-a').onsuccess=e=>values.tags=e.target.result.value.tags.length;tx.objectStore('books').get(['test-user-a','alpha']).onsuccess=e=>values.link=e.target.result.value.tags[0].name;tx.oncomplete=()=>{db.close();resolve(values)}}})`);assert.deepEqual(stored,{tags:1001,link:'Tag 1000'});checks+=2;

await evaluate(`const style=document.createElement('style');style.textContent='nextjs-portal{display:none!important}';document.head.append(style);true`);
const originalPath=await evaluate('location.pathname');
const layouts=[];
for(const width of [375,390,393,430,768,820,1180,1440]) {
  await browser('set','viewport',String(width),'1000');
  await browser('wait','120');
  const layout=await evaluate(`(()=>{const card=document.querySelector('.library-view.medium .book-card'),cover=card.querySelector('.book-cover').getBoundingClientRect(),title=card.querySelector('h2').getBoundingClientRect(),author=card.querySelector('.book-info>p').getBoundingClientRect(),menu=card.querySelector('.menu-trigger').getBoundingClientRect(),stage=document.querySelector('.discovery-stack').getBoundingClientRect(),active=document.querySelector('.discovery-active').getBoundingClientRect(),panel=document.querySelector('.discovery-active .daily-book-feature').getBoundingClientRect();return{width:innerWidth,columns:getComputedStyle(document.querySelector('.library-view.medium')).gridTemplateColumns.split(' ').length,cover:cover.width,text:title.width,titleFont:parseFloat(getComputedStyle(card.querySelector('h2')).fontSize),titleLines:getComputedStyle(card.querySelector('h2')).webkitLineClamp,authorFont:parseFloat(getComputedStyle(card.querySelector('.book-info>p')).fontSize),authorWidth:author.width,menuClear:title.left>=menu.right||title.right<=menu.left||title.bottom<=menu.top||title.top>=menu.bottom,badges:[...card.querySelectorAll('.badge')].every(b=>{const r=b.getBoundingClientRect(),c=card.getBoundingClientRect();return r.left>=c.left&&r.right<=c.right&&r.bottom<=c.bottom}),height:stage.height,activeHeight:active.height,contentFits:panel.top>=active.top&&panel.bottom<=active.bottom,overflow:document.documentElement.scrollWidth>innerWidth}})()`);
  assert.ok(!layout.overflow&&layout.badges&&layout.menuClear,JSON.stringify(layout));checks+=3;
  if(width<=430){assert.equal(layout.columns,2);assert.ok(layout.cover<=44&&layout.text>=86&&layout.authorWidth>=86,JSON.stringify(layout));assert.ok(layout.titleFont>=14&&layout.authorFont>=12&&layout.titleLines==='3');assert.equal(layout.height,210);assert.ok(layout.contentFits,JSON.stringify(layout));checks+=5;}
  else {assert.equal(layout.height,width<=800?278:290);checks++;}
  const before=await evaluate(`document.querySelector('.discovery-stack').dataset.activeBook`);
  await browser('click','.discovery-demo-right button');
  assert.notEqual(await evaluate(`document.querySelector('.discovery-stack').dataset.activeBook`),before);checks++;
  await browser('click','.discovery-demo-right button');
  assert.equal(await evaluate(`document.querySelector('.discovery-stack').dataset.activeBook`),before);checks++;
  layouts.push(layout);
}
await browser('set','viewport','390','844');
await browser('screenshot',profile+'/mobile-grid.png');
await evaluate(`window.__socialTraffic=[];const base=window.fetch;window.fetch=(...args)=>{window.__socialTraffic.push({url:String(args[0]),method:args[1]?.method||'GET'});return base(...args)};const from=window.__fakeSupabase.from;window.__fakeSupabase.from=(...args)=>{window.__socialTraffic.push({table:args[0]});return from(...args)};window.__resetCounts();true`);
const menu=async(kind)=>{await click('[data-interaction-debug="account-trigger"]');await evaluate(`[...document.querySelectorAll('.social-menu-entries button')].find(b=>b.textContent.includes(${JSON.stringify(kind)})).id='open-social-test';true`);await click('#open-social-test');};
const closePanel=()=>click('[aria-label="Close social panel"]');
await menu('Friends');
await browser('screenshot',profile+'/friends.png');
assert.equal(await evaluate('location.pathname'),originalPath);checks++;
await browser('fill','.social-search input','Bookworm');
assert.equal(await evaluate(`document.querySelectorAll('.social-friend').length`),1);checks++;
await click('.social-friend .soft-button');
assert.ok(await evaluate(`document.querySelector('.social-readonly-library').textContent.includes('Read-only demo library')`));
assert.equal(await evaluate(`document.querySelectorAll('.social-readonly-library button,.social-readonly-library input,.social-readonly-library select').length`),0);checks+=2;
await closePanel();
await menu('Friends');await browser('fill','.social-search input','ShelfExplorer');await click('.social-friend button');
assert.equal(await evaluate(`document.querySelector('.social-friend button').disabled`),true);checks++;
await closePanel();await menu('Friends');
await evaluate(`[...document.querySelectorAll('.social-section button')].find(b=>b.textContent.trim()==='Accept').id='accept-friend-test';true`);await click('#accept-friend-test');
assert.equal(await evaluate(`document.querySelectorAll('.social-section:first-of-type .social-friend').length`),3);checks++;
await closePanel();
await menu('Inbox');
await browser('screenshot',profile+'/inbox.png');
assert.equal(await evaluate(`document.querySelectorAll('.social-recommendation').length`),3);checks++;
assert.equal(await evaluate('location.pathname'),originalPath);checks++;
await click('[data-share-id="share-1"] .primary-button');
assert.ok(await evaluate(`document.querySelector('.social-status').textContent.includes('Already on your shelf.')`));assert.equal(await evaluate(`document.querySelectorAll('.library-view .book-card').length`),2);checks+=2;
await click('[data-share-id="share-2"] .soft-button');assert.equal(await evaluate(`document.querySelectorAll('.social-recommendation').length`),2);checks++;
await click('[data-share-id="share-0"] .primary-button');assert.equal(await evaluate(`document.querySelectorAll('.social-recommendation').length`),1);checks++;
await closePanel();
assert.equal(await evaluate(`document.querySelectorAll('.library-view .book-card').length`),3);checks++;
const accepted=await evaluate(`(()=>{const badge=document.querySelector('.library-view .suggested'),card=badge.closest('.book-card');card.id='suggested-card-test';return{badges:[...card.querySelectorAll('.badge')].map(b=>b.textContent.trim()),menus:card.querySelectorAll('.book-menu').length}})()`);
assert.deepEqual(accepted,{badges:['UNREAD','SUGGESTED'],menus:0});checks+=2;
await click('#suggested-card-test');assert.equal(await evaluate(`document.querySelectorAll('.detail-edit').length`),0);assert.ok(await evaluate(`document.querySelector('.preview-recommendation-note').textContent.includes('no ownership assigned')`));checks+=2;
await click('.detail-share');assert.equal(await evaluate('location.pathname'),originalPath);await click('.social-picker');assert.ok(await evaluate(`document.querySelector('.social-toast').textContent.includes('Sent to Bookworm 📚')`));checks+=2;
await click('.book-detail .modal-header button');
// Menu count updates and focus remains within the modal; no route or backend traffic.
await click('[data-interaction-debug="account-trigger"]');assert.equal(await evaluate(`document.querySelector('.social-count').textContent`),'1');checks++;
await evaluate(`[...document.querySelectorAll('.social-menu-entries button')].find(b=>b.textContent.includes('Friends')).id='open-social-test';true`);await click('#open-social-test');
await click('.social-friend .soft-button:last-child');assert.ok(await evaluate(`document.querySelector('.social-panel').textContent.includes('Choose a book from your shelf')`));await click('.social-book-choice');assert.ok(await evaluate(`document.querySelector('.social-toast').textContent.includes('Sent to Bookworm')`));checks+=2;
assert.deepEqual(await evaluate('window.__socialTraffic'),[]);assert.deepEqual(await evaluate('window.__counts'),{rows:0,signs:0,downloads:0,manifest:0});checks+=2;
const cached=await evaluate(`new Promise(resolve=>{const r=indexedDB.open('liquid-bookshelf-cache',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('books');tx.objectStore('books').index('user').getAll('test-user-a').onsuccess=e=>{resolve(e.target.result.map(row=>row.value.id));db.close()}}})`);
assert.equal(cached.length,2);assert.ok(!cached.some(id=>id.startsWith('preview-')));assert.equal(await evaluate('window.__fixtureBooks.length'),2);checks+=3;
// Current-user comments mirror identity/date/bubbles without extra writes.
await evaluate(`[...document.querySelectorAll('.library-view .book-card')].find(card=>card.querySelector('h2').textContent.includes('Yahudi')).id='community-book-test';true`);await click('#community-book-test');await browser('wait','250');
await browser('fill','.community-composer textarea','My own preview comment wraps comfortably even with a verylongunbrokenwordthatshouldneveroverflowthephone');await click('[aria-label="Send comment"]');
for(const width of [375,390,393,430,820,1024,1440]) for(const theme of ['light','dark']) {
  await browser('set','viewport',String(width),'1000');await evaluate(`document.documentElement.dataset.resolvedTheme='${theme}';true`);
  const alignment=await evaluate(`(()=>{const own=document.querySelector('.community-message.is-own'),other=document.querySelector('.community-message:not(.is-own)'),rect=e=>e.getBoundingClientRect();const o=rect(own),p=rect(own.querySelector('p')),a=rect(own.querySelector('.avatar')),n=rect(own.querySelector('strong')),d=rect(own.querySelector('time')),t=rect(other.querySelector('time')),i=rect(other.querySelector('.message-identity')),b=rect(other.querySelector('p'));return{own:d.right<=n.left&&n.right<=a.left,other:i.right<=t.left,right:Math.abs(p.right-o.right)<40,left:Math.abs(b.left-rect(other).left)<40,overflow:document.documentElement.scrollWidth>innerWidth,inside:[...document.querySelectorAll('.community-message time,.community-message p')].every(e=>{const r=rect(e),c=rect(e.closest('.community-message'));return r.left>=c.left-1&&r.right<=c.right+1})}})()`);
  assert.ok(alignment.own&&alignment.other&&alignment.right&&alignment.left&&alignment.inside&&!alignment.overflow,JSON.stringify(alignment));checks+=6;
}
await browser('set','viewport','390','844');await evaluate(`document.querySelector('.community-message.is-own').scrollIntoView({block:'center'});true`);await browser('screenshot',profile+'/own-comments.png');
assert.equal((await evaluate('window.__socialTraffic')).filter(entry=>entry.method&&entry.method!=='GET').length,0);checks++;
const beforeRealShare=await evaluate('window.__socialTraffic.length');
await click('.detail-share');await click('.social-picker');
assert.ok(await evaluate(`document.querySelector('.social-toast').textContent.includes('Sent to Bookworm')`));
assert.equal(await evaluate('window.__socialTraffic.length'),beforeRealShare);assert.equal(await evaluate('location.pathname'),originalPath);checks+=3;
await click('.book-detail .modal-header button');
await evaluate(`window.__logout();true`);await browser('wait','250');assert.equal(await evaluate(`document.querySelectorAll('.suggested,.social-panel,.social-toast').length`),0);checks++;
await evaluate(`window.__loginAs('test-user-b');true`);await browser('wait','1000');assert.equal(await evaluate(`document.querySelectorAll('.library-view .suggested').length`),0);checks++;
await evaluate(`window.__logout();window.__loginAs('test-user-a');true`);await browser('wait','1000');assert.equal(await evaluate(`document.querySelectorAll('.library-view .suggested').length`),0);checks++;
assert.equal(await evaluate('location.pathname'),originalPath);checks++;
console.log(JSON.stringify({checks,layouts,socialNetwork:'zero requests/writes during Friends/Inbox/Share',cache:'real book IDs only',accountIsolation:'passed'}));
}catch(error){try{console.log(await browser('snapshot'));console.log(await browser('screenshot'))}catch{}throw error}finally{await writeFile(client,original);try{await browser('close')}catch{}server?.kill()}
