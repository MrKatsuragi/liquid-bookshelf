// Run alone: temporarily substitutes the existing synthetic Supabase fixture.
// WEBKIT_MODULE points to the installed Playwright module. No real account writes.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../', import.meta.url));
const client = new URL('../lib/supabase/browser.js', import.meta.url);
const original = await readFile(client);
const generalSuite = await readFile(new URL('./social-mobile.browser.mjs', import.meta.url), 'utf8');
const fixture = generalSuite.split('await writeFile(client,`')[1]?.split('`);')[0];
assert.ok(fixture?.includes('window.__loginAs'), 'Existing isolated fixture missing');
const output = new URL('../.git/mobile-overlay-dismissal/', import.meta.url);
await mkdir(output, { recursive: true });
const { webkit, devices } = await import(pathToFileURL(process.env.WEBKIT_MODULE).href);
const results = []; let server, browser;
const port = 3022, base = `http://localhost:${port}`;
try {
 let occupied=false;try{await fetch(base);occupied=true}catch{}assert.equal(occupied,false,'Test port already occupied; do not reuse another server');
 await writeFile(client, fixture);
 const production=process.env.DISMISS_PRODUCTION==='1';
 if(production){
  await new Promise((resolve,reject)=>{
   const build=spawn(process.execPath,['node_modules/next/dist/bin/next','build'],{cwd:root,env:{...process.env,VERCEL_ENV:'preview'},stdio:['ignore','pipe','pipe']});
   build.stdout.on('data',chunk=>process.stdout.write(chunk));build.stderr.on('data',chunk=>process.stderr.write(chunk));
   build.on('error',reject);build.on('exit',code=>code===0?resolve():reject(new Error('Production fixture build failed: '+code)));
  });
 }
 server=spawn(process.execPath,['node_modules/next/dist/bin/next',production?'start':'dev','--hostname','localhost','--port',String(port)],{cwd:root,env:{...process.env,VERCEL_ENV:'preview'},stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',chunk=>process.stdout.write(chunk));server.stderr.on('data',chunk=>process.stderr.write(chunk));
 let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch(base)).ok}catch{}if(ready)break;await new Promise(resolve=>setTimeout(resolve,500))}assert.ok(ready,'Test server ready');
 browser=await webkit.launch({headless:true});
 for(const [width,height] of [[375,812],[390,844],[393,852],[430,932],[820,1180]].filter(([w])=>!process.env.DISMISS_WIDTH||w===Number(process.env.DISMISS_WIDTH))){
  const context=await browser.newContext({...devices['iPhone 13'],viewport:{width,height}});
  const page=await context.newPage();const errors=[];let documents=0;
  page.on('pageerror',error=>errors.push({message:error.message,stack:error.stack}));
  page.on('console',message=>{if(message.type()==='error')errors.push({console:message.text()})});
  page.on('crash',()=>errors.push({crash:true}));page.on('framenavigated',frame=>{if(frame===page.mainFrame())documents++});
  await page.addInitScript(()=>{
   window.__dismissDocumentToken=crypto.randomUUID();
   const watched=new Set(['pointerdown','pointerup','click','touchstart','touchend','keydown']);
   const originalAdd=EventTarget.prototype.addEventListener,originalRemove=EventTarget.prototype.removeEventListener;
   const live=[];window.__listenerCount=()=>live.length;window.__unsafeFocus=[];window.__unhandled=[];
   const capture=options=>typeof options==='boolean'?options:!!options?.capture;
   EventTarget.prototype.addEventListener=function(type,callback,options){if((this===document||this===window)&&watched.has(type)&&callback&&!live.some(row=>row.target===this&&row.type===type&&row.callback===callback&&row.capture===capture(options)))live.push({target:this,type,callback,capture:capture(options)});return originalAdd.call(this,type,callback,options)};
   EventTarget.prototype.removeEventListener=function(type,callback,options){const index=live.findIndex(row=>row.target===this&&row.type===type&&row.callback===callback&&row.capture===capture(options));if(index!==-1)live.splice(index,1);return originalRemove.call(this,type,callback,options)};
   const originalFocus=HTMLElement.prototype.focus;HTMLElement.prototype.focus=function(...args){if(!this.isConnected)window.__unsafeFocus.push(this.tagName);return originalFocus.apply(this,args)};
   addEventListener('unhandledrejection',event=>window.__unhandled.push(String(event.reason)));
  });
  await page.goto(base+'/?dismissDebug=1');await page.waitForFunction(()=>typeof window.__loginAs==='function');await page.evaluate(()=>window.__loginAs('test-user-a'));await page.locator('.book-card').first().waitFor();await page.waitForTimeout(500);
  const touchSurface=await page.locator('.library-view .book-card').first().evaluate(card=>({blur:getComputedStyle(card).backdropFilter,touch:matchMedia('(hover: none) and (pointer: coarse)').matches}));
  results.push({width,name:'Touch library cards avoid live backdrop sampling',passed:touchSurface.touch&&touchSurface.blur==='none',touchSurface});
  const baselineListeners=await page.evaluate(()=>window.__listenerCount());
  const initialDocumentToken=await page.evaluate(()=>window.__dismissDocumentToken);
  const tap=selector=>page.locator(selector).first().tap();
  const openFriends=async()=>{if(width<=600){await tap('.social-toolbar-compact');await page.locator('.social-hub-card').filter({hasText:'Friends'}).tap()}else await tap('.social-toolbar-friends')};
  let gestureStart = null;
  const spam=async(selector,count)=>{gestureStart=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('liquid-bookshelf:dismiss-debug-v1')||'null')?.events.at(-1)?.seq||0);const box=await page.locator(selector).first().boundingBox();for(let i=0;i<count;i++)await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)};
  const state=()=>page.evaluate(()=>({social:document.querySelector('#social-panel-title')?.textContent||null,book:!!document.querySelector('.book-detail'),add:!!document.querySelector('[data-interaction-debug="add-backdrop"]'),account:!!document.querySelector('.account-menu'),filter:!!document.querySelector('.tabs.open'),locked:document.documentElement.style.overflow==='hidden',review:!!document.querySelector('.social-send-review'),bookPicker:!!document.querySelector('.social-book-list')}));
  const clear=async()=>{await page.waitForTimeout(400);for(let i=0;i<6&&await page.locator('.modal-backdrop,.account-menu,.tabs.open').count();i++){await page.keyboard.press('Escape');await page.waitForTimeout(400)}};
  const check=async(name,expected)=>{
   await page.waitForTimeout(80);const actual=await state();
   const trace=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('liquid-bookshelf:dismiss-debug-v1')||'null'));
   const events=gestureStart===null?[]:trace.events.filter(event=>event.seq>gestureStart);
   const accepted=events.filter(event=>['social-dismiss-dispatched','book-close-request'].includes(event.type)).length;
   const validState=!(trace?.events||[]).some(event=>event.state?.depth<0||event.detail?.locks<0);
   const passed=expected(actual)&&validState&&(gestureStart===null||accepted===1);
   results.push({width,name,passed,actual,accepted:gestureStart===null?null:accepted,validState,events,...(!passed?{trace}:{} )});
   gestureStart=null;
   if(!passed)console.log(JSON.stringify({width,name,passed,actual,accepted,validState}));
  };
  if(!process.env.DISMISS_FOCUS_ONLY)for(const kind of ['friends','book'])for(let cycle=0;cycle<20;cycle++){
   if(kind==='friends')await openFriends();else await tap('.book-card .book-info h2');
   const count=[1,2,5][cycle%3];await spam(kind==='friends'?'.social-heading button':'.book-detail .modal-header button',count);
   await check(`${kind} cycle ${cycle+1}, ${count} taps`,value=>!value.social&&!value.book&&!value.add&&!value.account&&!value.locked);await clear();
  }
  for(const count of [1,2,5]){
   await openFriends();await page.locator('.social-friend button').filter({hasText:'View library'}).first().tap();await spam('.social-heading button',count);
   await check(`Friend Library ${count} taps`,value=>value.social==='Friends'&&value.locked);await clear();
   await openFriends();await page.locator('.social-friend button').filter({hasText:'Share'}).first().tap();await tap('.social-book-choice');await tap('.social-share-footer .primary-button');await page.locator('.social-send-review').waitFor();await spam('.social-heading button',count);
   await check(`Share review ${count} taps`,value=>value.social==='Share a little inspiration'&&value.bookPicker&&!value.review&&value.locked);await clear();
  }
  await tap('.filter-menu-button');await tap('.profile-button');await check('Hamburger to profile',value=>value.account&&!value.filter&&!value.social);await clear();
  await openFriends();const rect=await page.locator('.social-panel').boundingBox();const point={x:Math.max(1,rect.x-3),y:Math.min(height-2,rect.y+rect.height/2)};await page.touchscreen.tap(point.x,point.y);
  await check('Backdrop single tap',value=>!value.social&&!value.book&&!value.add&&!value.account&&!value.locked);await clear();
  await page.waitForTimeout(500);const invariants=await page.evaluate(()=>({documentToken:window.__dismissDocumentToken,listeners:window.__listenerCount(),unsafeFocus:window.__unsafeFocus,unhandled:window.__unhandled,locked:document.documentElement.style.overflow==='hidden'}));
  results.push({width,name:'Listener/focus/reload/error invariants',passed:invariants.listeners===baselineListeners&&!invariants.unsafeFocus.length&&!invariants.unhandled.length&&!invariants.locked&&!errors.length&&invariants.documentToken===initialDocumentToken,baselineListeners,initialDocumentToken,invariants,documents,errors});
  console.log(JSON.stringify({width,checks:results.filter(row=>row.width===width).length,failures:results.filter(row=>row.width===width&&!row.passed).length,invariants,baselineListeners,documents,errors}));await context.close();
 }
 const desktop=await browser.newContext({viewport:{width:1280,height:900},hasTouch:false,isMobile:false});
 const desktopPage=await desktop.newPage();await desktopPage.goto(base);await desktopPage.waitForFunction(()=>typeof window.__loginAs==='function');await desktopPage.evaluate(()=>window.__loginAs('test-user-a'));await desktopPage.locator('.library-view .book-card').first().waitFor();
 const desktopSurface=await desktopPage.locator('.library-view .book-card').first().evaluate(card=>({blur:getComputedStyle(card).backdropFilter,touch:matchMedia('(hover: none) and (pointer: coarse)').matches}));
 results.push({width:1280,name:'Desktop library glass preserved',passed:!desktopSurface.touch&&desktopSurface.blur.includes('blur(24px)'),desktopSurface});await desktop.close();
} finally {await writeFile(new URL('results.json',output),JSON.stringify(results,null,2));await writeFile(client,original);await browser?.close();server?.kill();}
assert.ok(results.length>0&&!results.some(row=>!row.passed),`${results.filter(row=>!row.passed).length} dismissal acceptance failures; see .git/mobile-overlay-dismissal/results.json`);
