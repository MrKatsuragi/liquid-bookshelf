import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTranslator } from '../lib/i18n.js';
import { appSource } from './app-source.mjs';

// Line endings depend on the checkout (Git may write CRLF on Windows); the checks read LF.
const app = appSource().replace(/\r\n/g, '\n');

test('sign-up for an email that already has an account says so instead of "check your email"', () => {
  assert.ok(app.includes('const { data, error } = await supabase.auth.signUp({'));
  assert.ok(app.includes('if (data?.user && !data.user.identities?.length) {'));
  // It stays up long enough to read (other warnings last 3.6 s).
  assert.ok(app.includes("showNotice(t('emailAlreadyRegistered'), 'warning', { duration: 10000 });"));
  assert.ok(app.includes('const duration = notice.duration || ('));
  for (const language of ['en', 'tr', 'de']) assert.notEqual(createTranslator(language)('emailAlreadyRegistered'), 'emailAlreadyRegistered', language);
});

test('a sign-in identifier without @ moves to Username on Create account, and a later one replaces it', () => {
  assert.ok(app.includes("if (identifier && !identifier.includes('@')) {\n                      setUsername(identifier);\n                      setEmail('');\n                      carriedUsernameRef.current = identifier;"));
  // Coming back with an email clears the username that was only carried over.
  assert.ok(app.includes("} else if (carried && username.trim() === carried) {\n                      setUsername('');"));
  // It stays on Create account after the existing-account message: no silent jump to Sign in.
  assert.ok(!app.includes("{ duration: 10000 });\n        setAuthMode('signin');"));
});

test('sign-up outlines missing or wrong fields in red after the first press, Terms text included', () => {
  assert.ok(app.includes('setSignupTried(true);'));
  for (const field of ['username', 'email', 'password', 'confirm', 'legal']) assert.ok(app.includes(`signupInvalid.${field}`), field);
  const css = readFileSync(new URL('../app/app-consistency.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.auth-field.invalid input, .legal-accept.invalid input { box-shadow: 0 0 0 2px #c4554a; }'));
  assert.ok(css.includes('.legal-accept.invalid, .legal-accept.invalid a { color: #c4554a; }'));
});

test('username availability is a check or a cross inside the box, not a sentence', () => {
  assert.ok(app.includes('{bad ? <XCircle size={20} /> : <CheckCircle2 size={20} />}'));
  assert.ok(!app.includes("<small className=\"username-status available\">"));
});

test('accounts without a username (Google sign-ups) choose one before anything else', () => {
  assert.ok(app.includes("const usernamePending = Boolean(session?.user) && hydrationState === 'ready' && profileReady && !username.trim();"));
  assert.ok(app.includes('{legalPending && !usernamePending && !embedded && ('));
  assert.ok(app.includes('suspended={tourActive || Boolean(contextTour) || accountSetupPending}'));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['usernameSetupTitle', 'usernameSetupBody']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});

test('Create Account: Enter moves to the next empty box instead of submitting a half-filled form', () => {
  assert.ok(app.includes('<form onSubmit={signUp} onKeyDown={enterToNextField}'));
  assert.match(app, /function enterToNextField\(event\) \{[\s\S]*?\.find\(\(field\) => !field\.value\);[\s\S]*?next\.focus\(\);/);
});

test('Sign In: Enter submits by itself, so autofill or password managers cannot swallow it', () => {
  // Password box: Enter always submits the form.
  assert.ok(app.includes("onEnter={(event) => event.currentTarget.form?.requestSubmit()}"));
  // Username box: submits when a password is there (typed or autofilled), otherwise moves to the password box.
  assert.ok(app.includes("if (signInPasswordRef.current?.value || password) event.currentTarget.form?.requestSubmit(); else { setLoginError(''); signInPasswordRef.current?.focus(); }"));
  const field = readFileSync(new URL('../components/account-forms.js', import.meta.url), 'utf8');
  assert.match(field, /if \(event\.key === 'Enter' && onEnter\) \{ event\.preventDefault\(\); onEnter\(event\); \}/);
});
