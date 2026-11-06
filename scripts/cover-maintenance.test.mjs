import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { isSmallCopy, shrinkCover, smallPathFor } from '../lib/covers/small-copy.js';

test('small copies sit beside the original under a recognisable name', () => {
  assert.equal(smallPathFor('u/cover-1.webp'), 'u/cover-1-small.webp');
  assert.equal(smallPathFor('u/cover-1.png'), 'u/cover-1-small.webp');
  assert.ok(isSmallCopy(smallPathFor('u/cover-1.webp')));
  assert.ok(!isSmallCopy('u/cover-1.webp'));
});

test('a large PNG cover becomes a much smaller WebP within the upload bounds', async () => {
  const png = await sharp({ create: { width: 1600, height: 2400, channels: 3, background: '#4f7a8a' } })
    .composite([{ input: Buffer.from('<svg width="1600" height="2400"><text x="100" y="600" font-size="200" fill="#fff">Cover</text><rect x="200" y="900" width="1200" height="900" fill="#c96"/></svg>') }])
    .png().toBuffer();
  const small = await shrinkCover(png);
  const meta = await sharp(small).metadata();
  assert.equal(meta.format, 'webp');
  assert.ok(meta.width <= 900 && meta.height <= 1400);
  assert.ok(small.length < png.length / 3, `${small.length} vs ${png.length}`);
});

test('owner only; originals are deleted only when no book points at them', async () => {
  const source = await readFile(new URL('../lib/server/cover-maintenance.js', import.meta.url), 'utf8');
  assert.match(source, /if \(!user \|\| !isAdmin\) return json\(\{ error: 'Not found\.' \}, 404\);/);
  assert.match(source, /const removable = large\.filter\(\(file\) => !used\.has\(file\.path\)\);/);
  assert.match(source, /const still = await referencedPaths\(admin, removable\.map/, 're-checked right before deleting');
  assert.match(source, /upload\(target[\s\S]*update\(\{ cover_path: target \}\)\.eq\('cover_path', file\.path\)/, 'upload first, then repoint');
});
