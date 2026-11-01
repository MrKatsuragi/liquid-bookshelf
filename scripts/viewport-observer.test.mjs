import test from 'node:test';
import assert from 'node:assert/strict';
import {createViewportObserver} from '../lib/ui/viewport-observer.js';
test('many title cards share a viewport observer and cleanup releases every callback',()=>{
 const instances=[];
 class FakeObserver{constructor(callback,options){this.callback=callback;this.options=options;this.elements=new Set();this.disconnected=false;instances.push(this)}observe(e){this.elements.add(e)}unobserve(e){this.elements.delete(e)}disconnect(){this.disconnected=true}}
 const observe=createViewportObserver(FakeObserver),seen=[],elements=Array.from({length:400},()=>({}));
 const stops=elements.map((e,i)=>observe(e,v=>seen.push([i,v])));
 assert.equal(instances.length,1);assert.equal(instances[0].elements.size,400);
 instances[0].callback([{target:elements[0],isIntersecting:true},{target:elements[399],isIntersecting:false}]);assert.deepEqual(seen,[[0,true],[399,false]]);
 stops.forEach(stop=>stop());assert.equal(instances[0].elements.size,0);assert.equal(instances[0].disconnected,true);
 instances[0].callback([{target:elements[0],isIntersecting:true}]);assert.equal(seen.length,2);
 const stop=observe({},()=>{});assert.equal(instances.length,2);stop();
});
test('stale cleanup cannot remove a newer subscription for the same element',()=>{
 let observer;
 class FakeObserver{constructor(callback){this.callback=callback;this.removed=0;observer=this}observe(){}unobserve(){this.removed++}disconnect(){}}
 const observe=createViewportObserver(FakeObserver),element={},seen=[];
 const old=observe(element,()=>seen.push('old')),current=observe(element,()=>seen.push('current'));old();observer.callback([{target:element,isIntersecting:true}]);assert.deepEqual(seen,['current']);assert.equal(observer.removed,0);current();assert.equal(observer.removed,1);
});