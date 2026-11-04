import test from 'node:test';
import assert from 'node:assert/strict';
import { discoveryModules } from '../lib/discovery-modules.js';

const book = (id, isRead, day) => ({ id, title: id, is_read: isRead, created_at: `2026-0${day}-01T00:00:00Z` });
const shelf = [book('pick', false, 9), book('read-a', true, 1), book('read-b', true, 2), book('old-unread', false, 1), book('new-unread', false, 8), book('mid-unread', false, 5)];

test('each module shows a book that matches its label, without repeats', () => {
  const modules = discoveryModules({ dailyBook: shelf[0], books: shelf, dateKey: '2026-11-02' });
  assert.deepEqual(modules.map((module) => module.id), ['today', 'again']);
  assert.equal(modules[0].book.id, 'pick');
  assert.equal(modules[1].book.is_read, true);
  assert.equal(new Set(modules.map((module) => module.book.id)).size, modules.length);
});

test('the shelf is stable for a day regardless of book order', () => {
  const first = discoveryModules({ dailyBook: shelf[0], books: shelf, dateKey: '2026-11-02' });
  const shuffled = discoveryModules({ dailyBook: shelf[0], books: [...shelf].reverse(), dateKey: '2026-11-02' });
  assert.deepEqual(first.map((module) => module.book.id), shuffled.map((module) => module.book.id));
});

test('modules without a matching book are skipped', () => {
  const unreadOnly = [book('pick', false, 9), book('other', false, 1)];
  assert.deepEqual(discoveryModules({ dailyBook: unreadOnly[0], books: unreadOnly, dateKey: 'd' }).map((module) => module.id), ['today']);
  assert.deepEqual(discoveryModules({ dailyBook: unreadOnly[0], books: [unreadOnly[0]], dateKey: 'd' }).map((module) => module.id), ['today']);
  assert.deepEqual(discoveryModules({ dailyBook: null, books: unreadOnly, dateKey: 'd' }), []);
});

test('shelf fillers come from the same library, skip featured books and are stable for the day', async () => {
  const { shelfFillers } = await import('../lib/discovery-modules.js');
  const library = Array.from({ length: 14 }, (_, index) => book(`b${index}`, index % 2 === 0, (index % 9) + 1));
  const first = shelfFillers({ books: library, exclude: ['b0', 'b1'], dateKey: '2026-11-02', perSide: 5 });
  const ids = [...first.left, ...first.right].map((item) => item.book.id);
  assert.equal(ids.length, 10);
  assert.ok(!ids.includes('b0') && !ids.includes('b1'));
  assert.deepEqual(first.left.map((item) => item.depth), [5, 4, 3, 2, 1]);
  assert.deepEqual(first.right.map((item) => item.depth), [1, 2, 3, 4, 5]);
  const again = shelfFillers({ books: [...library].reverse(), exclude: ['b1', 'b0'], dateKey: '2026-11-02', perSide: 5 });
  assert.deepEqual([...again.left, ...again.right].map((item) => item.book.id), ids);
  assert.equal(shelfFillers({ books: library.slice(0, 2), exclude: ['b0', 'b1'], dateKey: 'd' }).left.length, 0);
});

test('Hot Topics follow the shelf picks in the order fetched; only online books count', () => {
  const hot = [{ id: 'hot-en-1', external: true, title: 'New in English' }, { id: 'hot-tr-1', external: true, title: 'Yeni' }, { id: 'local', title: 'Not external' }];
  const modules = discoveryModules({ dailyBook: shelf[0], books: shelf, dateKey: '2026-11-02', hotBooks: hot });
  assert.deepEqual(modules.map((module) => module.id), ['today', 'again', 'hot', 'hot']);
  assert.deepEqual(modules.slice(2).map((module) => module.book.id), ['hot-en-1', 'hot-tr-1']);
});
