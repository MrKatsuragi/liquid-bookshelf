import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import {cacheBrowserDriver} from './cache-browser-driver.mjs';
import assert from 'node:assert/strict';
const cli=process.env.FEEDBACK_BROWSER_CLI;
if(!cli)throw new Error('Set FEEDBACK_BROWSER_CLI to the browser executable.');
const root=new URL('../',import.meta.url),page=new URL('app/page.js',root),original=await readFile(page);
const driver=await cacheBrowserDriver('book-experience',decodeURIComponent(new URL('.git/book-experience-browser',root).pathname).slice(1));
const browser=async(...args)=>{
 if(args[0]==='click')await driver('eval',`document.querySelector(${JSON.stringify(args[1])})?.scrollIntoView({block:'center',inline:'nearest'});true`);
 return driver(...args);
};
const evaluate=async code=>JSON.parse((await browser('eval',code)).trim());
let server,checks=0;
try{
 await writeFile(page,`'use client';
import {useState,useRef} from 'react';
import {BookModal,BookCard} from '@/components/bookshelf-app';
import LibraryHighlights from '@/components/library-highlights';
import {canonicalBook} from '@/lib/community/model';
import {selectedBookMetadata} from '@/lib/book-search/field-adapters';
import {createTranslator} from '@/lib/i18n';
import {createDismissInteractionGuard} from '@/lib/ui/dismiss-interaction-guard';
const t=createTranslator('en');
const seed={id:'private-id',title:'Matilda',author:'Roald Dahl',publisher:'Puffin',isbn:'9780140328721',language:'en',publication_year:'2000',media_type:'book',series:'',issue_number:'',barcode:'',cover_url:'/liquid-bookshelf-icon.png',cover_path:'',cover_display_url:'',coverFile:null,coverPreviewUrl:'',removeCover:false,status:'owned',is_read:false,lent_to:'',tags:['Favorite'],tagInput:'',metadataTags:[]};
if(typeof window!=='undefined'&&!window.__bookMock){window.__bookMock=true;window.__requests=[];window.fetch=async(url,options={})=>{window.__requests.push({url:String(url),method:options.method||'GET'});const u=new URL(String(url),location.origin);if(u.pathname==='/api/book-search')return new Response(JSON.stringify({results:[{id:'one',title:'Matilda',author:'Roald Dahl',publisher:'Puffin',isbn:'9780140328721',language:'en',year:'2000',cover_url:'/liquid-bookshelf-icon.png'},{id:'two',title:'Dostluk',author:'Ada Reader',publisher:'Example',language:'tr',isbn:'9780307277671'},{id:'three',title:'Crime and Punishment',author:'',editionAuthor:'Fyodor Dostoyevsky',publisher:'Penguin',isbn:'9780140449136',language:'en',year:'2003',editionSeries:'Classics',editionIssueNumber:'2',cover_url:'/liquid-bookshelf-icon.png'}]}));if(u.pathname==='/api/community'&&options.method==='POST')return Response.json({error:'RLS rejection'},{status:500});if(u.pathname==='/api/community'&&window.__live)return Response.json({demo:false,available:true,myRating:null,summary:{average:4,count:10},comments:[],hasOlder:false});if(u.pathname==='/api/community')return new Response(JSON.stringify({demo:true,available:false,myRating:null,summary:{average:4,count:3},hasOlder:false,comments:[{id:'demo',body:'Synthetic demo comment. Nothing here is saved.',created_at:'2026-09-17T12:00:00Z',profile:{username:'Bookworm',avatarId:'male-1'}}]}));throw new Error('Unexpected request '+url);};}
export default function Harness(){const [mode,setMode]=useState(null),[draft,setDraft]=useState(seed),[saved,setSaved]=useState(seed),[entity,setEntity]=useState(null),[saves,setSaves]=useState(0);const guard=useRef(createDismissInteractionGuard());const open=()=>{setDraft(saved);setEntity(canonicalBook(saved));setMode('view');};return <main className="app-shell"><div className="toolbar glass"><button id="open" onClick={open}>Open existing</button><button id="missing" onClick={()=>{setDraft({...seed,publisher:'',language:'',publication_year:'',status:'lent',lent_to:'Alex'});setEntity(canonicalBook(seed));setMode('view');}}>Missing details</button><button id="borrowed" onClick={()=>{setDraft({...seed,status:'borrowed'});setEntity(canonicalBook(seed));setMode('view');}}>Borrowed</button><button id="add" onClick={()=>{setDraft({...seed,id:null,title:'',author:'',publisher:'',isbn:'',cover_url:'',tags:[]});setEntity(null);setMode('add');}}>Add</button></div><LibraryHighlights discoveryDemo books={[saved,{...saved,id:'b',title:'Beta'},{...saved,id:'c',title:'Gamma'},{...saved,id:'d',title:'Delta'}]} dailyBook={saved} cover={<span className="book-cover large"><img src={saved.cover_url} alt="cover" /></span>} badges={<span>UNREAD</span>} onOpen={open} t={t}/><section id="library">Existing library below{['list','medium','cover'].map(view=><div className="book-grid" key={view}><BookCard book={{...seed,tags:[]}} viewMode={view} menuOpen={false} onToggleMenu={()=>{}} onEdit={()=>{}} onEnterSelection={()=>{}} t={t}/></div>)}</section><output id="saved">{saves}</output>{mode&&<BookModal viewerProfile={{username:"PreviewOwner",avatarUrl:"/liquid-bookshelf-icon.png"}} mode={mode} locale="en" draft={draft} setDraft={setDraft} communityEntity={entity} setBookLookup={()=>{}} setSuggestionsOpen={()=>{}} suggestions={[]} coverCandidates={[]} onLookupIdentifier={async()=>({found:false})} onSelectSuggestion={book=>{setDraft(current=>({...current,...selectedBookMetadata(book)}));setEntity(canonicalBook(book));}} dismissGuard={guard.current} onClose={()=>setMode(null)} onEditMode={()=>setMode('edit')} onCancelEdit={()=>{setDraft(saved);setMode('view');}} onSubmit={async event=>{event?.preventDefault();await new Promise(resolve=>setTimeout(resolve,150));setSaved(draft);setSaves(value=>value+1);setMode('view');}} t={t}/>}</main>}`);
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','localhost','--port','3012'],{cwd:root,stdio:['ignore','pipe','pipe']});server.stdout.on('data',c=>process.stdout.write(c));server.stderr.on('data',c=>process.stderr.write(c));
 let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch('http://localhost:3012')).ok;}catch{}if(ready)break;await new Promise(r=>setTimeout(r,500));}assert.ok(ready);
 await browser('open','http://localhost:3012');await browser('wait','--load','networkidle');
 const active=()=>evaluate(`document.querySelector('.discovery-stack').dataset.activeBook`);
 assert.equal(await active(),'private-id');checks++;
 await browser('click','.discovery-demo-right button');await browser('wait','650');assert.equal(await active(),'b');checks++;
 await browser('click','.discovery-demo-left button');await browser('wait','650');assert.equal(await active(),'private-id');checks++;
 for(let i=0;i<4;i++){await browser('click','.discovery-demo-right button');await browser('wait','650');}assert.equal(await active(),'private-id');checks++;
 for(let i=0;i<4;i++){await browser('click','.discovery-demo-left button');await browser('wait','650');}assert.equal(await active(),'private-id');checks++;

 // Hide Next's development-only indicator; it overlaps bottom-left modal actions.
 await evaluate(`const style=document.createElement('style');style.textContent='nextjs-portal{display:none!important}';document.head.append(style);window.__events=[];for(const name of ['pointerdown','pointerup','click'])document.addEventListener(name,event=>{window.__events.push({type:name,target:event.target.tagName,class:event.target.className,text:event.target.textContent?.slice(0,30)});if(window.__events.length>12)window.__events.shift();},true);true`);
 assert.equal(await evaluate('window.__requests.length'),0);checks++;
 for(const [width,height] of (process.env.DISCOVERY_TEST_WIDTH ? [[Number(process.env.DISCOVERY_TEST_WIDTH),900]] : [[390,844],[393,844],[430,932],[768,1024],[820,1180],[1180,820],[1440,900],[640,900]])){
  await browser('set','viewport',String(width),String(height));await browser('wait','650');
  await evaluate(`document.documentElement.dataset.resolvedTheme='${width===820?'dark':'light'}';true`);
  const beforePeek=await active();await browser('click','.discovery-demo-right button');await browser('wait','650');assert.notEqual(await active(),beforePeek);await browser('click','.discovery-demo-left button');await browser('wait','650');assert.equal(await active(),beforePeek);checks+=2;
  const stack=await evaluate(`(()=>{const active=document.querySelector('.discovery-active').getBoundingClientRect(),library=document.querySelector('#library').getBoundingClientRect();return{height:active.height,below:library.top>=active.bottom,overflow:document.documentElement.scrollWidth>innerWidth,demos:document.querySelectorAll('.discovery-demo').length,urls:[...document.querySelectorAll('.discovery-stack img')].map(img=>img.src),dim:getComputedStyle(document.querySelector('.discovery-demo')).opacity,tilt:getComputedStyle(document.querySelector('.discovery-demo')).transform}})()`);
  assert.ok(stack.height>=(width<=600?180:210)&&stack.below&&!stack.overflow);assert.equal(stack.demos,3);assert.equal(new Set(stack.urls).size,1);assert.ok(Number(stack.dim)<.5&&stack.tilt!=='none',JSON.stringify(stack));checks+=4;
  const views=await evaluate(`(()=>{const badge=document.querySelector('.book-card.list .badge');const grid=document.querySelector('.book-card.medium'),cover=document.querySelector('.book-card.cover');const title=grid.querySelector('h2').getBoundingClientRect(),menu=grid.querySelector('.menu-trigger').getBoundingClientRect(),image=cover.querySelector('.book-cover').getBoundingClientRect(),cmenu=cover.querySelector('.menu-trigger').getBoundingClientRect();return{font:parseFloat(getComputedStyle(badge).fontSize),height:badge.getBoundingClientRect().height,titleClear:title.right<=menu.left+1||title.left>=menu.right-1,overlay:cmenu.top>=image.top&&cmenu.right<=image.right+1,coverPadding:parseFloat(getComputedStyle(cover).paddingTop)}})()`);
  assert.ok(views.font>=12&&views.height>=24,JSON.stringify(views));assert.ok(views.titleClear,JSON.stringify(views));assert.ok(views.overlay&&views.coverPadding<=12,JSON.stringify(views));checks+=3;
  await browser('click','#open');await browser('wait','--load','networkidle');
  const detail=await evaluate(`(()=>{const modal=document.querySelector('.book-detail').getBoundingClientRect(),cover=document.querySelector('.book-detail-cover').getBoundingClientRect();return{left:modal.left,right:modal.right,cover:cover.width,editable:!!document.querySelector('.book-detail input'),demo:document.querySelector('.community-demo').textContent,stars:document.querySelectorAll('.rating-star button').length,overflow:document.documentElement.scrollWidth>innerWidth}})()`);
  assert.ok(detail.left>=0&&detail.right<=width+1&&!detail.overflow);assert.ok((width<=600 ? detail.cover===88 : detail.cover>=180)&&!detail.editable);assert.equal(detail.stars,10);assert.ok(detail.demo.includes('synthetic'));checks+=4;
  if(width===393||width===820)console.log(await browser('screenshot'));
  assert.equal(await evaluate(`document.querySelector('.detail-values').textContent.includes('Ownership')`),false);checks++;
  assert.equal(await evaluate(`document.querySelector('.detail-author')&&parseFloat(getComputedStyle(document.querySelector(innerWidth<=600 ? '.detail-header-author' : '.detail-author')).fontSize)>=(innerWidth<=600 ? 13 : 18)`),true);checks++;
  await browser('click','.detail-edit');assert.equal(await evaluate(`!!document.querySelector('.book-field-search input')`),true);checks++;
  assert.equal(await evaluate(`document.querySelector('.book-community')===null&&!document.querySelector('form').textContent.includes('Find edition')`),true);checks++;
  if(width===393){await browser('fill','.book-field-search:nth-child(2) input','dosto');await browser('wait','700');await browser('click','#book-author-suggestions button');assert.equal(await evaluate(`document.querySelectorAll('.book-field-search input')[1].value`),'Fyodor Dostoyevsky');assert.equal(await evaluate(`document.querySelector('.metadata-grid input').value`),'Penguin');checks+=2;}
  await browser('click','.editor-actions .soft-button');await browser('wait','150');assert.equal(await evaluate(`!!document.querySelector('.book-detail')`),true,`Cancel at ${width}`);checks++;
  await browser('click','.book-detail .modal-header button');
 }
 await browser('set','viewport','1440','900');await browser('click','#open');
 const hoverBefore=await evaluate(`window.__requests.length`);
 await evaluate(`window.__commentMutations=0;new MutationObserver(()=>window.__commentMutations++).observe(document.querySelector('.community-conversation'),{subtree:true,childList:true,attributes:true,characterData:true});for(const button of document.querySelectorAll('.rating-star button'))button.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));true`);await browser('wait','100');
 assert.equal(await evaluate(`window.__requests.length`),hoverBefore);assert.equal(await evaluate(`window.__commentMutations`),0);checks+=2;
 for(let rating=.5;rating<=5;rating+=.5){await browser('click',`button[aria-label="Rate ${rating} stars"]`);assert.ok((await evaluate(`document.querySelector('.book-community').textContent`)).includes(`${rating.toFixed(1)} / 5`));checks++;}
 assert.equal(await evaluate(`window.__requests.filter(r=>r.method==='POST').length`),0);checks++;
 const typingBefore=await evaluate(`window.__requests.length`);const oneLine=await evaluate(`document.querySelector('.community-composer textarea').offsetHeight`);
 await browser('fill','.community-composer textarea',Array(12).fill('A line in the conversation').join('\n'));
 assert.ok(await evaluate(`document.querySelector('.community-composer textarea').offsetHeight>${oneLine}&&document.querySelector('.community-composer textarea').offsetHeight<=172&&getComputedStyle(document.querySelector('.community-composer textarea')).resize==='none'`));checks++;
 assert.equal(await evaluate(`window.__requests.length`),typingBefore);checks++;
 await browser('fill','.community-composer textarea','Synthetic test');assert.equal(await evaluate(`document.querySelector('button[aria-label="Send comment"]').disabled`),false);checks++;
 await browser('click','button[aria-label="Send comment"]');assert.ok(await evaluate(`document.querySelector('.community-conversation').textContent.includes('Synthetic test')`));assert.equal(await evaluate(`window.__requests.filter(r=>r.method==='POST').length`),0);checks+=2;
 await browser('click','.detail-edit');await browser('fill','.book-field-search input','dost');await browser('wait','700');
 assert.deepEqual(await evaluate(`[...document.querySelectorAll('#book-title-suggestions button strong')].map(x=>x.textContent)`),['Dostluk']);assert.ok(await evaluate(`!!document.querySelector('#book-title-suggestions .placeholder svg')`));checks+=2;
 await browser('fill','.book-field-search input','mat');await browser('wait','700');assert.ok(await evaluate(`!!document.querySelector('#book-title-suggestions img')`));checks++;await browser('click','#book-title-suggestions button');
 assert.equal(await evaluate(`document.querySelector('.book-field-search input').value`),'Matilda');assert.equal(await evaluate(`document.querySelectorAll('.book-field-search input')[1].value`),'Roald Dahl');checks+=2;

 await browser('fill','.book-field-search:nth-child(2) input','dost');await browser('wait','700');
 assert.deepEqual(await evaluate(`[...document.querySelectorAll('#book-author-suggestions button strong')].map(x=>x.textContent)`),['Crime and Punishment']);checks++;
 assert.ok(await evaluate(`!!document.querySelector('#book-author-suggestions img')`));checks++;
 await browser('click','#book-author-suggestions button');assert.equal(await evaluate(`document.querySelector('.book-field-search input').value`),'Crime and Punishment');assert.equal(await evaluate(`document.querySelectorAll('.book-field-search input')[1].value`),'Fyodor Dostoyevsky');assert.equal(await evaluate(`document.querySelector('.metadata-grid input').value`),'Penguin');assert.equal(await evaluate(`document.querySelector('.isbn-control input').value`),'9780140449136');checks+=4;
 await browser('click','.editor-actions .soft-button');assert.equal(await evaluate(`document.querySelector('.detail-author').textContent`),'Roald Dahl');checks++;
 await browser('click','.detail-edit');await browser('fill','.book-field-search input','Private title change');
 await evaluate(`const form=document.querySelector('form.book-modal');form.requestSubmit();form.requestSubmit();true`);await browser('wait','350');assert.equal(await evaluate(`document.querySelector('#saved').textContent`),'1');assert.equal(await evaluate(`document.querySelector('.book-detail-metadata>h2').textContent`),'Private title change');checks+=2;
 assert.equal(await evaluate('location.pathname'),'/');checks++;
 await browser('click','.book-detail .modal-header button');await browser('click','#add');assert.equal(await evaluate(`document.querySelector('.book-community')===null`),true);checks++;
 assert.equal(await evaluate(`document.querySelectorAll('.book-search-row').length`),0);checks++;
 await browser('click','form .modal-header button');await browser('click','#missing');
 assert.deepEqual(await evaluate(`[...document.querySelectorAll('.detail-values>div')].slice(0,3).map(row=>row.querySelector('dd').textContent)`),['—','—','—']);checks++;
 assert.equal(await evaluate(`document.querySelector('.badges .lent').textContent.trim()`),'LENT');assert.ok((await evaluate(`document.querySelector('.detail-values').textContent`)).includes('Alex'));checks+=2;
 await browser('click','.book-detail .modal-header button');await browser('click','#borrowed');assert.equal(await evaluate(`!!document.querySelector('.badges .borrowed')`),true);checks++;

 await browser('click','.book-detail .modal-header button');await browser('click','#open');await browser('wait','300');assert.ok(await evaluate(`!document.querySelector('.community-conversation').textContent.includes('Synthetic test')&&!document.querySelector('.book-community').textContent.includes('5.0 / 5')`));checks++;
 await browser('click','.book-detail .modal-header button');await evaluate(`window.__live=true;true`);await browser('click','#open');await browser('wait','300');await browser('click','button[aria-label="Rate 3.5 stars"]');assert.ok(await evaluate(`document.querySelector('.community-status').textContent.includes("Couldn't save your rating")`));assert.ok(await evaluate(`!document.querySelector('.book-community').textContent.includes('3.5 / 5')`));checks+=2;
 await browser('fill','.community-composer textarea','Rejected live comment');await browser('click','button[aria-label="Send comment"]');assert.ok(await evaluate(`document.querySelector('.community-status').textContent.includes("Couldn't send your comment")`));assert.ok(await evaluate(`!document.querySelector('.community-conversation').textContent.includes('Rejected live comment')`));checks+=2;
 console.log(`Book experience browser checks passed: ${checks}; discovery, view/edit/cancel/save, field search, ten half stars, readonly demo, responsive themes and URL stability.`);
}catch(error){console.log(await evaluate(`window.__events||[]`));console.log(await browser('screenshot'));console.log(await browser('snapshot'));throw error;}finally{await writeFile(page,original);try{await browser('close');}catch{}server?.kill();}
