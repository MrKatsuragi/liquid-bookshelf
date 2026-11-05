import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { friendlyErrorKey } from '../lib/ui/friendly-error.js';
import { checklistModel } from '../lib/getting-started.js';
import { createTranslator } from '../lib/i18n.js';

const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');

test('errors become one short plain message, never the raw text', () => {
  assert.equal(friendlyErrorKey({ message: 'Failed to fetch' }), 'errorOffline');
  assert.equal(friendlyErrorKey({ status: 429 }), 'errorBusy');
  assert.equal(friendlyErrorKey({ message: 'JWT expired' }), 'errorSignedOut');
  assert.equal(friendlyErrorKey({ message: 'new row violates row-level security policy' }), 'errorNotAllowed');
  assert.equal(friendlyErrorKey({ message: 'weird' }, 'coverUploadFailed'), 'coverUploadFailed');
  assert.equal(friendlyErrorKey({ message: 'weird' }), 'errorGeneric');
  assert.ok(!app.includes("showNotice(error.message"));
  assert.ok(!app.includes('${error.message}'));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['errorGeneric', 'errorOffline', 'errorBusy', 'errorSignedOut', 'errorNotAllowed', 'errorTooBig', 'loginWrong', 'loginUnavailable', 'crashTitle', 'crashBody', 'crashRefresh']) {
      assert.notEqual(t(key), key, `${language} ${key}`);
      assert.ok(t(key).length <= 70, `${language} ${key} is short`);
    }
  }
});

test('getting-started checklist: shows for a week or on Preview, hides when done', () => {
  const now = Date.parse('2026-11-05T12:00:00Z');
  const base = { now, hasBooks: false, openedBook: false, changedView: false, hasFriend: false, hasAvatar: false, socialEnabled: true };
  assert.equal(checklistModel({ ...base, createdAt: '2026-11-03T12:00:00Z' }).visible, true);
  assert.equal(checklistModel({ ...base, createdAt: '2026-10-20T12:00:00Z' }).visible, false);
  assert.equal(checklistModel({ ...base, createdAt: '2026-10-20T12:00:00Z', forceShow: true }).visible, true);
  const done = checklistModel({ ...base, createdAt: '2026-11-03T12:00:00Z', hasBooks: true, openedBook: true, changedView: true, hasFriend: true, hasAvatar: true });
  assert.equal(done.visible, false);
  assert.equal(checklistModel({ ...base, socialEnabled: false, createdAt: '2026-11-04T00:00:00Z' }).steps.length, 4);
});

test('sign-up is one form with all four fields; the empty library offers Add Book; crashes show a Refresh screen', () => {
  assert.ok(!app.includes('signupStep'));
  for (const id of ['signup-username', 'signup-email', 'signup-password', 'signup-confirm-password']) assert.ok(app.includes(`id="${id}"`), id);
  assert.ok(app.includes('className="empty-state empty-library-start"'));
  assert.ok(existsSync(new URL('../app/error.js', import.meta.url)));
  assert.ok(existsSync(new URL('../app/global-error.js', import.meta.url)));
  assert.ok(readFileSync(new URL('../components/crash-screen.js', import.meta.url), 'utf8').includes('window.location.reload()'));
});

test('loading screens and busy dots wait a second; the card chip is a label; book and Friends taps give a haptic', () => {
  assert.ok(readFileSync(new URL('../lib/ui/use-delayed.js', import.meta.url), 'utf8').includes('export const LOADING_DELAY_MS = 1000;'));
  assert.ok(app.includes("hydrationState === 'loading' && <LibrarySkeleton"));
  assert.ok(app.includes("<BusyLabel busy={saving} label={mode === 'add' ? t('saveBook') : t('saveChanges')}"));
  assert.ok(!app.includes('badge-toggle'));
  assert.ok(app.includes('lightHaptic();\n        onOpen?.();') || app.includes('lightHaptic();\r\n        onOpen?.();'));
  assert.ok(readFileSync(new URL('../components/preview-social.js', import.meta.url), 'utf8').includes('const onOpen=kind=>{lightHaptic();openPanel(kind)}'));
});
