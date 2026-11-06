import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTranslator } from '../lib/i18n.js';

const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');

test('sign-up for an email that already has an account says so instead of "check your email"', () => {
  assert.ok(app.includes('const { data, error } = await supabase.auth.signUp({'));
  assert.ok(app.includes('if (data?.user && !data.user.identities?.length) {'));
  // It stays up long enough to read (other warnings last 3.6 s).
  assert.ok(app.includes("showNotice(t('emailAlreadyRegistered'), 'warning', { duration: 10000 });"));
  assert.ok(app.includes('const duration = notice.duration || ('));
  for (const language of ['en', 'tr', 'de']) assert.notEqual(createTranslator(language)('emailAlreadyRegistered'), 'emailAlreadyRegistered', language);
});

test('a sign-in identifier without @ moves to Username on Create account, not Email', () => {
  assert.ok(app.includes("} else if (email.trim() && !email.includes('@')) {\n                    if (!username.trim()) setUsername(email.trim());\n                    setEmail('');"));
});
