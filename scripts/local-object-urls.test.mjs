import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalObjectUrl,revokeLocalObjectUrl} from '../lib/ui/local-object-urls.js';
test('closing temporary previews preserves borrowed cached image URLs',async()=>{
 const image=new Blob(['synthetic image'],{type:'image/png'}),cached=URL.createObjectURL(image),preview=createLocalObjectUrl(image);
 try{
  revokeLocalObjectUrl(cached);assert.equal(await (await fetch(cached)).text(),'synthetic image');
  assert.equal(await (await fetch(preview)).text(),'synthetic image');
  revokeLocalObjectUrl(preview);await assert.rejects(fetch(preview));
  revokeLocalObjectUrl(preview);assert.equal(await (await fetch(cached)).text(),'synthetic image');
 }finally{URL.revokeObjectURL(cached);revokeLocalObjectUrl(preview)}
});
