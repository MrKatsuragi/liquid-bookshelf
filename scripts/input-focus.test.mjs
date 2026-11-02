import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
// The themed Dropdown lives in its own module.
const dropdownSource = fs.readFileSync(new URL('../components/dropdown.js', import.meta.url), 'utf8');
const dropdownStart = dropdownSource.indexOf('export default function Dropdown(');
const passwordStart = source.indexOf('function PasswordField(');

test('closed dropdowns do not install global focus-blurring listeners', () => {
  assert.notEqual(dropdownStart, -1);
  assert.notEqual(passwordStart, -1);
  assert.match(dropdownSource, /useEffect\(\(\) => \{\s*if \(!open\) return undefined;/);
  assert.match(dropdownSource, /\}, \[open\]\);/);
  assert.doesNotMatch(dropdownSource, /blurActiveFormControl\(\);/);
  assert.match(dropdownSource, /blurActiveFormControl\(rootRef\.current\);/);
});

test('password reveal keeps a stable input and preserves selection', () => {
  assert.match(source, /function PasswordField\(\{[\s\S]*?inputRef = useRef\(null\);/);
  assert.match(source, /if \(document\.activeElement !== input\) input\?\.focus\(\{ preventScroll: true \}\);/);
  assert.match(source, /input\?\.setSelectionRange\(selectionStart, selectionEnd\);/);
  assert.doesNotMatch(source, /<input[^>]+key=\{/);
});

test('text controls retain native selection behavior in the mobile CSS', () => {
  assert.match(source, /<input[\s\S]*?onChange=\{/);
  const css = fs.readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.match(css, /\.app-shell input,\s*\.app-shell select,\s*\.app-shell textarea \{\s*font-size: 16px;/);
  assert.doesNotMatch(css, /\.app-shell\s*\{[^}]*touch-action:\s*none/s);
});
