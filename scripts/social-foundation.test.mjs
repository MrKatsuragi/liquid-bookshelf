import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {handleSocialRequest} from '../lib/social/backend.js';
const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222',eve='33333333-3333-4333-8333-333333333333';
test('real PostgreSQL friendship transactions enforce ownership, uniqueness and private identities',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,public to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;
 create table profiles(user_id uuid primary key references auth.users(id),username text,profile_avatar_id text,email text);
 insert into auth.users values('${alice}'),('${bob}'),('${eve}');insert into profiles values('${alice}','Alice','female-1','secret@example.test'),('${bob}','Bookworm','male-1','private@example.test'),('${eve}','Eve','female-2','hidden@example.test');
 create table public.books(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),title text,author text,is_read boolean,status text,isbn text,publisher text,language text,publication_year text,media_type text,series text,issue_number text,created_at timestamptz default now());
 alter table public.books enable row level security;grant select,insert,update,delete on public.books to authenticated;create policy books_own on books for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
 alter table profiles enable row level security;grant select on profiles to authenticated;create policy profiles_own on profiles for select to authenticated using(user_id=auth.uid());`);
 await db.exec(readFileSync(new URL('../supabase/migrations/20261001055618_social_foundation.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../supabase/migrations/20261001061136_book_sharing_foundation.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../supabase/migrations/20261001064135_social_safe_identities.sql',import.meta.url),'utf8'));
 const as=uid=>db.exec(`reset role;select set_config('request.jwt.claim.sub','${uid}',false);set role authenticated;`);
 await as(alice);
 const identities=(await db.query(`select * from social_search_users('bOo')`)).rows;assert.deepEqual(identities,[{user_id:bob,username:'Bookworm',profile_avatar_id:'male-1'}]);
 assert.equal((await db.query(`select * from profiles where user_id='${bob}'`)).rows.length,0);
 assert.equal((await db.query(`select * from social_search_users('private@example.test')`)).rows.length,0);
 await assert.rejects(db.query(`select social_friendship_action('request','${alice}')`),/Invalid recipient/);
 const request=(await db.query(`select social_friendship_action('request','${bob}') as id`)).rows[0].id;
 assert.equal((await db.query(`select social_friendship_action('request','${bob}') as id`)).rows[0].id,request);
 assert.deepEqual((await db.query('select * from social_identities($1::uuid[])',[[bob,eve]])).rows,[{user_id:bob,username:'Bookworm',profile_avatar_id:'male-1'}]);
 await assert.rejects(db.query('select * from social_identities($1::uuid[])',[Array(101).fill(bob)]),/Invalid identities/);
 await assert.rejects(db.query(`select social_friendship_action('accept','${request}')`),/Action denied/);
 await assert.rejects(db.exec(`update friendships set status='accepted',accepted_at=now()`),/permission denied/);
 await as(eve);assert.equal((await db.query('select * from friendships')).rows.length,0);await assert.rejects(db.query(`select social_friendship_action('accept','${request}')`),/unavailable/);
 await as(bob);assert.equal((await db.query(`select social_friendship_action('request','${alice}') as id`)).rows[0].id,request);
 await db.query(`select social_friendship_action('accept','${request}')`);assert.equal((await db.query('select status from friendships')).rows[0].status,'accepted');
 await db.query(`select social_friendship_action('accept','${request}')`);
 await db.exec(`insert into books(user_id,title,author,is_read,status)values('${bob}','Private shelf','Reader',false,'owned');insert into social_preferences(user_id,library_visible)values('${bob}',true)`);
 await assert.rejects(db.exec(`update social_preferences set user_id='${alice}'`),/row-level/);
 await as(alice);assert.equal((await db.query('select * from social_preferences')).rows.length,0);
 const source=(await db.query(`insert into books(user_id,title,author,is_read,status,isbn)values('${alice}','Matilda','Roald Dahl',false,'owned','9780140328721')returning id`)).rows[0].id;
 await assert.rejects(db.query(`select social_send_share('${eve}',array['${source}'::uuid],'No friendship')`),/unavailable/);
 await assert.rejects(db.query(`select social_send_share('${bob}',array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid],'Not my book')`),/unavailable/);
 await assert.rejects(db.query(`select social_send_share('${bob}',array['${source}'::uuid],repeat('x',401))`),/Invalid share/);
 const share=(await db.query(`select social_send_share('${bob}',array['${source}'::uuid],'Thought you would like this') as id`)).rows[0].id;
 const snapshot=(await db.query(`select book from book_share_items where share_id='${share}'`)).rows[0].book;assert.equal(snapshot.title,'Matilda');assert.equal('user_id' in snapshot,false);assert.equal('cover_path' in snapshot,false);assert.equal('lent_to' in snapshot,false);
 await assert.rejects(db.query(`select social_ignore_share('${share}')`),/unavailable/);await as(eve);assert.equal((await db.query('select * from book_shares')).rows.length,0);assert.equal((await db.query('select * from book_share_items')).rows.length,0);
 await as(bob);assert.equal((await db.query('select message from book_shares')).rows[0].message,'Thought you would like this');await db.query(`select social_ignore_share('${share}')`);await db.query(`select social_ignore_share('${share}')`);assert.equal((await db.query('select status from book_shares')).rows[0].status,'ignored');await as(alice);
 assert.equal((await db.query(`select * from social_friend_library('${bob}')`)).rows.length,1);
 assert.equal((await db.query(`select * from books where user_id='${bob}'`)).rows.length,0);
 await db.exec(`update books set title='Attacked' where user_id='${bob}';delete from books where user_id='${bob}'`);
 await as(bob);await db.exec(`update social_preferences set library_visible=false`);await as(alice);await assert.rejects(db.query(`select * from social_friend_library('${bob}')`),/unavailable/);
 await db.query(`select social_friendship_action('remove','${request}')`);assert.equal((await db.query('select * from friendships')).rows.length,0);
 await assert.rejects(db.exec('select * from social_private.request_limits'),/permission denied/);
 await db.exec('reset role;set role anon;');await assert.rejects(db.exec('select * from friendships'),/permission denied/);await assert.rejects(db.query(`select social_search_users('Book')`),/permission denied/);
 }finally{await db.close();}
});
// Hosted Preview is an explicit opt-in (see social-gate.test.mjs); Production never is.
test('live social endpoint is disabled before authentication/database work without its flag or a known environment',async()=>{
 let calls=0;for(const env of [{NODE_ENV:'production',VERCEL_ENV:'production',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'false'},{NODE_ENV:'production',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true'},{NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true'}]){
 const result=await handleSocialRequest(new Request('https://liquidbookshelf.com/api/social'),{environment:env,session:async()=>{calls++;}});assert.equal(result.status,503);
 }assert.equal(calls,0);
});
test('local social endpoint rejects cross-origin writes and anonymous requests',async()=>{
 const environment={NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'};
 const result=await handleSocialRequest(new Request('http://localhost/api/social',{method:'POST',headers:{origin:'https://other.test'},body:'{}'}),{environment,session:async()=>{throw Error('Must not authenticate cross-origin')}});assert.equal(result.status,403);
 const anonymous=await handleSocialRequest(new Request('http://localhost/api/social'),{environment,session:async()=>({user:null})});assert.equal(anonymous.status,401);
});

test('local social gate cannot use the existing hosted Production Supabase configuration',async()=>{
 let calls=0;const result=await handleSocialRequest(new Request('http://localhost/api/social'),{environment:{NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://project.supabase.co'},session:async()=>{calls++;}});assert.equal(result.status,503);assert.equal(calls,0);
});

test('social username responses are narrowly projected and mutations discard actor spoofing',async()=>{
 const environment={NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'};
 const calls=[];const client={rpc:async(name,args)=>{calls.push({name,args});return{data:name==='social_search_readers'?[{user_id:bob,username:'Bookworm',profile_avatar_id:'male-1',email:'must-not-leak',private_notes:'private'}]:'saved',error:null};}};
 const session=async()=>({client,user:{id:alice}});
 const search=await handleSocialRequest(new Request('http://localhost/api/social?q=Book'),{environment,session});assert.deepEqual(await search.json(),{users:[{id:bob,username:'Bookworm',avatarId:'male-1'}],friendships:[]});
 const send=await handleSocialRequest(new Request('http://localhost/api/social',{method:'POST',headers:{origin:'http://localhost'},body:JSON.stringify({action:'send-share',idempotencyKey:alice,recipientId:bob,bookIds:[alice,alice],message:'A note',senderId:eve,book:{title:'Spoof'}})}),{environment,session});assert.equal(send.status,200);assert.deepEqual(calls.at(-1),{name:'social_send_share',args:{recipient_id:bob,book_ids:[alice],note:'A note',idempotency_key:alice}});
 const bad=await handleSocialRequest(new Request('http://localhost/api/social',{method:'POST',headers:{origin:'http://localhost'},body:JSON.stringify({action:'send-share',idempotencyKey:alice,recipientId:bob,bookIds:[alice],message:'x'.repeat(401)})}),{environment,session});assert.equal(bad.status,400);assert.equal(calls.length,3);
});

test('social session infrastructure failures return private JSON without leaking errors',async()=>{
 const result=await handleSocialRequest(new Request('http://localhost/api/social'),{environment:{NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'},session:async()=>{throw Error('private server diagnostic')}});
 assert.equal(result.status,503);assert.equal(result.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(await result.json(),{error:'Social backend is awaiting setup.'});
});

test('Send requires an idempotency key and permits a full multilingual twenty-book note within its bounded body',async()=>{
 const environment={NODE_ENV:'development',LIQUID_BOOKSHELF_SOCIAL_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'},calls=[];
 const session=async()=>({user:{id:alice},client:{rpc:async(name,args)=>{calls.push({name,args});return{data:'saved',error:null}}}});
 const post=body=>handleSocialRequest(new Request('http://localhost/api/social',{method:'POST',headers:{origin:'http://localhost'},body:JSON.stringify(body)}),{environment,session});
 const body={action:'send-share',recipientId:bob,bookIds:Array(20).fill(alice),message:'漢'.repeat(400)};
 assert.equal((await post(body)).status,400);assert.equal(calls.length,0);
 assert.equal((await post({...body,idempotencyKey:eve})).status,200);assert.equal(calls[0].args.note.length,400);assert.equal(calls[0].args.idempotency_key,eve);
 assert.equal((await post({...body,idempotencyKey:eve,padding:'x'.repeat(4096)})).status,400);assert.equal(calls.length,1);
});
