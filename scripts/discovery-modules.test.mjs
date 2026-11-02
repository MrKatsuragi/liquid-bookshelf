import test from 'node:test';
import assert from 'node:assert/strict';
import { discoveryModules } from '../lib/discovery-modules.js';

const book = (id, isRead, day) => ({ id, title: id, is_read: isRead, created_at: `2026-0${day}-01T00:00:00Z` });
const shelf = [book('pick', false, 9), book('read-a', true, 1), book('read-b', true, 2), book('old-unread', false, 1), book('new-unread', false, 8), book('mid-unread', false, 5)];

test('each module shows a book that matches its label, without repeats', () => {
  const modules = discoveryModules({ dailyBook: shelf[0], books: shelf, dateKey: '2026-11-02' });
  assert.deepEqual(modules.map((module) => module.id), ['today', 'again', 'shelf', 'another']);
  assert.equal(modules[0].book.id, 'pick');
  assert.equal(modules[1].book.is_read, true);
  assert.equal(modules[2].book.id, 'old-unread');
  assert.equal(modules[3].book.is_read, false);
  assert.equal(new Set(modules.map((module) => module.book.id)).size, modules.length);
});

test('the shelf is stable for a day regardless of book order', () => {
  const first = discoveryModules({ dailyBook: shelf[0], books: shelf, dateKey: '2026-11-02' });
  const shuffled = discoveryModules({ dailyBook: shelf[0], books: [...shelf].reverse(), dateKey: '2026-11-02' });
  assert.deepEqual(first.map((module) => module.book.id), shuffled.map((module) => module.book.id));
});

test('modules without a matching book are skipped', () => {
  const unreadOnly = [book('pick', false, 9), book('other', false, 1)];
  assert.deepEqual(discoveryModules({ dailyBook: unreadOnly[0], books: unreadOnly, dateKey: 'd' }).map((module) => module.id), ['today', 'shelf']);
  assert.deepEqual(discoveryModules({ dailyBook: unreadOnly[0], books: [unreadOnly[0]], dateKey: 'd' }).map((module) => module.id), ['today']);
  assert.deepEqual(discoveryModules({ dailyBook: null, books: unreadOnly, dateKey: 'd' }), []);
});
