import test from 'node:test';
import assert from 'node:assert/strict';
import {handleSocialImage,validSocialStoragePath} from '../lib/social/image.js';
const reader='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222';
const environment={NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'};
const request=extra=>new Request(`http://localhost/api/social/image?kind=avatar&target=${owner}${extra||''}`);
const descriptor={ownerId:owner,bucket:'avatars',path:owner+'/avatar.webp',revision:'not-an-auth-token'};
// Hosted Preview is an explicit opt-in (see social-gate.test.mjs); Production never is.
test('social images are disabled without the flag and on unconfigured hosts before session or admin work',async()=>{
 let calls=0;for(const env of [{...environment,VERCEL_ENV:'production',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'false'},{...environment,NODE_ENV:'production'},{...environment,NEXT_PUBLIC_SUPABASE_URL:'https://project.supabase.co'}]){const result=await handleSocialImage(request(),{environment:env,session:async()=>{calls++},admin:async()=>{calls++}});assert.equal(result.status,503);}assert.equal(calls,0);
 const result=await handleSocialImage(request(),{environment,session:async()=>({user:null}),admin:async()=>{calls++}});assert.equal(result.status,401);assert.equal(calls,0);
});
test('image proxy binds access to the validated session and returns only private raster bytes',async()=>{
 const calls=[],bytes=new Uint8Array([1,2,3]);
 const admin=()=>({
  rpc:async(name,args)=>{calls.push({name,args});return{data:descriptor};},
  storage:{from(bucket){return{async download(path){calls.push({bucket,path});return{data:new Blob([bytes],{type:'image/webp'})};}};}}
 });
 const response=await handleSocialImage(request('&reader_id='+owner+'&path=other-user/file.png'),{environment,session:async()=>({user:{id:reader}}),admin});
 assert.equal(response.status,200);assert.deepEqual(calls[0],{name:'social_asset',args:{reader_id:reader,kind:'avatar',target_id:owner,book_id:null,item_position:null}});assert.deepEqual(calls[1],{bucket:'avatars',path:descriptor.path});assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');assert.equal(response.headers.get('Cross-Origin-Resource-Policy'),'same-origin');assert.equal(response.headers.get('Location'),null);
});
test('denied or malformed asset descriptors never reach Storage or external fetch',async()=>{
 let downloads=0;const client={rpc:async()=>({error:{code:'42501',message:'private server data'}}),storage:{from:()=>({download:async()=>{downloads++}})}};
 let response=await handleSocialImage(request(),{environment,session:async()=>({user:{id:reader}}),admin:()=>client,externalCover:()=>{downloads++}});assert.equal(response.status,403);assert.doesNotMatch(await response.text(),/private server data/);
 for(const path of [reader+'/other.webp',owner+'/../other.webp',owner+'/%2e%2e/file.webp',owner+'/nested\\file.webp',owner+'/file.webp?token=private',owner+'//file.webp']){
  const bad={...descriptor,path};assert.equal(validSocialStoragePath(bad),false);client.rpc=async()=>({data:bad});response=await handleSocialImage(request(),{environment,session:async()=>({user:{id:reader}}),admin:()=>client});assert.equal(response.status,404);
 }assert.equal(downloads,0);
});
test('image proxy rejects unsupported or oversized data and redacts service errors',async()=>{
 const client={rpc:async()=>({data:descriptor}),storage:{from(){return{download:async()=>({data:new Blob(['<html>private</html>'],{type:'text/html'})})};}}};
 let response=await handleSocialImage(request(),{environment,session:async()=>({user:{id:reader}}),admin:()=>client});assert.equal(response.status,404);assert.doesNotMatch(await response.text(),/html/);
 client.storage.from=()=>({download:async()=>({data:new Blob([new Uint8Array(1024*1024+1)],{type:'image/webp'})})});response=await handleSocialImage(request(),{environment,session:async()=>({user:{id:reader}}),admin:()=>client});assert.equal(response.status,404);
 response=await handleSocialImage(request(),{environment,session:async()=>{throw Error('service key must not leak')},admin:()=>client});assert.equal(response.status,503);assert.doesNotMatch(await response.text(),/service key/);
});

test('authorized private shared covers are decoded and bounded before reaching the phone',async()=>{
 const sharp=(await import('sharp')).default;
 const {optimizeImportedCover}=await import('../lib/server/optimize-cover.js');
 const original=await sharp({create:{width:1800,height:2800,channels:3,background:'#786755'}}).png().toBuffer();
 let downloaded=0;
 const client={rpc:async()=>({data:{...descriptor,bucket:'book-covers',path:owner+'/cover.png'}}),storage:{from:()=>({download:async()=>{downloaded++;return{data:new Blob([original],{type:'image/png'})};}})}};
 const sharedRequest=new Request(`http://localhost/api/social/image?kind=share&target=${owner}&position=1`);
 const options={environment,session:async()=>({user:{id:reader}}),admin:()=>client,optimizeCover:optimizeImportedCover};
 const response=await handleSocialImage(sharedRequest,options);
 assert.equal(response.status,200);assert.equal(downloaded,1);assert.equal(response.headers.get('Content-Type'),'image/webp');
 const bytes=Buffer.from(await response.arrayBuffer()),metadata=await sharp(bytes).metadata();
 assert.equal(metadata.width,900);assert.equal(metadata.height,1400);assert.ok(bytes.length<original.length);
 assert.equal(Number(response.headers.get('Content-Length')),bytes.length);assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 client.storage.from=()=>({download:async()=>({data:new Blob(['invalid raster bytes'],{type:'image/png'})})});
 const invalid=await handleSocialImage(sharedRequest,options);assert.equal(invalid.status,503);assert.doesNotMatch(await invalid.text(),/invalid raster|sharp|decode/i);
});
