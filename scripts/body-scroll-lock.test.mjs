import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal DOM: the lock only touches inline overflow on html and body.
globalThis.window = globalThis;
globalThis.document = { body: { style: { overflow: '', position: '' } }, documentElement: { style: { overflow: 'auto' } } };
const { lockBodyScroll } = await import('../lib/ui/body-scroll-lock.js');

test('nested locks hide overflow once and restore it after the last release', () => {
  const first = lockBodyScroll();
  const second = lockBodyScroll();
  assert.equal(document.body.style.overflow, 'hidden');
  assert.equal(document.documentElement.style.overflow, 'hidden');
  first();
  first(); // releasing twice is harmless
  assert.equal(document.documentElement.style.overflow, 'hidden');
  second();
  assert.equal(document.body.style.overflow, '');
  assert.equal(document.documentElement.style.overflow, 'auto');
});

test('the lock never pins the page with position: fixed (iPhone memory)', () => {
  const release = lockBodyScroll();
  assert.equal(document.body.style.position, '');
  release();
});
