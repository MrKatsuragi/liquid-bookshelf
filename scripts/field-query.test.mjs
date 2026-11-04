import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFieldQuery } from '../lib/book-search/field-query.js';

test('the whole typed phrase is scoped to the field', () => {
  assert.equal(buildFieldQuery('title', 'harry pot'), 'title:(harry (pot OR pot*))');
  assert.equal(buildFieldQuery('author', 'orhan pam'), 'author:(orhan (pam OR pam*))');
});

test('a 1–2 letter trailing fragment is dropped instead of wildcarded', () => {
  assert.equal(buildFieldQuery('title', 'suç ve c'), 'title:(suç ve)');
  assert.equal(buildFieldQuery('title', 'küçük pr'), 'title:(küçük)');
});

test('a single short word is searched as typed, punctuation is removed', () => {
  assert.equal(buildFieldQuery('title', 'it'), 'title:(it)');
  assert.equal(buildFieldQuery('title', "Polonya'da bir"), 'title:(Polonya da (bir OR bir*))');
  assert.equal(buildFieldQuery('title', '  '), '');
});

test('a finished last word still matches when the stemmed index has no prefix hit', () => {
  assert.equal(buildFieldQuery('title', 'Anayurt Oteli'), 'title:(Anayurt (Oteli OR Oteli*))');
});
