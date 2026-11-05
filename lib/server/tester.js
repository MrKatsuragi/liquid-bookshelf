import 'server-only';
import { createServiceAdminClient, isValidUsername, resolveUsernameUserId } from './username-auth';
import { feedbackSession } from './feedback-session';
import { BOOK_COVER_BUCKET } from './cover-import';
import { sameCommunityOrigin } from '../community/request.js';
import {
  MAX_ADD_AT_ONCE,
  MAX_TESTER_BOOKS,
  TESTER_TAGS,
  TEST_FRIENDS,
  TEST_FRIEND_BOOKS,
  bookKey,
  clampCount,
  isSampleBook,
  pickSampleBooks,
  shareItem,
  testFriendIdentity,
} from '../tester/sample.js';

// Tester accounts carry app_metadata.tester = true, which only the service role can set
// (the owner does it from /admin/feedback). The owner can use the tools on their own
// account too, in a safe mode: removing books and starting over only touch sample books,
// test friends and tours, never the real library. Test friends carry
// app_metadata.test_friend_of = <tester id> and have no password.
export class TesterError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const ownerId = () => process.env.LIQUID_BOOKSHELF_ADMIN_USER_ID || '';

export function isTesterUser(user, adminId = ownerId()) {
  return Boolean(user?.id && user.app_metadata?.tester === true && !user.app_metadata?.test_friend_of && user.id !== adminId);
}

// 'tester', 'owner' (safe mode) or '' for everyone else.
export function testerMode(user, adminId = ownerId()) {
  if (!user?.id || user.app_metadata?.test_friend_of) return '';
  if (adminId && user.id === adminId) return 'owner';
  return isTesterUser(user, adminId) ? 'tester' : '';
}

function must(result) {
  if (result.error) throw result.error;
  return result.data;
}

async function testerContext() {
  const { user } = await feedbackSession();
  if (!user) throw new TesterError('Please sign in again.', 401);
  const mode = testerMode(user);
  if (!mode) throw new TesterError('Tester tools are not turned on for this account.', 403);
  const admin = createServiceAdminClient();
  if (!admin) throw new TesterError('Tester tools are unavailable right now.', 503);
  return { admin, userId: user.id, safe: mode === 'owner' };
}

async function libraryRows(admin, userId, columns) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const page = must(await admin.from('books').select(columns).eq('user_id', userId).order('created_at', { ascending: false }).order('id').range(offset, offset + 999));
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function bookCount(admin, userId) {
  const { count, error } = await admin.from('books').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  if (error) throw error;
  return count || 0;
}

async function ensureTags(admin, userId) {
  const existing = must(await admin.from('tags').select('id,name').eq('user_id', userId));
  const missing = TESTER_TAGS.filter((name) => !existing.some((tag) => tag.name === name));
  if (missing.length) existing.push(...must(await admin.from('tags').insert(missing.map((name) => ({ user_id: userId, name }))).select('id,name')));
  return existing.filter((tag) => TESTER_TAGS.includes(tag.name));
}

export async function addSampleBooks(admin, userId, requested, { tag = true } = {}) {
  const existing = await libraryRows(admin, userId, 'title,author');
  const room = MAX_TESTER_BOOKS - existing.length;
  if (room <= 0) throw new TesterError(`This test library is full (${MAX_TESTER_BOOKS} books).`);
  const rows = pickSampleBooks({ userId, existingKeys: existing.map(bookKey), count: Math.min(requested, room) });
  const chunks = [];
  for (let index = 0; index < rows.length; index += 100) chunks.push(rows.slice(index, index + 100));
  const inserted = (await Promise.all(chunks.map(async (chunk) => must(await admin.from('books').insert(chunk).select('id'))))).flat();
  if (tag && inserted.length) {
    const tags = await ensureTags(admin, userId);
    const links = inserted.filter((_, index) => index % 5 === 0).map((book, index) => ({ book_id: book.id, tag_id: tags[index % tags.length].id }));
    if (links.length) must(await admin.from('book_tags').insert(links));
  }
  return inserted.length;
}

