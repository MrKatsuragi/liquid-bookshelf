import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { thumbnailSize, THUMBNAIL_WIDTH } from '../lib/ui/cover-thumbnail.js';
import { createPrivateLibraryCache, imageIdentity, thumbnailVersion } from '../lib/cache/private-library.js';

test('large covers shrink to the thumbnail width, keeping their shape; small ones are kept', () => {
  assert.deepEqual(thumbnailSize(900, 1400), { width: THUMBNAIL_WIDTH, height: 498 });
  assert.equal(thumbnailSize(300, 450), null);
  assert.equal(thumbnailSize(350, 500), null);
  assert.equal(thumbnailSize(0, 0), null);
});

test('thumbnails are cached apart from full covers and fall back to the full image', async () => {
  assert.notEqual(imageIdentity('u', 'book-covers', 'p', thumbnailVersion('v1')), imageIdentity('u', 'book-covers', 'p', 'v1'));
  let signs = 0;
  const cache = createPrivateLibraryCache('user', () => true);
  // Without IndexedDB there is no cached full blob to shrink: the normal signed URL comes back.
  assert.equal(await cache.resolveImage('book-covers', 'path', 'v1', async () => { signs++; return 'signed'; }, { thumbnail: true }), 'signed');
  assert.equal(signs, 1);
  const denied = createPrivateLibraryCache('user', () => false);
  assert.equal(await denied.resolveImage('book-covers', 'path', 'v1', () => 'signed', { thumbnail: true }), '');
});

test('cards, spines and menus use thumbnails; only big covers ask for the full image', () => {
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const feed = readFileSync(new URL('../components/library-highlights.js', import.meta.url), 'utf8');
  assert.ok(app.includes('{thumbnail:!full}'));
  assert.ok(app.includes('<div className="book-detail-cover"><Cover book={coverPreviewBook} large priority full /></div>'));
  assert.ok(app.includes('<Cover book={book} large priority={index < 6} />'));
  assert.ok(feed.includes('renderCover?.(book, { full: true })'));
  assert.ok(feed.includes('{renderCover?.(book)}'));
});

test('small covers unload far off screen and reload on the way back; big covers stay', () => {
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const cover = app.slice(app.indexOf('export function Cover('), app.indexOf('function isMetadataTag'));
  assert.ok(app.includes("const coverUnloadMargin = '1500px 0px';"));
  assert.ok(cover.includes('setNear(entries[entries.length-1].isIntersecting)'));
  assert.ok(cover.includes('(full || near)'));
  // One element in both states, so the observer never watches a detached node.
  assert.equal(cover.match(/ref=\{element\}/g).length, 1);
});

test('a thumbnail is still made when the full image could not be stored', () => {
  const cache = readFileSync(new URL('../lib/cache/private-library.js', import.meta.url), 'utf8');
  const thumb = cache.slice(cache.indexOf('async function resolveThumbnail'), cache.indexOf('async function resolveImage'));
  assert.ok(!thumb.includes("if (!full.startsWith('blob:')"));
  assert.ok(thumb.includes('makeCoverThumbnail(await source.blob())'));
});
