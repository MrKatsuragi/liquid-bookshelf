import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { keyboardRevealDelta } from '../lib/ui/keyboard-reveal.js';

test('suggestions hidden by the keyboard scroll up just enough', () => {
  assert.equal(keyboardRevealDelta({ inputTop: 300, listBottom: 620, visibleTop: 60, visibleBottom: 500 }), 128);
});

test('the input never scrolls under the sticky header', () => {
  assert.equal(keyboardRevealDelta({ inputTop: 120, listBottom: 900, visibleTop: 60, visibleBottom: 500 }), 52);
  assert.equal(keyboardRevealDelta({ inputTop: 50, listBottom: 900, visibleTop: 60, visibleBottom: 500 }), 0);
});

test('a list that already fits does not scroll', () => {
  assert.equal(keyboardRevealDelta({ inputTop: 200, listBottom: 400, visibleTop: 60, visibleBottom: 500 }), 0);
});

test('tapping a suggestion is not undone by the iOS blur', async () => {
  const source = await readFile(new URL('../components/book-field-search.js', import.meta.url), 'utf8');
  // iOS blurs with relatedTarget = null before the click; that blur must not close the list.
  assert.match(source, /closeOnBlur = event => \{ if \(event\.relatedTarget &&/);
  assert.match(source, /onMouseDown=\{event => event\.preventDefault\(\)\}/);
  assert.doesNotMatch(source, /onBlur=\{event =>/);
});
