// Dedicated actual IndexedDB/image-cache checks; source restored in finally.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
process.env.LIQUID_BOOKSHELF_HARNESS = '1'; // the shell layout steps aside for fixture pages
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {cacheBrowserDriver} from './cache-browser-driver.mjs';
const root=new URL('../',import.meta.url),page=new URL('app/(shell)/page.js',root),original=await readFile(page),output=new URL('.git/social-cache-browser/',root);
await mkdir(output,{recursive:true});
let server,browser,checks=0;
try{
 const base='http://localhost:3026';let occupied=false;try{await fetch(base);occupied=true}catch{}assert.equal(occupied,false,'Test port already occupied');
 await writeFile(page,`'use client';import {useEffect} from 'react';import {createPrivateLibraryCache} from '@/lib/cache/private-library';export default function Harness(){useEffect(()=>{window.__auth='owner-a';window.__calls=[];const native=window.fetch.bind(window);window.fetch=async(url,options)=>{if(!String(url).startsWith('/api/social/image?')&&!String(url).startsWith('https://public.example/'))return native(url,options);window.__calls.push({url:String(url),credentials:options?.credentials});return native('/liquid-bookshelf-icon.png')};window.__newCache=id=>{window.__cache?.dispose();window.__auth=id;window.__cache=createPrivateLibraryCache(id,()=>window.__auth===id);return true};window.__newCache('owner-a');return()=>window.__cache?.dispose()},[]);return <main>Social image cache verification</main>}`);
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','localhost','--port','3026'],{cwd:root,stdio:['ignore','pipe','pipe']});server.stdout.on('data',data=>process.stdout.write(data));server.stderr.on('data',data=>process.stderr.write(data));
 let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch(base)).ok}catch{}if(ready)break;await new Promise(resolve=>setTimeout(resolve,500));}assert.ok(ready);
 browser=await cacheBrowserDriver('social-cache',fileURLToPath(new URL('webkit',output)));const evaluate=async code=>{const result=await browser('eval',code);return result===undefined?undefined:JSON.parse(result.trim());};await browser('open',base);await browser('wait','--load','networkidle');
 await evaluate(`new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase('liquid-bookshelf-cache');r.onsuccess=()=>resolve(true);r.onerror=reject})`);
 const path='/api/social/image?kind=avatar&target=22222222-2222-4222-8222-222222222222';
 await evaluate(`window.__path=${JSON.stringify(path)};true`);
 let result=await evaluate(`(async()=>{const cache=window.__cache;const urls=await Promise.all([cache.resolveImage('social-images',window.__path,'v1',()=>window.__path),cache.resolveImage('social-images',window.__path,'v1',()=>window.__path)]);return{same:urls[0]===urls[1],blob:urls[0].startsWith('blob:'),calls:window.__calls,metrics:cache.metrics}})()`);
 assert.ok(result.same&&result.blob);assert.equal(result.calls.length,1);assert.equal(result.calls[0].credentials,'same-origin');assert.equal(result.metrics.signedUrlsGenerated,0);checks+=5;
 await evaluate(`window.__cache.resolveImage('social-images',window.__path,'v2',()=>window.__path)`);assert.equal(await evaluate('window.__calls.length'),2);checks++;
 await evaluate(`window.__cache.pruneImages([],undefined)`);await evaluate(`window.__newCache('owner-a')`);assert.ok((await evaluate(`window.__cache.resolveImage('social-images',window.__path,'v1',()=>window.__path)`)).startsWith('blob:'));assert.equal(await evaluate('window.__calls.length'),2);checks+=2;
 await evaluate(`window.__newCache('owner-b')`);await evaluate(`window.__cache.resolveImage('social-images',window.__path,'v1',()=>window.__path)`);assert.equal(await evaluate('window.__calls.length'),3);checks++;
 await evaluate(`window.__auth=null;true`);assert.equal(await evaluate(`window.__cache.resolveImage('social-images',window.__path,'v1',()=>window.__path)`),'');checks++;
 await evaluate(`window.__newCache('owner-a')`);await evaluate(`window.__cache.clearLibrary()`);await evaluate(`window.__cache.resolveImage('social-images',window.__path,'v1',()=>window.__path)`);assert.equal(await evaluate('window.__calls.length'),4);checks++;
 await evaluate(`window.__cache.resolveImage('external-covers','https://public.example/cover.png','v1',()=> 'https://public.example/cover.png')`);assert.equal(await evaluate('window.__calls.at(-1).credentials'),'omit');checks++;
 console.log(JSON.stringify({checks,engine:'WebKit',sameOriginCredentials:true,accountIsolation:true,persistentReuse:true,published:false}));
}catch(error){try{await browser?.('screenshot',fileURLToPath(new URL('failure.png',output)))}catch{}throw error;}finally{await writeFile(page,original);try{await browser?.('close')}catch{}server?.kill();}