import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { keyboardInset, keyboardRevealDelta } from '../lib/ui/keyboard-reveal.js';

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

test('keyboard inset ignores browser chrome and rounds the keyboard height', () => {
  assert.equal(keyboardInset({ innerHeight: 664, viewportHeight: 664 }), 0);
  assert.equal(keyboardInset({ innerHeight: 664, viewportHeight: 610 }), 0);
  assert.equal(keyboardInset({ innerHeight: 664, viewportHeight: 363.6 }), 300);
});

test('the sign-in page keeps the focused field above the keyboard', () => {
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.match(app, /<section className="auth-welcome" ref=\{authWelcomeRef\}>/);
  assert.match(app, /keepFocusedFieldVisible\(authWelcomeRef\.current, '\.auth-field'\)/);
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.match(css, /\.auth-welcome \{[^}]*padding-bottom: var\(--keyboard-inset, 0px\)/);
});