// Newest first. In safe mode only sample books are candidates.
async function removeBooks(admin, userId, count, { safe = false } = {}) {
  let rows = await libraryRows(admin, userId, 'id,cover_path,title,author,cover_url');
  if (safe) rows = rows.filter(isSampleBook);
  rows = rows.slice(0, count === 'all' ? undefined : count);
  const chunks = [];
  for (let index = 0; index < rows.length; index += 100) chunks.push(rows.slice(index, index + 100));
  await Promise.all(chunks.map(async (chunk) => {
    must(await admin.from('books').delete().eq('user_id', userId).in('id', chunk.map((book) => book.id)));
    const covers = chunk.map((book) => book.cover_path).filter((path) => typeof path === 'string' && path.startsWith(`${userId}/`));
    if (covers.length) await admin.storage.from(BOOK_COVER_BUCKET).remove(covers);
  }));
  return rows.length;
}

// A test friend's library is open to everyone they're friends with, and never empty.
async function openFriendLibrary(admin, friendId) {
  must(await admin.from('social_preferences').upsert({ user_id: friendId, library_visible: true }));
  if (!(await bookCount(admin, friendId))) await addSampleBooks(admin, friendId, TEST_FRIEND_BOOKS, { tag: false });
}

// The three test friends, looked up together and created the first time they're needed.
// A username that belongs to anyone else (a real reader who picked it) is never used.
async function testFriends(admin, userId, { create = true } = {}) {
  const identities = TEST_FRIENDS.map(({ slot }) => testFriendIdentity(userId, slot));
  const profiles = must(await admin.from('profiles').select('user_id,username').in('username', identities.map((item) => item.username)));
  const found = new Map(profiles.map((item) => [item.username, item.user_id]));
  const friends = await Promise.all(identities.map(async (identity) => {
    let friendId = found.get(identity.username) || '';
    if (friendId) {
      const owner = must(await admin.auth.admin.getUserById(friendId))?.user;
      if (owner?.app_metadata?.test_friend_of !== userId) throw new TesterError(`The test friend name ${identity.username} is taken.`, 409);
    } else if (create) {
      const created = must(await admin.auth.admin.createUser({
        email: identity.email,
        email_confirm: true,
        user_metadata: { username: identity.username, profileAvatarId: identity.avatarId, appLanguage: 'en' },
        app_metadata: { test_friend_of: userId },
      }));
      friendId = created.user.id;
      await openFriendLibrary(admin, friendId);
    } else return null;
    return { ...identity, id: friendId };
  }));
  return friends.filter(Boolean);
}

async function pairRows(admin, userId, friendIds) {
  if (!friendIds.length) return [];
  const list = friendIds.join(',');
  return must(await admin.from('friendships').select('id,status,requester_user_id,recipient_user_id')
    .or(`and(requester_user_id.eq.${userId},recipient_user_id.in.(${list})),and(requester_user_id.in.(${list}),recipient_user_id.eq.${userId})`));
}

const otherSide = (row, userId) => (row.requester_user_id === userId ? row.recipient_user_id : row.requester_user_id);

async function setFriendship(admin, userId, friendId, status) {
  const existing = await pairRows(admin, userId, [friendId]);
  if (existing.length) must(await admin.from('friendships').delete().in('id', existing.map((row) => row.id)));
  if (!status) return;
  must(await admin.from('friendships').insert({ requester_user_id: friendId, recipient_user_id: userId, status, accepted_at: status === 'accepted' ? new Date().toISOString() : null }));
  if (status === 'accepted') {
    must(await admin.from('library_shares').upsert({ owner_user_id: friendId, friend_user_id: userId, visible: true, updated_at: new Date().toISOString() }, { onConflict: 'owner_user_id,friend_user_id' }));
    await openFriendLibrary(admin, friendId);
  }
}

