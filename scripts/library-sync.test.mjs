import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchLibraryDelta } from '../lib/cache/library-sync.js';

test('450 changed books use three concurrent requests then two; each id is fetched once', async () => {
 const ids=Array.from({length:450},(_,i)=>String(i));let active=0,maximum=0;const gates=[],batches=[];
 const job=fetchLibraryDelta(ids, batch=>{batches.push(batch);active++;maximum=Math.max(maximum,active);return new Promise(resolve=>gates.push(()=>{active--;resolve(batch.map(id=>({id})))}));},()=>true);
 assert.equal(active,3);assert.equal(batches.length,3);
 for(const release of gates.splice(0))release();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(active,2);for(const release of gates.splice(0))release();
 assert.deepEqual((await job).map(row=>row.id),ids);assert.equal(maximum,3);assert.equal(batches.length,5);
});
test('an account switch stops remaining batches and discards in-flight rows', async () => {
 let current=true,release;let calls=0;
 const job=fetchLibraryDelta(['a','b','c','d'],async ids=>{calls++;await new Promise(resolve=>release=resolve);return ids;},()=>current,{batchSize:2,concurrency:1});
 current=false;release();assert.deepEqual(await job,[]);assert.equal(calls,1);
});
test('empty warm-cache delta makes zero requests and errors are not swallowed',async()=>{
 let calls=0;assert.deepEqual(await fetchLibraryDelta([],()=>{calls++;},()=>true),[]);assert.equal(calls,0);
 await assert.rejects(fetchLibraryDelta(['a'],async()=>{throw Error('network failure')},()=>true),/network failure/);
});
test('duplicate IDs are never fetched twice',async()=>assert.deepEqual(await fetchLibraryDelta(['a','a','b'],async ids=>ids,()=>true),['a','b']));
