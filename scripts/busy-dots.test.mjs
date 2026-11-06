import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../app/app-consistency.css', import.meta.url), 'utf8');

test('busy dots hop the same way everywhere, reduced motion included', () => {
  assert.match(css, /\.busy-dots-row i \{[^}]*animation: busy-dot /);
  assert.doesNotMatch(css, /busy-dot-fade/);
});
