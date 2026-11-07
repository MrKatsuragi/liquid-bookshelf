// Run alone. Local synthetic auth/data only; both substituted files are restored in finally.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
process.env.LIQUID_BOOKSHELF_HARNESS = '1'; // the shell layout steps aside for fixture pages
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const client=new URL('../lib/supabase/browser.js',import.meta.url),home=new URL('../app/(shell)/page.js',import.meta.url);
const original=await readFile(client),originalHome=await readFile(home);
let fixture=(await readFile(new URL('./social-mobile.browser.mjs',import.meta.url),'utf8')).split('await writeFile(client,`')[1]?.split('`);')[0];
fixture=fixture.replace('isAdmin:false','isAdmin:Boolean(window.__auditAdmin)');
const output=new URL('../.git/ui-consistency/',import.meta.url);await mkdir(output,{recursive:true});
const engines=await import(pathToFileURL(process.env.WEBKIT_MODULE).href),engine=process.env.UI_ENGINE||'webkit';
const viewports=[[320,740],[360,800],[375,812],[390,844],[393,852],[430,932],[600,900],[700,1000],[768,1024],[820,1180],[1024,768],[1280,900],[1440,900],[1536,864],[1920,1080],[2560,1440],[844,390]].filter(([w])=>!process.env.UI_WIDTHS||process.env.UI_WIDTHS.split(',').map(Number).includes(w));
const themes=(process.env.UI_THEMES||'light,dark').split(',');
const base='http://localhost:3029',results=[],external=Boolean(process.env.UI_EXTERNAL_SERVER);let server,browser;
try{
 if(!external){
 let occupied=false;try{await fetch(base);occupied=true}catch{}assert.equal(occupied,false,'Audit port already occupied');
 await writeFile(client,fixture);
 await writeFile(home,`'use client';import {useEffect,useState} from 'react';import BookshelfApp from '@/components/bookshelf-app';import FeedbackAdmin from '@/components/feedback-admin';export default function AuditHome(){const[admin,setAdmin]=useState(false);useEffect(()=>{setAdmin(new URLSearchParams(location.search).has('uiAuditAdmin'))},[]);return admin?<FeedbackAdmin/>:<BookshelfApp discoveryDemo liveSocialEnabled={false}/>}`);
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','localhost','--port','3029'],{cwd:root,env:{...process.env,VERCEL_ENV:'preview'},stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',c=>process.stdout.write(c));server.stderr.on('data',c=>process.stderr.write(c));
 let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch(base)).ok}catch{}if(ready)break;await new Promise(r=>setTimeout(r,500))}assert.ok(ready);
 }
 browser=await engines[engine].launch({headless:true,...engine==='chromium'?{executablePath:process.env.UI_BROWSER_EXE}:{}});
 for(const theme of themes)for(const [width,height] of viewports){
  const context=await browser.newContext({...width<=820?engines.devices['iPhone 13']:{},viewport:{width,height},colorScheme:theme}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(12000);
  await page.addInitScript(value=>localStorage.setItem('liquid-bookshelf:theme',value),theme);
  await page.goto(base);await page.waitForFunction(()=>typeof window.__loginAs==='function');
  const measure=async(name,selector)=>{
   await page.locator(selector).first().waitFor({state:'visible'});
   const value=await page.locator(selector).first().evaluate(node=>{const r=node.getBoundingClientRect(),s=getComputedStyle(node);return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,panelWidth:r.width,panelHeight:r.height,overflowX:node.scrollWidth>node.clientWidth+1,controlLeaks:[...node.querySelectorAll('button,input,textarea,select')].filter(c=>{const b=c.getBoundingClientRect();return getComputedStyle(c).opacity!=='0'&&b.width>0&&(b.left<r.left+5||b.right>r.right-5)}).map(c=>c.getAttribute('aria-label')||c.textContent.slice(0,50)),viewport:{width:innerWidth,height:innerHeight},radius:s.borderRadius}});
   if(process.env.UI_FLUID && ['Book Detail','Book Editor','Add Book','Friends','Profile','Avatar settings','Change Email','Change Password','Feedback','Admin feedback'].includes(name)) {
    const separation=await page.locator(selector).first().evaluate(n=>{const h=n.querySelector('.modal-header,.social-heading,.feedback-dismiss-header')||n.querySelector(':scope > header'),next=h?.nextElementSibling;return h&&next&&n.scrollTop<1?next.getBoundingClientRect().top-h.getBoundingClientRect().bottom:null});
    if(separation!==null)assert.ok(separation>=7,'Header/content separation '+name+' at '+width+': '+separation);
    value.headerContentGap=separation;
   }
   results.push({engine,theme,width,height,name,...value});if(name==='Remove friend'&&process.env.UI_INSPECT_CONFIRM)console.log(await page.evaluate(()=>{const panel=document.querySelector('.social-panel'),rules=[];function collect(sheet){for(const rule of sheet.cssRules||[]){if(rule.selectorText&&panel.matches(rule.selectorText)&&rule.style?.getPropertyValue('backdrop-filter'))rules.push({selector:rule.selectorText,value:rule.style.getPropertyValue('backdrop-filter')});if(rule.cssRules)collect(rule)}}for(const sheet of document.styleSheets)collect(sheet);return {backdrop:getComputedStyle(panel).backdropFilter,rules}}));return value;
  };
  await measure('Sign In','.auth-card');
  await page.evaluate(()=>{const seed=window.__fixtureBooks[0];window.__fixtureBooks=Array.from({length:12},(_,i)=>({...seed,id:'layout-'+i,book_tags:i%3===0?[{tag_id:'tag-1000'}]:[],title:i%3===0?'A':i%3===1?'Crime and Punishment':'Doğa Tarihi ve Keşif Günlüğü: Çok Uzun Bir Koleksiyon Başlığı ve Okuma Notları',author:i%2?'A reader and another author with a very long name':'Ada',status:i%4===0?'lent':i%4===1?'borrowed':'owned',is_read:i%2===0,cover_path:null,cover_url:'/liquid-bookshelf-icon.png',created_at:'2026-01-'+String(i+1).padStart(2,'0')}));window.__loginAs('test-user-a')});
  await page.locator('.book-card').first().waitFor();await page.waitForTimeout(350);await page.addStyleTag({content:'nextjs-portal{display:none!important}'});
  const selectView=async(text)=>{
   if(width<=800){await page.locator('.filter-menu-button').click();await page.locator('.mobile-view-dropdown .dropdown-trigger').click()}
   else await page.locator('.view-control .dropdown-trigger').click();
   await measure('View picker','.dropdown-popover');await page.locator('.dropdown-popover button').filter({hasText:text}).click();
  };
  await selectView('Grid');
  if(process.env.UI_FLUID){
   for(const view of ['Covers','Grid']){
    await selectView(view);await page.waitForTimeout(600);
    const goalCards=await page.locator('.library-view .book-card').evaluateAll(nodes=>nodes.map(n=>{const c=n.getBoundingClientRect(),m=n.querySelector('.menu-trigger').getBoundingClientRect(),cover=n.querySelector('.book-cover').getBoundingClientRect();return{mode:n.classList.contains('cover')?'cover':'medium',menuLeft:m.left-c.left,menuTop:m.top-c.top,coverWidth:cover.width,badges:[...n.querySelectorAll('.badge')].every(b=>{const r=b.getBoundingClientRect();return r.left>=c.left-1&&r.right<=c.right+1&&r.bottom<=c.bottom+1}),tags:n.querySelectorAll('.badge.tag').length}}));
    assert.ok(goalCards.every(c=>c.menuLeft>=0&&c.menuLeft<=20&&c.menuTop>=0&&c.menuTop<=20&&c.badges),'Top-left controls and contained tags: '+JSON.stringify(goalCards));
    if(view==='Grid')assert.ok(goalCards.every(c=>c.coverWidth>=(width<=600?42:76)-1),'Grid covers are moderately larger');
    results.push({engine,theme,width,height,name:'Fluid card layout',view,cards:goalCards});
   }
  }

  if(process.env.UI_MENU_ONLY){
   for(const cardIndex of [0,11]){
    await page.locator('.menu-trigger').nth(cardIndex).click();await measure('Book actions','.menu-popover');
    for(const nextWidth of [Math.max(700,width-32),width]){
     await page.setViewportSize({width:nextWidth,height});await measure('Resized card actions','.menu-popover');
     await page.waitForTimeout(650);await measure('Settled card actions','.menu-popover');
    }
    await page.keyboard.press('Escape');assert.equal(await page.locator('.menu-popover').count(),0);
   }
   if(width<=800){await page.locator('.filter-menu-button').click();await page.locator('.mobile-view-dropdown .dropdown-trigger').click()}else await page.locator('.view-control .dropdown-trigger').click();
   for(const nextWidth of [Math.max(700,width-32),width]){
    await page.setViewportSize({width:nextWidth,height});await measure('Resized view picker','.dropdown-popover');await page.waitForTimeout(650);await measure('Settled view picker','.dropdown-popover');
   }
   await page.locator('.dropdown-popover button').filter({hasText:'Grid'}).click();
   results.push({engine,theme,width,height,name:'Runtime',errors,path:await page.evaluate(()=>location.pathname),locked:await page.evaluate(()=>document.documentElement.style.overflow==='hidden'),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)});
   await context.close();console.log('Responsive menu checks complete:',engine,width);continue;
  }

  const cards=await page.locator('.library-view .book-card').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),title=n.querySelector('h2').getBoundingClientRect(),menu=n.querySelector('.menu-trigger').getBoundingClientRect();return{width:r.width,height:r.height,badges:[...n.querySelectorAll('.badge')].every(b=>{const v=b.getBoundingClientRect();return v.left>=r.left-1&&v.right<=r.right+1&&v.bottom<=r.bottom+1}),titleClear:title.right<=menu.left||title.left>=menu.right||title.bottom<=menu.top||title.top>=menu.bottom}}));
  results.push({engine,theme,width,height,name:'Grid cards',cards,equalHeights:cards.every(c=>Math.abs(c.height-cards[0].height)<1),equalWidths:cards.every(c=>Math.abs(c.width-cards[0].width)<1)});
  const screenshot=async(name)=>{if(width===393||width===1280)await page.screenshot({path:fileURLToPath(new URL(`${engine}-${theme}-${name}-${width}.png`,output))})};
  await screenshot('grid');await page.locator('.book-info').first().click();await measure('Book Detail','.book-detail');await screenshot('book');
  await page.locator('.detail-edit').click();await measure('Book Editor','.book-modal');await page.locator('.book-modal .modal-header button').click();await page.waitForTimeout(400);
  await page.locator('.toolbar-add-button').click();await measure('Add Book','.book-modal');await page.locator('.book-modal .modal-header button').click();await page.waitForTimeout(400);
  const openSocial=async(kind)=>{if(width<=800){await page.locator('.social-toolbar-compact').click();await measure('Reading room','.social-panel');if(kind!=='hub')await page.locator('.social-hub-card').filter({hasText:kind==='friends'?'Friends':kind==='inbox'?'Inbox':'Share'}).click()}else await page.locator(`.social-toolbar-${kind}`).click()};
  const closeSocial=async()=>{for(let i=0;i<6&&await page.locator('.social-panel').count();i++){await page.locator('.social-heading button').click();await page.waitForTimeout(400)}};
  await openSocial('friends');await measure('Friends','.social-panel');if(process.env.UI_FLUID){const spacing=await page.locator('.social-panel').evaluate(n=>{const h=n.querySelector('.social-heading'),content=n.querySelector('.social-content-grid'),r=n.getBoundingClientRect(),c=content.getBoundingClientRect(),st=getComputedStyle(n);n.scrollTop=200;return new Promise(resolve=>requestAnimationFrame(()=>resolve({left:c.left-r.left,right:r.right-c.right,headerTop:h.getBoundingClientRect().top-r.top,padding:parseFloat(st.paddingTop),scrollbar:st.scrollbarColor}))) });assert.ok(Math.abs(spacing.left-spacing.right)<3&&spacing.headerTop>=spacing.padding-1&&spacing.left>=10,'Balanced content and inset sticky header: '+JSON.stringify(spacing));assert.notEqual(spacing.scrollbar,'auto');results.push({engine,theme,width,height,name:'Fluid panel spacing',...spacing});await page.locator('.social-panel').evaluate(n=>n.scrollTop=0)}assert.equal(await page.locator('.social-panel').evaluate(n=>getComputedStyle(n).backdropFilter||getComputedStyle(n).webkitBackdropFilter),'none','Opaque panel does not create a filtered containing block');await screenshot('friends');
  await page.locator('.social-remove-friend').first().click();await measure('Remove friend','.social-confirm-dialog');await page.locator('.social-confirm-dialog .soft-button').click();
  await page.locator('.social-friend .social-row-actions button').filter({hasText:'View Library'}).first().click();await measure('Friend library','.social-panel');await page.locator('.social-heading button').click();await page.waitForTimeout(400);
  await page.locator('.social-friend .social-row-actions button').filter({hasText:'Share'}).first().click();await measure('Share books','.social-panel');await page.locator('.social-book-choice').first().click();await measure('Share footer','.social-share-footer');
  await page.locator('.social-panel').evaluate(node=>node.scrollTo(0,node.scrollHeight));
  const lastClear=await page.evaluate(()=>{const item=document.querySelector('.social-book-choice:last-child').getBoundingClientRect(),footer=document.querySelector('.social-share-footer').getBoundingClientRect();return item.bottom<=footer.top+1});assert.ok(lastClear,'Last share book is not covered by footer');
  await page.locator('.social-share-footer button').click();await measure('Share review','.social-panel');await page.locator('.social-message-field textarea').fill('A neutral reading recommendation.');await measure('Send footer','.social-share-footer');await screenshot('share');await closeSocial();
  await openSocial('inbox');await page.locator('.social-row-actions button').filter({hasText:'Choose Books'}).first().click();await measure('Inbox selection','.social-panel');
  const choicesClear=await page.locator('.social-choice-check').evaluateAll(buttons=>buttons.every(button=>{const check=button.getBoundingClientRect(),title=button.parentElement.querySelector('h3').getBoundingClientRect();return check.right<=title.left||check.left>=title.right||check.bottom<=title.top||check.top>=title.bottom}));assert.ok(choicesClear,'Inbox checks do not overlap book titles');await closeSocial();
  await page.locator('.profile-button').click();await measure('Account menu','.account-menu');await page.locator('.account-menu-row').filter({hasText:'Appearance'}).click();await measure('Appearance','.account-menu');await page.locator('.account-back-row').click();await page.locator('.account-menu-row').filter({hasText:'Language'}).click();await measure('Language','.account-menu');await page.locator('.account-back-row').click();
  await page.locator('.account-menu-profile button').click();await measure('Profile','.profile-modal');await page.locator('.profile-avatar-button').click();await measure('Avatar settings','.profile-modal');await page.locator('.profile-child-actions .ghost-button').click();
  for(const label of ['Change Email','Change Password']){await page.locator('.profile-modal .secondary-button').filter({hasText:label}).click();await measure(label,'.profile-modal');await page.locator('.profile-modal button').filter({hasText:'Back'}).click()}
  await page.locator('.profile-modal .modal-header button').click();await page.waitForTimeout(400);assert.equal(await page.locator('.profile-button img').evaluate(n=>n.complete&&n.naturalWidth>0),true,'Cached avatar survives Profile child navigation and dismissal');
  await page.locator('.filter-menu-button').click();await measure('Filters','.tabs.open');await page.locator('.filter-menu-button').click();
  await page.locator('.menu-trigger').first().click();await measure('Book actions','.menu-popover');await page.locator('.menu-popover button').filter({hasText:'Edit'}).click();await page.locator('.book-field-search input').first().waitFor();await measure('Quick Edit','.book-modal');await page.locator('.book-modal .modal-header button').click();await page.waitForTimeout(400);
  await page.locator('.menu-trigger').last().click();await measure('Last card actions','.menu-popover');await page.setViewportSize({width:Math.max(700,width-32),height});await page.waitForTimeout(150);await measure('Resized card actions','.menu-popover');await page.setViewportSize({width,height});await page.waitForTimeout(150);await page.keyboard.press('Escape');await page.waitForTimeout(400);
  await page.locator('.profile-button').click();await page.locator('.feedback-menu button').filter({hasText:'Report a Bug'}).click();await measure('Feedback','.feedback-compose-dialog');await page.locator('.feedback-compose-dialog').evaluate(n=>n.scrollTo(0,n.scrollHeight));const closeVisible=await page.locator('.feedback-close').evaluate(n=>{const b=n.getBoundingClientRect(),d=n.closest('dialog').getBoundingClientRect();return b.top>=d.top&&b.bottom<=d.bottom});assert.ok(closeVisible,'Feedback close remains visible after scroll');await page.locator('.feedback-close').click();await page.waitForTimeout(400);
  await page.locator('.profile-button').click();await page.locator('.account-menu-row.danger').click();await measure('Confirmation','.confirm-dialog');await page.locator('.confirm-dialog .ghost-button').click();await page.waitForTimeout(400);
  results.push({engine,theme,width,height,name:'Runtime',errors,path:await page.evaluate(()=>location.pathname),locked:await page.evaluate(()=>document.documentElement.style.overflow==='hidden'),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)});
  // Owner-only UI is rendered in a local harness; hosted authorization is never bypassed.
  await page.addInitScript(()=>window.__auditAdmin=true);
  const report={id:'local-report',title:'A long layout report for the reading room and library panels',description:'A neutral synthetic report. '.repeat(30),status:'new',submitter_label:'Demo Reader',created_at:'2026-10-01T12:00:00Z',app_version:'2.3.2',page_path:'/',device_info:'Synthetic phone',browser_info:'Local test',archived:false,admin_notes:''};
  await page.route('**/api/admin/feedback/**',route=>route.fulfill({json:new URL(route.request().url()).pathname.endsWith('/local-report')?{row:report}:{rows:[report],count:1}}));
  await page.goto(base+'/?uiAuditAdmin=1');await page.locator('.feedback-card').first().click();await measure('Admin feedback','.feedback-dialog');await page.locator('[aria-label="Close details"]').click();assert.ok(!errors.length);await context.close();console.log('UI consistency complete:',engine,theme,width,height);
 }
}finally{await writeFile(new URL(`${engine}-results.json`,output),JSON.stringify(results,null,2));if(!external){await writeFile(client,original);await writeFile(home,originalHome)}await browser?.close();server?.kill()}
const failures=[];
for(const r of results){
 if(r.name==='Grid cards'&&(!r.equalHeights||!r.equalWidths||r.cards.some(c=>!c.badges||!c.titleClear)))failures.push(r);
 if(r.name==='Runtime'&&(r.errors.length||r.overflow||r.locked||r.path!=='/'))failures.push(r);
 if(r.panelWidth&&r.name!=='Sign In'&&(r.left<7||r.right>r.viewport.width-7||r.top<7||r.bottom>r.viewport.height-7||r.overflowX||r.controlLeaks.length))failures.push(r);
}
assert.deepEqual(failures,[],JSON.stringify(failures));
const panelNames=['Book Detail','Book Editor','Add Book','Reading room','Friends','Friend library','Share books','Share review','Inbox selection','Profile','Avatar settings','Change Email','Change Password','Feedback','Quick Edit','Admin feedback'];
for(const r of results.filter(r=>panelNames.includes(r.name))){const socialNames=['Reading room','Friends','Friend library','Share books','Share review','Inbox selection'];const peers=results.filter(p=>p.theme===r.theme&&p.width===r.width&&panelNames.includes(p.name)&&(r.width<=600||socialNames.includes(p.name)===socialNames.includes(r.name))); assert.ok(peers.every(p=>Math.abs(p.panelWidth-r.panelWidth)<1),'All app panels share their width');if(r.width<=600)assert.ok(peers.every(p=>Math.abs(p.panelHeight-r.panelHeight)<1),'All phone panels share their frame')}
console.log(`UI consistency passed: ${results.length} measurements in ${engine}.`);