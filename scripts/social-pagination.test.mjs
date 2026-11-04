import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {createClient} from '@supabase/supabase-js';
import {handleSocialRequest} from '../lib/social/backend.js';
import {socialPageCursor,nextSocialPage} from '../lib/social/pagination.js';
const actor='11111111-1111-4111-8111-111111111111',sender='22222222-2222-4222-8222-222222222222';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
test('social cursors retain PostgreSQL microseconds and cover equal timestamps without gaps',async()=>{
 const db=new PGlite();try{
 await db.exec('create table pages(id uuid primary key,created_at timestamptz not null)');
 for(let i=1;i<=60;i++)await db.query('insert into pages values($1,$2)',[id(i),`2026-10-01T15:00:00.12345${Math.ceil(i/20)+3}Z`]);
 const seen=[];let cursor=null;
 do{const result=await db.query(`select id,to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as created_at from pages where $1::timestamptz is null or (pages.created_at,id)<($1::timestamptz,$2::uuid) order by pages.created_at desc,id desc limit 20`,[cursor?.before||null,cursor?.beforeId||null]);seen.push(...result.rows.map(row=>row.id));cursor=nextSocialPage(result.rows,20);if(cursor){const url=new URL('http://localhost/api/social');url.searchParams.set('before',cursor.before);url.searchParams.set('beforeId',cursor.beforeId);assert.deepEqual(socialPageCursor(url),cursor);}}while(cursor);
 assert.equal(seen.length,60);assert.equal(new Set(seen).size,60);assert.deepEqual(seen,Array.from({length:60},(_,i)=>id(60-i)));
 }finally{await db.close();}
 for(const query of ['before=x','before=0000-01-01T00:00:00Z&beforeId='+actor,'beforeId='+actor,'before=2026-02-30T12:00:00Z&beforeId='+actor,'before=2026-01-01T00:00:00Z&beforeId=x','before=2026-01-01T00:00:00Z%2Cstatus.eq.accepted&beforeId='+actor])assert.throws(()=>socialPageCursor(new URL('http://localhost/?'+query)),/Invalid page/);
});
test('actual Supabase SDK requests bounded tuple pages with recipient filtering and initial-only count',async()=>{
 const calls=[];const client=createClient('http://127.0.0.1:54321','synthetic-key',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(url,options)=>{const u=new URL(url);calls.push({url:u,headers:new Headers(options?.headers),body:options?.body});if(u.pathname.includes('/rpc/'))return Response.json([{user_id:sender,username:'Bookworm',profile_avatar_id:'male-1',email:'not-public'}]);if(u.pathname.endsWith('/social_preferences'))return Response.json({library_visible:false});const rows=Array.from({length:u.pathname.endsWith('/friendships')?40:20},(_,i)=>({id:id(100-i),sender_user_id:sender,requester_user_id:actor,recipient_user_id:sender,status:'accepted',created_at:'2026-10-01T15:00:00.123456Z',book_share_items:[]}));return new Response(JSON.stringify(rows),{headers:{'Content-Type':'application/json','Content-Range':`0-${rows.length-1}/45`}});}}});
 const environment={NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'},session=async()=>({client,user:{id:actor}});
 let response=await handleSocialRequest(new Request('http://localhost/api/social?view=inbox'),{environment,session});let body=await response.json();assert.equal(response.status,200);assert.equal(body.total,45);assert.equal(body.recommendations.length,20);assert.equal(body.next.before,'2026-10-01T15:00:00.123456Z');assert.deepEqual(body.users,[{id:sender,username:'Bookworm',avatarId:'male-1'}]);
 const first=calls.find(call=>call.url.pathname.endsWith('/book_shares'));assert.equal(first.url.searchParams.get('limit'),'20');assert.equal(first.url.searchParams.get('recipient_user_id'),'eq.'+actor);assert.equal(first.url.searchParams.get('status'),'eq.pending');assert.match(first.headers.get('prefer'),/count=exact/);
 const query=new URLSearchParams({view:'inbox',before:body.next.before,beforeId:body.next.beforeId});response=await handleSocialRequest(new Request('http://localhost/api/social?'+query),{environment,session});body=await response.json();assert.equal(body.total,null);
 const more=calls.filter(call=>call.url.pathname.endsWith('/book_shares')).at(-1);assert.equal(more.url.searchParams.get('or'),`(created_at.lt.2026-10-01T15:00:00.123456Z,and(created_at.eq.2026-10-01T15:00:00.123456Z,id.lt.${id(81)}))`);assert.doesNotMatch(more.headers.get('prefer')||'',/count=exact/);
 response=await handleSocialRequest(new Request('http://localhost/api/social'),{environment,session});body=await response.json();assert.equal(body.friendships.length,40);assert.ok(body.next);const friends=calls.find(call=>call.url.pathname.endsWith('/friendships'));assert.equal(friends.url.searchParams.get('limit'),'40');assert.equal(friends.url.searchParams.get('order'),'created_at.desc,id.desc');
 const preferenceReads=calls.filter(call=>call.url.pathname.endsWith('/social_preferences')).length;
 response=await handleSocialRequest(new Request('http://localhost/api/social?view=friends&before='+encodeURIComponent(body.next.before)+'&beforeId='+body.next.beforeId),{environment,session});assert.equal(response.status,200);assert.equal(calls.filter(call=>call.url.pathname.endsWith('/social_preferences')).length,preferenceReads+1,'each friends page reads the one-row fallback for per-friend sharing');
 const before=calls.length;response=await handleSocialRequest(new Request('http://localhost/api/social?view=inbox&before=x'),{environment,session});assert.equal(response.status,400);assert.equal(calls.length,before);
});
