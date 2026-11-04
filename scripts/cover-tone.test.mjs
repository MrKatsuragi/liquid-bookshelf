import test from 'node:test';
import assert from 'node:assert/strict';
import { toneFromPixels } from '../lib/ui/cover-tone.js';

const pixels = (...rgba) => Uint8ClampedArray.from(rgba.flat());

test('spine tone is the average of opaque pixels', () => {
  const tone = toneFromPixels(pixels([200, 0, 200, 255], [100, 0, 100, 255], [0, 255, 0, 0]));
  assert.equal(tone.color, 'rgb(150,0,150)');
});

test('bright covers get dark spine text and dark covers get light text', () => {
  assert.equal(toneFromPixels(pixels([240, 230, 200, 255])).text, '#161616');
  assert.equal(toneFromPixels(pixels([255, 230, 0, 255])).text, '#161616');
  assert.equal(toneFromPixels(pixels([40, 30, 90, 255])).text, '#f7f3ea');
  assert.equal(toneFromPixels(pixels([120, 40, 150, 255])).text, '#f7f3ea');
});

test('a fully transparent image gives no tone', () => {
  assert.equal(toneFromPixels(pixels([10, 10, 10, 0])), null);
});

test('mid-grey and pale spines get dark text, the higher-contrast choice', () => {
  assert.equal(toneFromPixels(pixels([160, 160, 160, 255])).text, '#161616');
  assert.equal(toneFromPixels(pixels([120, 120, 120, 255])).text, '#161616');
  assert.equal(toneFromPixels(pixels([90, 90, 90, 255])).text, '#f7f3ea');
});
