import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { createKeepaliveHandler } from '../lib/server/supabase-keepalive.js';
const secret='synthetic-cron-secret-for-tests';
for (const header of [null,'','Bearer','Basic '+secret,'Bearer wrong','Bearer '+secret+' extra']) test('Rejects '+JSON.stringify(header), async()=>{
 let calls=0; const handler=createKeepaliveHandler(()=>{calls++;throw Error('must not run')},()=>secret);
 const r=await handler(new Request('http://localhost/',{headers:header?{authorization:header}:{}}));assert.equal(r.status,401);assert.equal(calls,0);assert.deepEqual(await r.json(),{ok:false});
});
test('Missing configuration fails closed',async()=>{const r=await createKeepaliveHandler(()=>{throw Error('must not run')},()=>undefined)(new Request('http://localhost/',{headers:{authorization:'Bearer '+secret}}));assert.equal(r.status,401)});
for(const rows of [[],[{id:'private-row-id'}]])test('SDK makes exactly one tiny request; rows='+rows.length,async()=>{
 const requests=[];const client=createClient('https://isolated.example.test','synthetic-service-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{requests.push({url:String(url),method:opts.method});return Response.json(rows)}}});
 const r=await createKeepaliveHandler(()=>client,()=>secret)(new Request('http://localhost/',{headers:{authorization:'Bearer '+secret}}));assert.equal(r.status,200);assert.equal(await r.text(),'{"ok":true}');assert.equal(requests.length,1);const u=new URL(requests[0].url);assert.equal(u.pathname,'/rest/v1/books');assert.deepEqual([...u.searchParams],[['select','id'],['limit','1']]);assert.equal(requests[0].method,'GET');
});
for(const failure of ['database','throw','missing'])test('Safe failure: '+failure,async()=>{const handler=createKeepaliveHandler(()=>failure==='missing'?null:{from:()=>({select:()=>({limit:async()=>{if(failure==='throw')throw Error(secret);return {error:{message:secret}}}})})},()=>secret);const r=await handler(new Request('http://localhost/',{headers:{authorization:'Bearer '+secret}}));assert.equal(r.status,503);assert.equal(await r.text(),'{"ok":false}');assert.equal(r.headers.get('cache-control'),'no-store')});
