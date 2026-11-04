import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveSocial} from '../lib/social/live.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const reply=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
const friend={id:'friend',username:'Bookworm',avatarId:'male-1'};
const dashboard={users:[friend],friendships:[{id:'relationship',requester_user_id:'owner',recipient_user_id:'friend',status:'accepted'}],libraryVisible:true};
const inbox={users:[friend],recommendations:[{id:'share',sender_user_id:'friend',message:'A note',book_share_items:[{position:1,book:{title:'Matilda',isbn:'9780140328721'}}]}]};
test('live social loads safe identities, preserves share context and adds only returned books without hydration',async()=>{
 const calls=[],added=[];const controller=createLiveSocial({onBooksAdded:(books,owner)=>added.push({books,owner}),fetcher:async(url,options)=>{calls.push({url,options});const body=options.body?JSON.parse(options.body):null;return reply(body?{result:{added:[{id:'accepted',user_id:'owner',title:'Matilda',status:'suggested',is_read:false,recommendation_source:'friend'}],duplicates:0}}:url.includes('view=inbox')?inbox:dashboard);}});
 controller.setAccount('owner',true);await tick();assert.deepEqual(controller.getSnapshot().friends,['friend']);assert.equal(controller.getSnapshot().inbox[0].books[0].sharePosition,1);
 controller.open({kind:'pick-book',friendId:'friend'});await controller.act({type:'accept-books',id:'share',bookIds:['share:1']});
 assert.deepEqual(JSON.parse(calls.at(-1).options.body),{action:'accept-share',targetId:'share',positions:[1]});assert.equal(added.length,1);assert.equal(added[0].owner,'owner');assert.deepEqual(added[0].books[0].tags,[]);assert.deepEqual(added[0].books[0].categories,[]);assert.equal(controller.getSnapshot().inbox.length,0);assert.equal(controller.getSnapshot().panel.friendId,'friend');assert.equal(calls.length,3);
 controller.setAccount('',false);
});
test('switching accounts cancels requests and discards late data even if the transport ignores abort',async()=>{
 const pending=[],added=[];const controller=createLiveSocial({onBooksAdded:value=>added.push(value),fetcher:(url,options)=>new Promise(resolve=>pending.push({url,options,resolve}))});
 controller.setAccount('owner',true);assert.equal(pending.length,2);controller.setAccount('other',true);assert.ok(pending.slice(0,2).every(call=>call.options.signal.aborted));
 pending[0].resolve(reply(dashboard));pending[1].resolve(reply(inbox));await tick();assert.deepEqual(controller.getSnapshot().users,[]);assert.deepEqual(controller.getSnapshot().inbox,[]);assert.equal(controller.getSnapshot().ownerId,'other');
 controller.setAccount('',false);for(const item of pending.slice(2))item.resolve(reply({}));await tick();assert.equal(added.length,0);
});
test('a recommendation accepted for a previous account never patches the next account library',async()=>{
 let resolveMutation;const added=[];const controller=createLiveSocial({onBooksAdded:(...value)=>added.push(value),fetcher:async(url,options)=>options.body?new Promise(resolve=>{resolveMutation=resolve}):reply(url.includes('inbox')?inbox:dashboard)});
 controller.setAccount('owner',true);await tick();const action=controller.act({type:'accept',id:'share'});controller.setAccount('other',true);resolveMutation(reply({result:{added:[{id:'old-private-book'}]}}));await action;assert.equal(added.length,0);assert.equal(controller.getSnapshot().busy,false);controller.setAccount('',false);
});
test('live social serializes Send taps and preserves preselected book and friend in one request',async()=>{
 const sent=[];let finish;const controller=createLiveSocial({fetcher:async(url,options)=>{if(options.body){sent.push(JSON.parse(options.body));return new Promise(resolve=>finish=resolve)}return reply(url.includes('inbox')?inbox:dashboard)}});
 controller.setAccount('owner',true);await tick();controller.open({kind:'share',friendId:'friend',book:{id:'book'}});
 const first=controller.act({type:'share',friendId:'friend',sharedBooks:[{id:'book'}],message:'Thought of you'});await controller.act({type:'share',friendId:'friend',sharedBooks:[{id:'book'}],message:'Thought of you'});
 assert.match(sent[0].idempotencyKey,/^[a-f0-9-]{36}$/);assert.deepEqual(sent.map(({idempotencyKey,...body})=>body),[{action:'send-share',recipientId:'friend',bookIds:['book'],message:'Thought of you'}]);finish(reply({result:'share'}));await first;assert.equal(controller.getSnapshot().panel,null);assert.match(controller.getSnapshot().notice,/Bookworm/);controller.setAccount('',false);
});
test('read-only library reload discards stale pages and clears visible data after privacy denial',async()=>{
 const pending=[];const controller=createLiveSocial({fetcher:async(url)=>url.includes('library')?new Promise(resolve=>pending.push(resolve)):reply(url.includes('inbox')?inbox:dashboard)});
 controller.setAccount('owner',true);await tick();controller.open({kind:'library',friendId:'friend'});controller.open({kind:'library',friendId:'friend'});
 pending[1](reply({books:[{id:'new'}],next:{before:'2026-01-01T00:00:00Z',beforeId:'cursor'}}));await tick();pending[0](reply({books:[{id:'stale'}],next:null}));await tick();assert.deepEqual(controller.getSnapshot().library.books,[{id:'new'}]);
 const more=controller.loadLibrary();pending[2](new Response(JSON.stringify({error:'Action unavailable.'}),{status:403}));await more;assert.deepEqual(controller.getSnapshot().library.books,[]);assert.match(controller.getSnapshot().library.error,/private/);controller.setAccount('',false);
});