async function shareBooks(admin, userId, friend, count) {
  const rows = await pairRows(admin, userId, [friend.id]);
  if (!rows.some((row) => row.status === 'accepted')) await setFriendship(admin, userId, friend.id, 'accepted');
  const columns = 'id,title,author,isbn,publisher,language,publication_year,media_type,series,issue_number';
  let library = await libraryRows(admin, friend.id, columns);
  if (library.length < count) {
    await addSampleBooks(admin, friend.id, TEST_FRIEND_BOOKS, { tag: false });
    library = await libraryRows(admin, friend.id, columns);
  }
  const picked = library.map((book) => ({ book, sort: Math.random() })).sort((a, b) => a.sort - b.sort).slice(0, count).map((item) => item.book);
  const share = must(await admin.from('book_shares').insert({ sender_user_id: friend.id, recipient_user_id: userId, message: count > 1 ? friend.message : '' }).select('id').single());
  must(await admin.from('book_share_items').insert(picked.map((book, index) => ({ share_id: share.id, ...shareItem(book, index + 1) }))));
  return picked.length;
}

async function clearSocial(admin, userId) {
  const friends = await testFriends(admin, userId, { create: false });
  const ids = friends.map((friend) => friend.id);
  if (!ids.length) return 0;
  const rows = await pairRows(admin, userId, ids);
  await Promise.all([
    rows.length ? admin.from('friendships').delete().in('id', rows.map((row) => row.id)).then(must) : null,
    admin.from('book_shares').delete().in('sender_user_id', ids).eq('recipient_user_id', userId).then(must),
    admin.from('book_shares').delete().eq('sender_user_id', userId).in('recipient_user_id', ids).then(must),
    admin.from('library_shares').delete().in('owner_user_id', ids).eq('friend_user_id', userId).then(must),
    admin.from('library_shares').delete().eq('owner_user_id', userId).in('friend_user_id', ids).then(must),
  ]);
  return friends.length;
}

// Back to a brand-new account: empty library, no friends, every tutorial and the Terms
// prompt again. In safe mode (the owner) only sample books, test friends and tours go;
// real books, tags, settings and the Terms acceptance stay.
async function resetAccount(admin, userId, { safe = false } = {}) {
  const removed = await removeBooks(admin, userId, 'all', { safe });
  await clearSocial(admin, userId);
  if (!safe) {
    must(await admin.from('tags').delete().eq('user_id', userId));
    must(await admin.from('categories').delete().eq('user_id', userId));
    must(await admin.from('social_preferences').delete().eq('user_id', userId));
    must(await admin.auth.admin.updateUserById(userId, { user_metadata: { legal_version: null, legal_accepted_at: null } }));
  }
  must(await admin.from('profiles').update({ onboarding_completed: false, onboarding_completed_at: null, seen_tours: [], last_seen_release: null }).eq('user_id', userId));
  return removed;
}

async function status(admin, userId, safe) {
  const [friends, books] = await Promise.all([testFriends(admin, userId, { create: false }), bookCount(admin, userId)]);
  const rows = await pairRows(admin, userId, friends.map((friend) => friend.id));
  const states = friends.map((friend) => {
    const mine = rows.filter((row) => otherSide(row, userId) === friend.id);
    return { slot: friend.slot, username: friend.username, relation: mine.some((row) => row.status === 'accepted') ? 'friends' : mine.length ? 'pending' : 'none' };
  });
  return { books, maxBooks: MAX_TESTER_BOOKS, friends: states, safe };
}

