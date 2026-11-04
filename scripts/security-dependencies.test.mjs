import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import ExcelJS from 'exceljs';
const require = createRequire(import.meta.url);
const requireNext = createRequire(require.resolve('next/package.json'));
const sharp = requireNext('sharp');

test('ExcelJS exports and reloads UUID-backed conditional formatting', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Library');
  sheet.addRows([['Title', 'Rating'], ['Şeker Portakalı', 5]]);
  sheet.addConditionalFormatting({
    ref: 'B2:B2',
    rules: [{ type: 'iconSet', iconSet: '3Stars', cfvo: [
      { type: 'percent', value: 0 }, { type: 'percent', value: 33 }, { type: 'percent', value: 67 },
    ] }],
  });
  const bytes = await workbook.xlsx.writeBuffer();
  const restored = new ExcelJS.Workbook();
  await restored.xlsx.load(bytes);
  assert.equal(restored.getWorksheet('Library').getCell('A2').value, 'Şeker Portakalı');
  assert.equal(restored.getWorksheet('Library').getCell('B2').value, 5);
  assert.match(sheet.conditionalFormattings[0].rules[0].x14Id, /^\{[0-9A-F-]{36}\}$/);
});

test('Next sharp dependency decodes and resizes PNG, JPEG, WebP and AVIF', async () => {
  for (const format of ['png', 'jpeg', 'webp', 'avif']) {
    const source = await sharp({ create: { width: 32, height: 48, channels: 3, background: '#336699' } }).toFormat(format).toBuffer();
    const result = await sharp(source).resize(16, 24).png().toBuffer();
    const metadata = await sharp(result).metadata();
    assert.equal(metadata.width, 16);
    assert.equal(metadata.height, 24);
  }
});

test('ESLint and ExcelJS resolve a patched minimatch (GHSA-g3hv-75wg-m249)', () => {
  const fromEslint = createRequire(require.resolve('eslint/package.json'));
  const configArray = createRequire(fromEslint.resolve('@eslint/config-array'));
  const archiver = createRequire(createRequire(require.resolve('exceljs/package.json')).resolve('archiver/package.json'));
  const readdirGlob = createRequire(archiver.resolve('readdir-glob/package.json'));
  for (const owner of [fromEslint, configArray, readdirGlob]) {
    const [major, minor, patch] = owner('minimatch/package.json').version.split('.').map(Number);
    assert.ok(major > 11 || (major === 11 && (minor > 0 || patch >= 1)));
    const { Minimatch } = owner('minimatch');
    assert.equal(new Minimatch('**/*.js').match('lib/a.js'), true);
  }
});
