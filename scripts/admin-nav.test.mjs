import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('owner page has a grouped left sidebar: feedback boxes, then testers', async () => {
  const admin = await readFile(new URL('../components/feedback-admin.js', import.meta.url), 'utf8');
  const css = await readFile(new URL('../app/feedback.css', import.meta.url), 'utf8');
  assert.match(admin, /<nav className="admin-nav"[\s\S]*Bug Box[\s\S]*Idea Box[\s\S]*People[\s\S]*Testers/);
  assert.match(admin, /section === "testers" \? <TesterAdmin \/>/, 'testers open in the content area, not under the boxes');
  assert.match(css, /\.admin-layout \{\s*display: grid;\s*grid-template-columns: 220px minmax\(0, 1fr\);/);
  assert.ok(!css.includes('feedback-tabs'), 'the old tab row is gone');
});