test('failed Send retains its key for the same intent and changes it only for new content or a new flow',async()=>{
 const sent=[];const controller=createLiveSocial({fetcher:async(url,options)=>{if(options.body){sent.push(JSON.parse(options.body));throw new TypeError('Connection lost after server processing');}return reply(url.includes('inbox')?inbox:dashboard);}});
 controller.setAccount('owner',true);await tick();controller.open({kind:'share',book:{id:'book'}});
 const action={type:'share',friendId:'friend',sharedBooks:[{id:'book'}],message:'Hello'};
 await controller.act(action);await controller.act(action);assert.equal(sent[0].idempotencyKey,sent[1].idempotencyKey);assert.equal(controller.getSnapshot().busy,false);assert.equal(controller.getSnapshot().panel.kind,'share');
 await controller.act({...action,message:'Changed'});assert.notEqual(sent[2].idempotencyKey,sent[1].idempotencyKey);
 controller.close();controller.open({kind:'share',book:{id:'book'}});await controller.act({...action,message:'Changed'});assert.notEqual(sent[3].idempotencyKey,sent[2].idempotencyKey);
 controller.setAccount('other',true);await tick();controller.open({kind:'share',book:{id:'book'}});await controller.act({...action,message:'Changed'});assert.notEqual(sent[4].idempotencyKey,sent[3].idempotencyKey);controller.setAccount('',false);
});