export async function handleTesterRequest(request) {
  if (request.method !== 'GET' && !sameCommunityOrigin(request)) return json({ error: 'Request denied.' }, 403);
  try {
    const { admin, userId, safe } = await testerContext();
    if (request.method === 'GET') return json(await status(admin, userId, safe));
    const body = await request.json().catch(() => null);
    const action = body?.action;
    const friendFor = async (slot) => {
      const friend = (await testFriends(admin, userId)).find((item) => item.slot === Number(slot));
      if (!friend) throw new TesterError('Choose a test friend.');
      return friend;
    };
    let done;
    if (action === 'add-books') {
      const count = clampCount(body.count, MAX_ADD_AT_ONCE);
      if (!count) throw new TesterError('Enter how many books to add.');
      done = { added: await addSampleBooks(admin, userId, count, { tag: !safe }) };
    } else if (action === 'remove-books') {
      const count = body.count === 'all' ? 'all' : clampCount(body.count, MAX_TESTER_BOOKS);
      if (!count) throw new TesterError('Enter how many books to remove.');
      done = { removed: await removeBooks(admin, userId, count, { safe }) };
    } else if (action === 'friend-request') {
      const friend = await friendFor(body.slot);
      await setFriendship(admin, userId, friend.id, 'pending');
      done = { requested: friend.username };
    } else if (action === 'make-friends') {
      const friends = await testFriends(admin, userId);
      await Promise.all(friends.map((friend) => setFriendship(admin, userId, friend.id, 'accepted')));
      done = { friends: friends.length };
    } else if (action === 'share-books') {
      done = { shared: await shareBooks(admin, userId, await friendFor(body.slot), clampCount(body.count, 20) || 1) };
    } else if (action === 'clear-friends') {
      done = { cleared: await clearSocial(admin, userId) };
    } else if (action === 'reset') {
      done = { removed: await resetAccount(admin, userId, { safe }) };
    } else throw new TesterError('Unknown tester action.');
    return json({ ...done, status: await status(admin, userId, safe) });
  } catch (error) {
    if (error instanceof TesterError) return json({ error: error.message }, error.status);
    console.error('[Tester] Request failed', { code: String(error?.code || 'unknown').slice(0, 20) });
    return json({ error: 'That didn’t work. Try again.' }, 503);
  }
}

// Owner only: list tester accounts, and turn Tester on or off for a username.
export async function handleTesterAdminRequest(request) {
  if (request.method !== 'GET' && !sameCommunityOrigin(request)) return json({ error: 'Request denied.' }, 403);
  const { user, isAdmin } = await feedbackSession();
  if (!user || !isAdmin) return json({ error: 'Not found.' }, 404);
  const admin = createServiceAdminClient();
  if (!admin) return json({ error: 'Unavailable.' }, 503);
  try {
    if (request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const username = String(body?.username || '').trim().slice(0, 64);
      const resolved = isValidUsername(username) ? await resolveUsernameUserId(username) : { userId: null };
      if (resolved.error) throw resolved.error;
      if (!resolved.userId) return json({ error: 'No account has that username.' }, 404);
      const target = must(await admin.auth.admin.getUserById(resolved.userId))?.user;
      if (!target || target.id === user.id || target.id === ownerId()) return json({ error: 'Your own account already has Tester tools in its account menu.' }, 400);
      if (target.app_metadata?.test_friend_of) return json({ error: 'That is a built-in test friend.' }, 400);
      const enabled = body.enabled === true;
      must(await admin.auth.admin.updateUserById(target.id, { app_metadata: { tester: enabled } }));
      if (!enabled) {
        // Turning Tester off removes that tester's test friends (and with them their
        // requests, shares and libraries).
        for (const friend of await testFriends(admin, target.id, { create: false })) must(await admin.auth.admin.deleteUser(friend.id));
      }
    }
    const testers = [];
    for (let page = 1; page <= 10; page += 1) {
      const { users } = must(await admin.auth.admin.listUsers({ page, perPage: 200 }));
      testers.push(...users.filter((item) => isTesterUser(item)));
      if (users.length < 200) break;
    }
    const profiles = testers.length ? must(await admin.from('profiles').select('user_id,username').in('user_id', testers.map((item) => item.id))) : [];
    const names = new Map(profiles.map((item) => [item.user_id, item.username]));
    return json({ testers: testers.map((item) => ({ username: names.get(item.id) || '(no username)' })).sort((a, b) => a.username.localeCompare(b.username)) });
  } catch {
    return json({ error: 'That didn’t work. Try again.' }, 503);
  }
}
