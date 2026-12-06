import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_CHIPS, activeHomeChip, homeRows } from '../lib/home-rows.js';

test('home chips map to the existing read and ownership filters', () => {
  assert.deepEqual(HOME_CHIPS.map(([id]) => id), ['all', 'unread', 'read', 'lent', 'borrowed']);
  assert.equal(activeHomeChip('all', 'all'), 'all');
  assert.equal(activeHomeChip('unread', 'all'), 'unread');
  assert.equal(activeHomeChip('all', 'lent'), 'lent');
  assert.equal(activeHomeChip('read', 'lent'), '', 'a mix of filters lights no chip');
  assert.equal(activeHomeChip('all', 'owned'), '');
});

test('home rows: newest first, suggested books only, twelve at most', () => {
  const books = Array.from({ length: 15 }, (_, i) => ({ id: String(i), created_at: `2026-01-${String(i + 1).padStart(2, '0')}`, status: i % 5 === 0 ? 'suggested' : 'owned' }));
  const { recent, suggested } = homeRows(books);
  assert.equal(recent.length, 12);
  assert.equal(recent[0].id, '14');
  assert.deepEqual(suggested.map((book) => book.id), ['0', '5', '10']);
  books[5].is_read = true;
  assert.deepEqual(homeRows(books).suggested.map((book) => book.id), ['0', '10'], 'read suggestions leave the row');
});
