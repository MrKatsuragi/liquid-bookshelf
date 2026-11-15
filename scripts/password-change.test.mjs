import assert from 'node:assert/strict';
import { appSource } from './app-source.mjs';

const source = appSource();

assert.match(source, /function PasswordField\(\{[^}]*onValueChange[^}]*\}\)/);
assert.match(source, /onChange=\{\(event\) => onValueChange\?\.\(event\.target\.value\)\}/);
assert.match(source, /const \[currentPassword, setCurrentPassword\] = useState\('\'\)/);
assert.match(source, /const \[newPassword, setNewPassword\] = useState\('\'\)/);
assert.match(source, /const \[confirmPassword, setConfirmPassword\] = useState\('\'\)/);
assert.match(source, /value=\{currentPassword\} onValueChange=\{setCurrentPassword\}/);
assert.match(source, /value=\{newPassword\} onValueChange=\{setNewPassword\}/);
assert.match(source, /value=\{confirmPassword\} onValueChange=\{setConfirmPassword\}/);
assert.match(source, /<button\s+type="button"\s+className="password-toggle"/);
assert.doesNotMatch(source, /value=\{(?:currentPassword|newPassword|confirmPassword)\} onChange=\{set/);
assert.doesNotMatch(source, /\[object Object\]/);

console.log('Password change regression checks passed.');
