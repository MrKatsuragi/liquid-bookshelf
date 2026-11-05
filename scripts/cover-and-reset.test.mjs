import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const app = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
const confirm = await readFile(new URL('../app/auth/confirm/route.js', import.meta.url), 'utf8');

test('Find Cover is busy while searching and always says what happened', () => {
  assert.match(app, /aria-busy=\{coverSearching\} disabled=\{coverSearching\} onClick=\{findCover\}/);
  assert.match(app, /if \(coverSearching\) return;/, 'repeated taps do nothing while a search runs');
  for (const key of ['coverFoundApplied', 'coverFoundPick', 'coverNotFound', 'coverNeedsTitle']) assert.ok(app.includes(`t('${key}')`), key);
  assert.match(app, /value === 'waiting' \? 'done' : value/, 'a cached search still settles');
  assert.match(app, /<div className="editor-cover-column">[\s\S]{0,4000}cover-search-message/, 'the result sits under the cover');
});

test('forgot password sends a reset link without revealing whether the email has an account', () => {
  assert.match(app, /supabase\.auth\.resetPasswordForEmail\(address, \{ redirectTo: `\$\{window\.location\.origin\}\/auth\/confirm` \}\)/);
  assert.match(app, /setResetEmailState\('sent'\)/);
  assert.match(app, /className="auth-footer-action auth-forgot-link"/, 'styled like Create account');
  assert.match(app, /get\('reset-password'\) !== '1'/);
  assert.match(app, /supabase\.auth\.updateUser\(\{ password: nextPassword \}\)/);
  assert.match(app, /event === 'PASSWORD_RECOVERY' && incomingSession\) setPasswordResetOpen\(true\)/, 'a reset link landing on the app itself still asks for a new password');
});

test('link-style auth buttons are not painted as solid form buttons', async () => {
  const css = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.auth-stack button:not(.auth-footer-action),'));
  assert.ok(css.includes("[data-resolved-theme='dark'] .auth-stack button:not(.auth-footer-action),"));
});

test('reset links go to the new-password screen', () => {
  assert.match(confirm, /const recovery = type === 'recovery' \|\| signedInBy\(verified\?\.session\?\.access_token\)\.includes\('recovery'\)/);
  assert.match(confirm, /new URL\('\/\?reset-password=1', appUrl\)/);
});

test('share, inbox and detail polish', async () => {
  const social = await readFile(new URL('../components/preview-social.js', import.meta.url), 'utf8');
  const css = await readFile(new URL('../app/social-preview.css', import.meta.url), 'utf8');
  assert.ok(!social.includes('social-reading-state'), 'share list shows no read/unread line');
  assert.ok(social.includes("<h3>{t('socialReviewSend')}</h3>"), 'step 3 has a title like the other steps');
  assert.ok(social.includes("{state.inbox.length>0&&<h3>{t('socialThoughtOfYou')}"), 'no empty recommendations heading');
  assert.ok(social.includes("'socialNotificationsOne':'socialNotifications'"), 'hub counts notifications');
  assert.match(css, /\.detail-actions button \{ display:inline-flex; align-items:center; justify-content:center;/);
  assert.ok(app.includes("shortLabel: value === 'all' ? t('allShort') : shortLabel"));
});