test('Inbox pages preserve total counts, merge without duplicates and prevent overlapping requests',async()=>{
 const first=Array.from({length:20},(_,i)=>({id:'share-'+i,sender_user_id:'friend',book_share_items:[]})),second=Array.from({length:20},(_,i)=>({id:'share-'+(i+20),sender_user_id:'friend',book_share_items:[]}));let pending,moreCalls=0;
 const cursor={before:'2026-01-01T00:00:00.123456Z',beforeId:'11111111-1111-4111-8111-111111111111'};
 const controller=createLiveSocial({fetcher:async(url)=>{if(url.includes('before=')){moreCalls++;return new Promise(resolve=>{pending=resolve;});}return reply(url.includes('inbox')?{recommendations:first,users:[friend],total:45,next:cursor}:dashboard);}});
 controller.setAccount('owner',true);await tick();assert.equal(controller.getSnapshot().inboxTotal,45);assert.equal(controller.getSnapshot().inbox.length,20);
 const page=controller.loadInbox();await controller.loadInbox();assert.equal(moreCalls,1);pending(reply({recommendations:second,users:[friend],next:cursor,total:null}));await page;assert.equal(controller.getSnapshot().inbox.length,40);assert.equal(controller.getSnapshot().inboxTotal,45);
 const last=controller.loadInbox();pending(reply({recommendations:second.slice(-1).concat(Array.from({length:5},(_,i)=>({id:'share-'+(i+40),sender_user_id:'friend',book_share_items:[]}))),users:[],total:null,next:null}));await last;assert.equal(controller.getSnapshot().inbox.length,45);assert.equal(controller.getSnapshot().inboxNext,null);controller.setAccount('',false);
});
test('friend pages retain earlier identities, skip duplicate relationships and do not overwrite privacy',async()=>{
 const cursor={before:'2026-01-01T00:00:00Z',beforeId:'11111111-1111-4111-8111-111111111111'};let finish;
 const controller=createLiveSocial({fetcher:async(url,options)=>{if(options.body)return reply({result:{friend_user_id:'friend',visible:false}});if(url.includes('before='))return new Promise(resolve=>finish=resolve);return reply(url.includes('inbox')?inbox:{...dashboard,next:cursor});}});
 controller.setAccount('owner',true);await tick();const page=controller.loadFriends();await controller.act({type:'privacy',id:'friend',value:false});finish(reply({friendships:[...dashboard.friendships,{id:'second',requester_user_id:'owner',recipient_user_id:'reader',status:'accepted'}],users:[{id:'reader',username:'Reader42'}],libraryShares:{reader:true},next:null}));await page;
 assert.deepEqual(controller.getSnapshot().friends,['friend','reader']);assert.equal(controller.getSnapshot().friendshipRows.length,2);assert.equal(controller.getSnapshot().users.length,2);assert.deepEqual(controller.getSnapshot().libraryShares,{friend:false,reader:true});controller.setAccount('',false);
});

test('username search hydrates an older relationship without requiring the user to load every friend page',async()=>{
 const older={id:'older',username:'OlderReader'};const controller=createLiveSocial({fetcher:async(url)=>reply(url.includes('q=')?{users:[older],friendships:[{id:'older-relationship',status:'accepted',requester_user_id:'older',recipient_user_id:'owner'}]}:url.includes('inbox')?inbox:dashboard)});
 controller.setAccount('owner',true);await tick();assert.equal(controller.getSnapshot().friends.includes('older'),false);controller.search('Older');await new Promise(resolve=>setTimeout(resolve,350));
 assert.equal(controller.getSnapshot().friends.includes('older'),true);assert.equal(controller.getSnapshot().relationships.older,'older-relationship');assert.equal(controller.getSnapshot().searchResults[0].username,'OlderReader');controller.setAccount('',false);
});

test('lost acceptance responses recover committed books on retry without library hydration',async()=>{
 let attempts=0;const received=[],calls=[];
 const book={id:'accepted',user_id:'owner',title:'Current edited title',status:'suggested',is_read:true,recommendation_source:'friend'};
 const controller=createLiveSocial({onBooksAdded:(books,owner)=>received.push({books,owner}),fetcher:async(url,options)=>{
  calls.push({url,body:options.body});if(options.body){attempts++;if(attempts===1)throw new TypeError('Response lost after commit');return reply({result:{added:[],recovered:[book],duplicates:0,alreadyProcessed:true}});}return reply(url.includes('inbox')?inbox:dashboard);
 }});
 controller.setAccount('owner',true);await tick();await controller.act({type:'accept',id:'share'});
 assert.equal(controller.getSnapshot().inbox.length,1);assert.equal(received.length,0);
 await controller.act({type:'accept',id:'share'});assert.equal(received.length,1);assert.equal(received[0].owner,'owner');assert.equal(received[0].books[0].title,'Current edited title');assert.equal(received[0].books[0].is_read,true);assert.deepEqual(received[0].books[0].tags,[]);assert.equal(controller.getSnapshot().inbox.length,0);assert.match(controller.getSnapshot().notice,/already accepted/);assert.equal(calls.length,4);assert.equal(calls.filter(call=>!call.body).length,2);controller.setAccount('',false);
});
