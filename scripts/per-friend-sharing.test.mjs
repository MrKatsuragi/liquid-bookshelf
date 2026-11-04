import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { libraryShareMap } from '../lib/social/backend.js';
import { readSocialAction, SocialInputError } from '../lib/social/request.js';

const friend = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const migration = readFileSync(new URL('../supabase/migrations/20261104120000_per_friend_library_sharing.sql', import.meta.url), 'utf8');
const post = body => new Request('http://localhost/api/social', { method: 'POST', body: JSON.stringify(body) });

test('each friend sees the per-friend choice, else the old global setting, else private', () => {
  assert.deepEqual(libraryShareMap([friend, other], true, [{ friend_user_id: friend, visible: false }]), { [friend]: false, [other]: true });
  assert.deepEqual(libraryShareMap([friend, other], false, [{ friend_user_id: other, visible: true }]), { [friend]: false, [other]: true });
  assert.deepEqual(libraryShareMap([friend], undefined, null), { [friend]: false });
});

test('privacy requests name one friend', async () => {
  assert.deepEqual(await readSocialAction(post({ action: 'privacy', targetId: friend, visible: true })), { action: 'privacy', targetId: friend, visible: true });
  await assert.rejects(readSocialAction(post({ action: 'privacy', visible: true })), SocialInputError);
  await assert.rejects(readSocialAction(post({ action: 'privacy', targetId: 'not-a-user', visible: false })), SocialInputError);
  await assert.rejects(readSocialAction(post({ action: 'privacy', targetId: friend, visible: 'yes' })), SocialInputError);
});

test('the migration keeps rows owner-only and routes every library check through one rule', () => {
  assert.match(migration, /alter table public\.library_shares enable row level security/);
  assert.match(migration, /revoke all on public\.library_shares from public, anon, authenticated/);
  for (const policy of ['read', 'insert', 'update']) assert.match(migration, new RegExp(`library_shares_${policy}[^;]*owner_user_id = \\(select auth\\.uid\\(\\)\\)`));
  assert.doesNotMatch(migration, /grant[^;]*delete[^;]*library_shares/);
  assert.match(migration, /revoke all on function social_private\.library_visible_to\(uuid,uuid\) from public, anon, authenticated/);
  // Fallback order: explicit row, then the owner's global setting, then private.
  assert.match(migration, /coalesce\(\s*\(select s\.visible[^)]*\),\s*\(select p\.library_visible[^)]*\),\s*false\)/);
  // friend_library, asset and image_revisions all use the shared rule and no longer read the global flag directly.
  assert.equal(migration.match(/social_private\.library_visible_to\((friend_id,auth\.uid\(\)|target_id,reader_id|target,actor)\)/g).length, 3);
  const bodies = migration.slice(migration.indexOf('create or replace function social_private.friend_library'));
  assert.doesNotMatch(bodies, /p\.library_visible/);
});
