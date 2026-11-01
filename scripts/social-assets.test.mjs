import test from 'node:test';
import assert from 'node:assert/strict';
import {socialImageUrl,isSocialImageUrl,hydrateSocialImages} from '../lib/social/assets.js';
import {cacheableBook,bookImageIdentity} from '../lib/cache/private-library.js';
import {handleSocialRequest} from '../lib/social/backend.js';
const owner='11111111-1111-4111-8111-111111111111',friend='22222222-2222-4222-8222-222222222222',book='33333333-3333-4333-8333-333333333333',revision='a'.repeat(32);
test('social cache references contain typed IDs only and cannot carry credentials or private paths',()=>{
 for(const ref of [{kind:'avatar',target:friend},{kind:'library',target:friend,book},{kind:'share',target:owner,position:20},{kind:'accepted',target:book}])assert.ok(isSocialImageUrl(socialImageUrl(ref)));
 for(const value of ['https://other.test/api/social/image?kind=avatar&target='+friend,'//other.test/image','/api/social/image?kind=avatar&target='+friend+'&token=secret','/api/social/image?kind=share&target='+friend+'&position=21'])assert.equal(isSocialImageUrl(value),false);
 assert.equal(socialImageUrl({kind:'library',target:friend,book:'../file'}),'');
 const url=socialImageUrl({kind:'accepted',target:book}),value={id:book,recommendation_source:'friend',social_cover_url:url,social_cover_version:revision};
 assert.deepEqual(bookImageIdentity(value),{bucket:'social-images',path:url,version:revision});assert.equal(cacheableBook(value).social_cover_url,url);assert.equal('social_cover_url' in cacheableBook({...value,social_cover_url:'https://private.test/path?token=secret'}),false);
 assert.equal(bookImageIdentity({...value,cover_path:owner+'/own.webp'}).bucket,'book-covers');
 assert.deepEqual(bookImageIdentity({id:book,recommendation_source:'friend',updated_at:'accepted-version'}),{bucket:'social-images',path:url,version:'accepted-version'});
});
test('one bounded image-version request hydrates covers and related avatars without path exposure',async()=>{
 const users=[{id:friend,username:'Bookworm'}],library=[{id:book,title:'Read-only book'}],inbox=[{id:owner,book_share_items:[{position:1,book:{title:'Recommendation'}}]}],accepted=[{id:book}],calls=[];
 await hydrateSocialImages({rpc:async(name,{refs})=>{calls.push({name,refs});return{data:refs.map(ref=>({...ref,revision:ref.kind==='library'?null:revision}))};}},{users,library,friendId:friend,inbox,accepted});
 assert.equal(calls.length,1);assert.equal(calls[0].refs.length,4);assert.ok(isSocialImageUrl(users[0].avatarUrl));assert.equal(library[0].cover_url,undefined);assert.ok(isSocialImageUrl(inbox[0].book_share_items[0].book.cover_url));assert.ok(isSocialImageUrl(accepted[0].social_cover_url));assert.equal(accepted[0].cover_url,undefined);
});
test('optional cover enrichment cannot lose already committed accepted book rows',async()=>{
 const environment={NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'};
 const added={id:book,user_id:owner,title:'Accepted',recommendation_source:'friend'};
 const client={rpc:async name=>name==='social_accept_share'?{data:{added:[added]}}:{error:{code:'503',message:'private image infrastructure'}}};
 const response=await handleSocialRequest(new Request('http://localhost/api/social',{method:'POST',headers:{origin:'http://localhost'},body:JSON.stringify({action:'accept-share',targetId:friend})}),{environment,session:async()=>({client,user:{id:owner}})});
 assert.equal(response.status,200);assert.deepEqual((await response.json()).result.added,[added]);
});