import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { authenticateUsername, authenticateUsernameRequest, AuthUnavailableError, genericAuthError } from '../lib/server/username-auth.js';
import { normalizeOpenLibraryEdition } from '../lib/book-search/providers/open-library.js';
import { toClientCandidate } from '../lib/book-search/candidates.js';
import { selectedBookMetadata } from '../lib/book-search/field-adapters.js';
import { demoCommunity, demoRatingSummary } from '../lib/community/demo.js';

test('Suç ve Ceza Cyrillic author survives provider deduplication and both field selection contracts', () => {
 const work = { key:'/works/OL24252290W',title:'Suç ve Ceza',author_name:['Фёдор Михайлович Достоевский'] };
 const edition={title:'Suç ve Ceza',key:'/books/OL123M',publisher:['Publisher'],publish_date:['2020'],language:['tur'],isbn:['9780140449136'],cover_i:123};
 const result=toClientCandidate(normalizeOpenLibraryEdition(work,edition,{intent:null},0));
 const selected=selectedBookMetadata(result);
 assert.equal(selected.author,work.author_name[0]);assert.equal(selected.title,'Suç ve Ceza');assert.equal(selected.publisher,'Publisher');assert.ok(selected.isbn);assert.ok(selected.cover_url);assert.equal(selected.language,'tr');assert.equal(selected.publication_year,'2020');
});
test('community demo averages are deterministic, bounded and ratings replace one ephemeral vote',()=>{
 const a=demoCommunity('isbn13:9780140328721'),b=demoCommunity('isbn13:9780140449136');
 assert.deepEqual(a,demoCommunity('isbn13:9780140328721'));assert.notDeepEqual(a.summary,b.summary);assert.ok(a.summary.average>=2.8&&a.summary.average<=4.9);assert.ok(a.summary.count>=5&&a.summary.count<=350);assert.equal(a.comments.length,4);
 const changed=demoRatingSummary(a.summary,3.5);assert.equal(changed.count,a.summary.count+1);assert.notEqual(changed.average,a.summary.average);assert.equal(demoRatingSummary(a.summary,4).count,changed.count);assert.equal(demoCommunity('isbn13:9780140328721').myRating,null);
});
test('real Supabase JS username path performs normalized RPC → auth identity → password token exchange over HTTP',async()=>{
 const originals=Object.fromEntries(['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_SECRET_KEY'].map(key=>[key,process.env[key]]));
 const calls=[];const id='00000000-0000-4000-8000-000000000001';
 const server=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;const input=body?JSON.parse(body):{};calls.push({path:req.url,input});res.setHeader('content-type','application/json');
 if(req.url==='/rest/v1/rpc/resolve_username_user_id')return res.end(JSON.stringify(input.input_username==='reader'?id:null));
 if(req.url===`/auth/v1/admin/users/${id}`)return res.end(JSON.stringify({id,email:'isolated@example.test'}));
 if(req.url==='/auth/v1/token?grant_type=password') {if(input.password!=='correct'){res.statusCode=400;return res.end(JSON.stringify({code:'invalid_credentials',msg:'Invalid login credentials'}));}return res.end(JSON.stringify({access_token:'isolated-token',refresh_token:'isolated-refresh',expires_in:3600,token_type:'bearer',user:{id,email:'isolated@example.test'}}));}
 res.statusCode=503;res.end('{}');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try {process.env.NEXT_PUBLIC_SUPABASE_URL=`http://127.0.0.1:${server.address().port}`;process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='isolated-public';process.env.SUPABASE_SERVICE_ROLE_KEY='isolated-secret';delete process.env.SUPABASE_SECRET_KEY;
 const session=await authenticateUsername('  ReAdEr  ','correct');assert.equal(session.access_token,'isolated-token');assert.deepEqual(calls.map(c=>c.path),['/rest/v1/rpc/resolve_username_user_id',`/auth/v1/admin/users/${id}`,'/auth/v1/token?grant_type=password']);assert.equal(calls[0].input.input_username,'reader');assert.equal(await authenticateUsername('reader','wrong'),null);assert.equal(await authenticateUsername('missing','correct'),null);assert.equal(await authenticateUsername('reader',''),null);
 const valid=await authenticateUsernameRequest({username:' ReAdEr ',password:'correct'});assert.equal(valid.status,200);assert.equal(valid.body.session.access_token,'isolated-token');
 const wrong=await authenticateUsernameRequest({username:'reader',password:'wrong'});assert.deepEqual(wrong,{status:401,body:{error:genericAuthError}});
 const unknown=await authenticateUsernameRequest({username:'unknown',password:'correct'});assert.deepEqual(unknown,{status:401,body:{error:genericAuthError}});
 delete process.env.SUPABASE_SERVICE_ROLE_KEY;await assert.rejects(authenticateUsername('reader','correct'),AuthUnavailableError);
 const unavailable=await authenticateUsernameRequest({username:'reader',password:'correct'});assert.equal(unavailable.status,503);assert.equal(unavailable.body.error,"Couldn't sign you in right now. Please try again.");
 } finally {for(const[key,value]of Object.entries(originals)){if(value===undefined)delete process.env[key];else process.env[key]=value;}await new Promise(resolve=>server.close(resolve));}
});
