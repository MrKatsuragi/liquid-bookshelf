// Local synthetic large-library and keyboard checks. Run alone; fixtures restore in finally.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
process.env.LIQUID_BOOKSHELF_HARNESS = '1'; // the shell layout steps aside for fixture pages
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url)),client=new URL('../lib/supabase/browser.js',import.meta.url),home=new URL('../app/(shell)/page.js',import.meta.url);
const original=await readFile(client),originalHome=await readFile(home);
const fixture=(await readFile(new URL('./social-mobile.browser.mjs',import.meta.url),'utf8')).split('await writeFile(client,`')[1].split('`);')[0];
const {webkit,devices}=await import(pathToFileURL(process.env.WEBKIT_MODULE).href);
const external=Boolean(process.env.UI_EXTERNAL_SERVER),base=external?'http://localhost:3029':'http://localhost:3030';let server,browser;const results=[];
try {
 if(!external){
 await writeFile(client,fixture);await writeFile(home,"'use client';import BookshelfApp from '@/components/bookshelf-app';export default function Home(){return <BookshelfApp discoveryDemo liveSocialEnabled={false}/>}");
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','localhost','--port','3030'],{cwd:root,env:{...process.env,VERCEL_ENV:'preview'},stdio:['ignore','pipe','pipe']});server.stdout.on('data',c=>process.stdout.write(c));server.stderr.on('data',c=>process.stderr.write(c));
 let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch(base)).ok}catch{}if(ready)break;await new Promise(r=>setTimeout(r,500))}assert.ok(ready);}
 browser=await webkit.launch({headless:true});
 for(const width of [393,1280].filter(width=>!process.env.UI_WIDTHS||process.env.UI_WIDTHS.split(',').map(Number).includes(width))) {
  const context=await browser.newContext({...width<600?devices['iPhone 13']:{},viewport:{width,height:900}}),page=await context.newPage(),errors=[];let documents=0;
  page.on('pageerror',e=>errors.push(e.message));page.on('crash',()=>errors.push('browser crash'));page.on('framenavigated',frame=>{if(frame===page.mainFrame())documents++});
  await page.addInitScript(()=>{window.__stressDocumentToken=crypto.randomUUID();window.__titleProbes=0;const append=Element.prototype.append;Element.prototype.append=function(...items){for(const item of items)if(item?.style?.left==='-10000px')window.__titleProbes++;return append.apply(this,items)}});
  await page.goto(base);await page.waitForFunction(()=>typeof window.__loginAs==='function');
  await page.evaluate(()=>{const seed=window.__fixtureBooks[0];window.__fixtureTags=[];window.__fixtureBooks=Array.from({length:400},(_,i)=>({...seed,id:'stress-'+i,book_tags:[],title:i%3===0?'A Short Book':'A Long Collection of Reading Notes and Adventures in the Forest '+i,author:'Demo Reader',cover_path:null,cover_url:'/liquid-bookshelf-icon.png'}));window.__loginAs('test-user-a')});
  await page.waitForFunction(()=>document.querySelectorAll('.library-view .book-card').length===400);await page.addStyleTag({content:'nextjs-portal{display:none!important}'});await page.waitForTimeout(500);
  const selectView=async label=>{if(width<=800){await page.locator('.filter-menu-button').click();await page.locator('.mobile-view-dropdown .dropdown-trigger').click()}else await page.locator('.view-control .dropdown-trigger').click();await page.locator('.dropdown-popover button').filter({hasText:label}).click()};
  await selectView('Covers');await page.waitForTimeout(500);await page.locator('.library-view').scrollIntoViewIfNeeded();await page.waitForTimeout(300);
  const initial=await page.evaluate(()=>({probes:window.__titleProbes,total:document.querySelectorAll('.cover-title-marquee').length,visible:document.querySelectorAll('.cover-title-marquee.is-title-visible').length,offscreenAnimated:[...document.querySelectorAll('.cover-title-marquee:not(.is-title-visible)>span')].filter(n=>getComputedStyle(n).animationName!=='none').length}));
  console.log('Visible-title measurement:',width,JSON.stringify(initial));assert.equal(initial.total,400);assert.ok(initial.probes<80,JSON.stringify(initial));assert.ok(initial.visible<80&&initial.offscreenAnimated===0,JSON.stringify(initial));
  const traffic=await page.evaluate(()=>({...window.__counts})),baselineDocuments=documents,documentToken=await page.evaluate(()=>window.__stressDocumentToken);
  for(const label of ['Covers','Grid','List']) {
   if(label!=='Covers')await selectView(label);
   await page.evaluate(async()=>{for(let i=0;i<60;i++){scrollTo(0,i%2===0?document.documentElement.scrollHeight:0);await new Promise(resolve=>requestAnimationFrame(resolve))}scrollTo(0,0)});await page.waitForTimeout(350);
   assert.equal(await page.locator('.library-view .book-card').count(),400);assert.equal(documents,baselineDocuments,'Stress scroll must not navigate');assert.equal(await page.evaluate(()=>window.__stressDocumentToken),documentToken,'Stress scroll must not replace the document');assert.deepEqual(errors,[]);console.log('Scroll stress passed:',width,label);
  }
  assert.deepEqual(await page.evaluate(()=>window.__counts),traffic,'Changing views and scrolling does not hydrate or sign images');
  await selectView('Grid');await page.locator('.menu-trigger').first().focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowDown');await page.keyboard.press('Home');assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('.menu-popover button')),true);await page.keyboard.press('Escape');assert.equal(await page.locator('.menu-popover').count(),0);assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('menu-trigger')),true);
  await page.locator('.menu-trigger').first().click();await page.locator('.menu-popover button').filter({hasText:'Select'}).click();await page.locator('.book-card .select-book-button').nth(1).click();await page.locator('.bulk-bar').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.locator('.clear-selection').click();
  await page.locator('.profile-button').click();await page.locator('.account-menu-row').filter({hasText:'Replay Tutorial'}).click();await page.locator('.tour-card').waitFor();const tour=await page.locator('.tour-card').boundingBox();assert.ok(tour.x>=7&&tour.x+tour.width<=width-7);await page.locator('.tour-skip-button').click();assert.equal(await page.locator('.tour-card').count(),0);
  results.push({width,books:400,...initial,scrollFrames:180,noReload:true,noErrors:true,noAdditionalLibraryOrImageTraffic:true,keyboardAndSelection:true,tour:true});console.log(JSON.stringify(results.at(-1)));await context.close();
 }
}finally {if(!external){await writeFile(client,original);await writeFile(home,originalHome)}await browser?.close();server?.kill();await mkdir(new URL('../.git/ui-consistency/',import.meta.url),{recursive:true});await writeFile(new URL('../.git/ui-consistency/large-library-results.json',import.meta.url),JSON.stringify(results,null,2))}
console.log('Large-library UI checks passed.');
