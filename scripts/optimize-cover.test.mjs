import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { optimizeImportedCover } from '../lib/server/optimize-cover.js';

test('large imported covers are bounded and compressed without stretching', async()=>{
 const body=await sharp({create:{width:1800,height:2800,channels:3,background:'#786755'}}).png().toBuffer();
 const optimized=await optimizeImportedCover({body,contentType:'image/png',extension:'png',sourceUrl:'https://covers.openlibrary.org/example'});
 const metadata=await sharp(optimized.body).metadata();
 assert.equal(metadata.width,900);assert.equal(metadata.height,1400);assert.equal(metadata.format,'webp');assert.ok(optimized.body.length<body.length);assert.equal(optimized.sourceUrl,'https://covers.openlibrary.org/example');
});
test('small imported covers are never enlarged and invalid bytes cannot be uploaded', async()=>{
 const body=await sharp({create:{width:60,height:90,channels:3,background:'#786755'}}).webp({quality:40}).toBuffer();
 const input={body,contentType:'image/webp',extension:'webp'};const output=await optimizeImportedCover(input);
 const metadata=await sharp(output.body).metadata();assert.equal(metadata.width,60);assert.equal(metadata.height,90);assert.ok(output.body.length<=body.length);
 await assert.rejects(optimizeImportedCover({body:Buffer.from('not an image')}));
});
