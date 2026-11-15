import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { friendlyErrorKey } from '../lib/ui/friendly-error.js';
import { checklistModel } from '../lib/getting-started.js';
import { createTranslator } from '../lib/i18n.js';
import { has } from './source-text.mjs';
import { appSource } from './app-source.mjs';

const app = appSource();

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
  const base = { now, hasBooks: false, openedBook: false, hasFriend: false, hasAvatar: false, socialEnabled: true };
  assert.equal(checklistModel({ ...base, createdAt: '2026-11-03T12:00:00Z' }).visible, true);
  assert.equal(checklistModel({ ...base, createdAt: '2026-10-20T12:00:00Z' }).visible, false);
  assert.equal(checklistModel({ ...base, createdAt: '2026-10-20T12:00:00Z', forceShow: true }).visible, true);
  const done = checklistModel({ ...base, createdAt: '2026-11-03T12:00:00Z', hasBooks: true, openedBook: true, hasFriend: true, hasAvatar: true });
  assert.equal(done.visible, false);
  assert.equal(checklistModel({ ...base, socialEnabled: false, createdAt: '2026-11-04T00:00:00Z' }).steps.length, 3);
  // Never shown before the data is ready, or again once completed.
  assert.equal(checklistModel({ ...base, createdAt: '2026-11-03T12:00:00Z', ready: false }).visible, false);
  assert.equal(checklistModel({ ...base, createdAt: '2026-11-03T12:00:00Z', completed: true }).visible, false);
  // A step done once stays done; steps go in order.
  const model = checklistModel({ ...base, createdAt: '2026-11-03T12:00:00Z', hasBooks: true, remembered: { open: true } });
  assert.deepEqual(model.steps.map((step) => [step.id, step.done, step.current, step.locked]), [['book', true, false, false], ['open', true, false, false], ['avatar', false, true, false], ['friend', false, false, true]]);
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
  assert.ok(readFileSync(new URL('../lib/ui/use-delayed.js', import.meta.url), 'utf8').includes('export const LOADING_DELAY_MS = 500;'));
  assert.ok(app.includes("hydrationState === 'loading' && !embedded && <LibrarySkeleton"));
  // The icon sits inside the busy label, so the dots replace both.
  assert.ok(app.includes("<BusyLabel busy={saving} busyLabel={t('saving')}><Check size={18} /> {mode === 'add' ? t('saveBook') : t('saveChanges')}</BusyLabel>"));
  assert.ok(!app.includes('badge-toggle'));
  assert.ok(app.includes('lightHaptic();\n        onOpen?.();') || app.includes('lightHaptic();\r\n        onOpen?.();'));
  assert.ok(has(readFileSync(new URL('../components/preview-social.js', import.meta.url), 'utf8'), 'const onOpen=kind=>{lightHaptic();openPanel(kind)}'));
});

test('Terms and Privacy: pages exist, sign-up requires the agreement, existing accounts are asked once', async () => {
  const { LEGAL_VERSION, termsSections, privacySections } = await import('../lib/legal.js');
  assert.match(LEGAL_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(termsSections.length >= 5 && privacySections.length >= 5);
  for (const path of ['../app/terms/page.js', '../app/privacy/page.js']) assert.ok(existsSync(new URL(path, import.meta.url)), path);
  assert.ok(app.includes("if (!acceptLegal) {"));
  assert.ok(app.includes('legal_version: LEGAL_VERSION,'));
  assert.ok(app.includes("session.user.user_metadata?.legal_version !== LEGAL_VERSION"));
  // What's New and the welcome tour wait until the Terms are accepted and a username is chosen.
  assert.equal(app.split('|| tourActive || accountSetupPending) return;').length - 1, 2);
  // Always reachable: account menu and a footer below a paged library.
  assert.ok(app.includes('href="/terms"') && app.includes('href="/privacy"'));
  assert.ok(app.includes('visibleBooks.slice(0, bookLimit).map('));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['termsOfService', 'privacyPolicy', 'legalAccept', 'legalPromptTitle', 'legalPromptBody', 'legalAcceptFirst', 'showMoreBooks', 'legalAgreeSuffix']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});

test('stylesheet order survives the build: only the root layout imports the app CSS', () => {
  const globalError = readFileSync(new URL('../app/global-error.js', import.meta.url), 'utf8');
  assert.ok(!/import\s+['"][^'"]+\.css['"]/.test(globalError));
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  const cover = css.slice(css.indexOf('.book-card.cover {'), css.indexOf('}', css.indexOf('.book-card.cover {')));
  assert.ok(!cover.includes('background'));
});

test('Series and Issue only for comics and manga (eased in); Edit from Book Detail has Back', () => {
  assert.ok(app.includes("{['comic', 'graphic_novel', 'manga'].includes(draft.media_type) && <><div className=\"editor-field field-half editor-reveal\">"));
  assert.ok(app.includes("onBack={modal === 'edit' && editFromDetail ? backToBookDetail : undefined}"));
  assert.ok(app.includes("if (original) openBookEditor(original, { fromDetail: true });"));
  const css = readFileSync(new URL('../app/app-consistency.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.editor-reveal { animation: editor-reveal'));
  assert.ok(css.includes('.social-share-flow > .social-steps li:not(:last-child)::after'));
});

test('holding a card never selects its text; the Share send step has no outer box', () => {
  const globals = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.ok(globals.includes('.library-view .book-card * {\n  -webkit-touch-callout: none;\n  -webkit-user-select: none;') || globals.includes('.library-view .book-card * {\r\n  -webkit-touch-callout: none;\r\n  -webkit-user-select: none;'));
  const social = readFileSync(new URL('../app/social-preview.css', import.meta.url), 'utf8');
  assert.ok(social.includes('.social-send-review { padding:0; border:0; border-radius:0; background:none; }'));
});

test('an open quick menu turns off text selection page-wide (Safari kept the hold going)', () => {
  assert.ok(app.includes("root.classList.add('no-text-select');"));
  assert.ok(app.includes("document.addEventListener('selectstart', stopSelection);"));
  assert.ok(readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8').includes('html.no-text-select *'));
});
