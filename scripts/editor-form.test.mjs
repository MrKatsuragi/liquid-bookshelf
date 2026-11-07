import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTranslator } from '../lib/i18n.js';

const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');

test('Add/Edit Book requires title and author with themed messages, never the browser bubble', () => {
  assert.ok(app.includes("if (!draft.title?.trim() || !draft.author?.trim()) return;"));
  assert.ok(app.includes("error={titleMissing ? t('titleRequiredError') : ''}"));
  assert.ok(app.includes("error={authorMissing ? t('authorRequiredError') : ''}"));
  assert.ok(app.includes("showNotice(t('addBookAuthorFirst'), 'warning');"));
  assert.ok(!/<input[^>]*\srequired[\s>]/.test(app));
});

test('editor fields carry example text and translated labels; Your copy groups status and reading', () => {
  for (const key of ['publisherPlaceholder', 'isbnPlaceholder', 'yearPlaceholder', 'seriesPlaceholder', 'issuePlaceholder']) assert.ok(app.includes(`placeholder={t('${key}')}`), key);
  assert.ok(!app.includes('<div className="editor-field">Year<'));
  assert.ok(app.includes('className="editor-status-section"'));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['statusSectionTitle', 'statusWhereLabel', 'statusReadingLabel', 'statusHintOwned', 'statusHintBorrowed', 'statusHintLent', 'statusHintSuggested', 'fieldRequired', 'filterGroupShow', 'filterGroupReading', 'filterGroupOwnership', 'filterOwned', 'filterGroupType', 'filterGroupManage']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});

test('the filter menu lists filters under headings, then Settings (Select lives in the book menu)', () => {
  // My Library leads the menu with no heading.
  assert.ok(app.includes("const filterGroups = [['show', null], ['reading', 'filterGroupReading'], ['ownership', 'filterGroupOwnership'], ['type', 'filterGroupType']];"));
  assert.ok(app.includes("{labelKey && <div className=\"mobile-menu-label filter-group-label\">{t(labelKey)}</div>}"));
  assert.ok(!app.includes("{t('filterGroupManage')}") && app.includes('onClick={openSettings}>'));
});
