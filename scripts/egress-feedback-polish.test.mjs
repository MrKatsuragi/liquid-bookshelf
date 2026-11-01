import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSignedUrlCache } from '../lib/ui/signed-url-cache.js';
import { isPassiveSameAccountAuthEvent } from '../lib/auth/session-events.js';
import { validateFeedbackFields } from '../lib/feedback/form-validation.js';
import { dictionaries } from '../lib/i18n.js';

test('private URLs deduplicate concurrent calls and reuse until near expiry', async () => {
  let clock=0, calls=0;
  const cache=createSignedUrlCache({now:()=>clock});
  const generate=async()=>{calls++;return 'private-url-'+calls};
  assert.deepEqual(await Promise.all([cache.resolve('user','covers','path',generate),cache.resolve('user','covers','path',generate)]),['private-url-1','private-url-1']);
  clock=3539999;
  assert.equal(await cache.resolve('user','covers','path',generate),'private-url-1');
  assert.equal(calls,1);
  clock=3540000;
  assert.equal(await cache.resolve('user','covers','path',generate),'private-url-2');
});
test('URL cache isolates accounts/buckets and retries failed resolutions', async () => {
  const cache=createSignedUrlCache();let calls=0;
  const generate=async()=>String(++calls);
  await cache.resolve('one','covers','path',generate);
  await cache.resolve('two','covers','path',generate);
  await cache.resolve('one','avatars','path',generate);
  assert.equal(calls,3);
  await assert.rejects(cache.resolve('one','covers','broken',async()=>{throw new Error('failed')}));
  assert.equal(await cache.resolve('one','covers','broken',generate),'4');
  assert.equal(await cache.resolve(null,'covers','path',generate),'');
});
test('sign-out invalidation prevents an old in-flight URL from repopulating cache', async () => {
  const cache=createSignedUrlCache();let finish;
  const pending=cache.resolve('user','covers','path',()=>new Promise(r=>{finish=r}));
  await Promise.resolve();cache.clear();finish('old');await pending;
  assert.equal(await cache.resolve('user','covers','path',async()=>'new'),'new');
});
test('same-account token refresh preserves hydration generation and does not request a reload', () => {
  const source=readFileSync(new URL('../components/bookshelf-app.js',import.meta.url),'utf8');
  const start=source.indexOf("supabase.auth.onAuthStateChange((event, incomingSession) => {")+"supabase.auth.onAuthStateChange((event, incomingSession) => {".length;
  const body=source.slice(start,source.indexOf('\n    });',start));
  let session, reloads=0, settlements=0;
  const queued=[], pendingSettles=new Set();
  const testWindow={setTimeout:fn=>{queued.push(fn);return queued.length}};
  const generation={current:5};
  const callback=new Function('currentUserIdRef','setSession','authGenerationRef','setAuthVersion','authRecoveryNoticeRef','settleIncomingSession','isPassiveSameAccountAuthEvent','window','pendingSettles','cancelled', 'return (event,incomingSession)=>{'+body+'}');
  const handle=callback({current:'same'},value=>{session=value},generation,()=>reloads++,{current:false},()=>settlements++,isPassiveSameAccountAuthEvent,testWindow,pendingSettles,false);
  const incoming={user:{id:'same'},access_token:'refreshed-test-token'};
  handle('TOKEN_REFRESHED',incoming);
  assert.equal(session,incoming);assert.equal(generation.current,5);assert.equal(reloads,0);assert.equal(settlements,0);
  handle('TOKEN_REFRESHED',{user:{id:'different'}});
  assert.equal(generation.current,6);assert.equal(reloads,1);assert.equal(settlements,0);
  assert.equal(queued.length,1);queued[0]();assert.equal(settlements,1);assert.equal(pendingSettles.size,0);
});
test('cover lazy-loading, view stability and auth listener cleanup remain intact', () => {
  const source=readFileSync(new URL('../components/bookshelf-app.js',import.meta.url),'utf8');
  assert.ok(source.includes("loading={priority ? 'eager' : 'lazy'}"));
  assert.ok(source.includes('listener.subscription.unsubscribe()'));
  assert.ok(source.includes('storageUrlCacheRef.current.clear()'));
  assert.ok(source.includes('storageUrlCacheRef.current.resolve(currentUserIdRef.current'));
  assert.ok(!source.includes('setInterval('));
});
test('feedback custom validation clears corrected fields and validates attachments', () => {
  const values=new FormData();values.set('title','aa');values.set('description','short');
  assert.deepEqual(Object.keys(validateFeedbackFields(values,true)),['title','description']);
  values.set('title','Test bug');values.set('description','Detailed description');
  assert.deepEqual(validateFeedbackFields(values,true),{});
  values.set('description','          ');
  assert.ok(validateFeedbackFields(values,true).description);
});
test('delete toast translations and feedback confirmation share the existing component', () => {
  assert.equal(dictionaries.en.bookDeleted,'Book removed from your shelf.');
  for(const language of ['en','tr','de']) assert.ok(dictionaries[language].bookDeleted);
  const source=readFileSync(new URL('../components/feedback-form.js',import.meta.url),'utf8');
  assert.ok(source.includes('<form noValidate'));
  assert.ok(source.includes('<ConfirmDialog topLayer'));
  assert.ok(source.includes('danger: true'));
  assert.ok(source.includes('aria-invalid='));
});
