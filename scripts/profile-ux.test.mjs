import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
assert.match(source, /import[\s\S]*ChevronLeft[\s\S]*from 'lucide-react'/);
const profile = source.slice(source.indexOf('function ProfileModal'), source.indexOf('function Avatar'));
const password = source.slice(source.indexOf('function PasswordChangePanel'), source.indexOf('function Cover'));

// The window opens on the main view (the profile page has its own editor).
assert.match(profile, /useState\('main'\)/);
assert.match(profile, /setUsernameAvailability\('idle'\)/);
assert.match(profile, /profile-avatar-button/);
assert.doesNotMatch(profile, /profile-summary-card profile-avatar-trigger/);
assert.match(profile, /profileView === 'email'/);
assert.match(profile, /profileView === 'password'/);
assert.match(profile, /profileView === 'avatar'/);
assert.match(profile, /<ChevronLeft size=\{16\} \/> \{t\('back'\)\}/);
// Google sits in the Sign-in list with its mark; Save only appears once the username changes.
assert.match(profile, /<img className="oauth-provider-mark google"/);
assert.match(profile, /\{dirty && \(/);
assert.match(profile, /className="account-group"/);
assert.match(profile, /const mainDirty = draftUsername !== savedProfile\.username/);
assert.match(profile, /const avatarDirty =/);
assert.match(profile, /disabled=\{!avatarDirty \|\| saving\}/);

assert.match(password, /currentPassword/);
assert.match(password, /newPassword/);
assert.match(password, /confirmPassword/);
assert.match(source, /signInWithPassword\(\{\s*email: session\.user\.email,\s*password: currentPassword/);
assert.match(source, /loading=\{priority \? 'eager' : 'lazy'\}/);
assert.match(source, /priority=\{index < 6\}/);
assert.doesNotMatch(source, /serverSaveState === 'saved'.*avatarSavedToServer/);

console.log('Profile UX regression checks passed.');
