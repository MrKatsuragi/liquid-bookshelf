import { privateJson as json } from '../server/private-json.js';
import { hydrateSocialImages } from './assets.js';
import { socialPageCursor, applySocialCursor, nextSocialPage } from './pagination.js';
import { readSocialAction, SocialInputError, socialBackendEnabled } from './request.js';
import { preserveAcceptedCovers } from './durable-covers.js';

const publicIdentity = row => ({
  id: row.user_id,
  username: row.username || 'Reader',
  avatarId: row.profile_avatar_id || ''
});

async function identities(client, ids) {
  if (!ids.length) return [];
  const result = await client.rpc('social_identities', {
    user_ids: [...new Set(ids)]
  });
  if (result.error) throw result.error;
  return (result.data || []).map(publicIdentity);
}

// The session adapter validates auth on the server. Participant RLS and

// transaction RPCs remain the access boundary; the service client is used only

// after acceptance, to resolve already-authorized cover descriptors.

export async function handleSocialRequest(request, {
  environment,
  session,
  admin,
  externalCover,
  optimizeCover
}) {
  const url = new URL(request.url);
  if (!socialBackendEnabled(environment, url.hostname)) return json({
    available: false,
    error: 'Social backend is not enabled.'
  }, 503);
  if (request.method === 'POST' && request.headers.get('origin') !== url.origin) return json({
    error: 'Request denied.'
  }, 403);
  try {
    const {
      client,
      user
    } = await session();
    if (!client || !user) return json({
      error: 'Sign in required.'
    }, 401);
    if (request.method === 'GET') {
      const cursor = socialPageCursor(url);
      if (url.searchParams.get('view') === 'inbox') {
        const result = await applySocialCursor(client.from('book_shares').select('id,sender_user_id,message,created_at,book_share_items(position,book)', cursor ? {} : {
          count: 'exact'
        }).eq('recipient_user_id', user.id).eq('status', 'pending'), cursor).order('created_at', {
          ascending: false
        }).order('id', {
          ascending: false
        }).limit(20);
        if (result.error) throw result.error;
        const recommendations = result.data || [];
        const users = await identities(client, recommendations.map(item => item.sender_user_id));
        await hydrateSocialImages(client, {
          users,
          inbox: recommendations
        });
        return json({
          recommendations,
          users,
          total: !cursor && Number.isSafeInteger(result.count) ? result.count : null,
          next: nextSocialPage(recommendations, 20, !cursor ? result.count : null)
        });
      }
      if (url.searchParams.has('library')) {
        const friendId = url.searchParams.get('library');
        const beforeCreated = cursor?.before || null;
        const beforeId = cursor?.beforeId || null;
        const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
        if (!uuid.test(friendId || '') || (Boolean(beforeCreated) !== Boolean(beforeId)) || (beforeId && !uuid.test(beforeId)) || (beforeCreated && !/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/.test(beforeCreated))) throw new SocialInputError('Invalid library page');
        const result = await client.rpc('social_friend_library', {
          friend_id: friendId,
          before_created: beforeCreated,
          before_id: beforeId
        });
        if (result.error) throw result.error;
        const books = result.data || [];
        const last = books.at(-1);
        await hydrateSocialImages(client, {
          library: books,
          friendId
        });
        return json({
          books,
          readOnly: true,
          next: books.length === 40 ? {
            before: last.created_at,
            beforeId: last.id
          } : null
        });
      }
      const query = (url.searchParams.get('q') || '').trim();
      let result;
      if (url.searchParams.has('q')) {
        if (query.length < 3 || query.length > 32 || !/^[\p{L}\p{N}_.-]+$/u.test(query)) throw new SocialInputError('Enter at least three username characters.');
        result = await client.rpc('social_search_readers', {
          query
        });
        if (result.error) throw result.error;
        const users = (result.data || []).map(publicIdentity);
        await hydrateSocialImages(client, {
          users
        });
        return json({
          users,
          friendships: (result.data || []).filter(row => row.friendship_id).map(row => ({
            id: row.friendship_id,
            status: row.friendship_status,
            requester_user_id: row.requester_user_id,
            recipient_user_id: row.requester_user_id === user.id ? row.user_id : user.id
          }))
        });
      }
      result = await applySocialCursor(client.from('friendships').select('id,requester_user_id,recipient_user_id,status,created_at,accepted_at'), cursor).order('created_at', {
        ascending: false
      }).order('id', {
        ascending: false
      }).limit(40);
      if (result.error) throw result.error;
      const friendships = result.data || [];
      const friendIds = friendships.map(item => item.requester_user_id === user.id ? item.recipient_user_id : item.requester_user_id);
      // Recent book shares either way (RLS returns only the reader's own) order Friends by last activity.
      const [users, preferences, shares, recentShares] = await Promise.all([identities(client, friendIds), client.from('social_preferences').select('library_visible').eq('user_id', user.id).maybeSingle(), friendIds.length ? client.from('library_shares').select('friend_user_id,visible').eq('owner_user_id', user.id).in('friend_user_id', friendIds) : Promise.resolve({
        data: [],
        error: null
      }), cursor || !friendIds.length ? Promise.resolve({
        data: [],
        error: null
      }) : client.from('book_shares').select('sender_user_id,recipient_user_id,created_at,responded_at').order('created_at', {
        ascending: false
      }).limit(200)]);
      if (preferences.error) throw preferences.error;
      await hydrateSocialImages(client, {
        users
      });
      return json({
        friendships,
        users,
        libraryShares: libraryShareMap(friendIds, preferences.data?.library_visible, shares.error ? [] : shares.data),
        lastActivity: socialLastActivity(user.id, friendships, recentShares.error ? [] : recentShares.data),
        next: nextSocialPage(friendships, 40)
      });
    }
    if (request.method !== 'POST') return json({
      error: 'Method not allowed.'
    }, 405);
    const input = await readSocialAction(request);
    let result;
    if (input.action === 'send-share') result = await client.rpc('social_send_share', {
      recipient_id: input.recipientId,
      book_ids: input.bookIds,
      note: input.message,
      idempotency_key: input.idempotencyKey
    });else if (input.action === 'accept-share') result = await client.rpc('social_accept_share', {
      share_id: input.targetId,
      positions: input.positions
    });else if (input.action === 'ignore-share') result = await client.rpc('social_ignore_share', {
      share_id: input.targetId
    });else if (input.action === 'privacy') result = await client.from('library_shares').upsert({
      owner_user_id: user.id,
      friend_user_id: input.targetId,
      visible: input.visible,
      updated_at: new Date().toISOString()
    }, {
      onConflict: 'owner_user_id,friend_user_id'
    }).select('friend_user_id,visible').single();else {
      result = await client.rpc('social_friendship_action', {
        action: input.action,
        target_id: input.targetId
      });
      if (!result.error && ['request', 'accept'].includes(input.action)) await shareLibraryByDefault(client, user.id, input);
    }
    if (result.error) throw result.error;
    if (input.action === 'accept-share') {
      const accepted = [...(result.data?.added || []), ...(result.data?.recovered || [])];
      try {
        const preserved = await preserveAcceptedCovers({
          client,
          admin: admin ? await admin() : null,
          userId: user.id,
          books: accepted,
          optimizeCover,
          externalCover
        });
        for (const book of accepted) Object.assign(book, preserved.get(book.id) || {});
      } catch {/* Durable copies are best effort. */}
      try {
        await hydrateSocialImages(client, {
          accepted: accepted.filter(book => !book.cover_path && !book.cover_url)
        });
      } catch {/* Cover enrichment must not turn a committed acceptance into a failed response. */}
    }
    return json({
      result: result.data
    });
  } catch (error) {
    if (error instanceof SocialInputError) return json({
      error: error.message
    }, 400);
    if (error?.code === '42501') return json({
      error: 'Action unavailable.'
    }, 403);
    if (error?.code === '22023') return json({
      error: 'Invalid recipient.'
    }, 400);
    if (error?.code === 'P0001') return json({
      error: 'Please try again later.'
    }, 429);
    return json({
      error: 'Social backend is awaiting setup.'
    }, 503);
  }
}

// Each friend's view of the owner's library: the per-friend choice, else the old global

// setting, else private (matches social_private.library_visible_to).

export function libraryShareMap(friendIds = [], globalVisible = false, rows = []) {
  const explicit = new Map((rows || []).map(row => [row.friend_user_id, Boolean(row.visible)]));
  return Object.fromEntries(friendIds.map(id => [id, explicit.has(id) ? explicit.get(id) : Boolean(globalVisible)]));
}

// New friendships start shared. An existing explicit choice is kept; failures (or a

// database without per-friend sharing yet) leave the friendship itself untouched.

async function shareLibraryByDefault(client, ownerId, input) {
  try {
    let friendId = input.targetId;
    if (input.action === 'accept') {
      const row = await client.from('friendships').select('requester_user_id,recipient_user_id').eq('id', input.targetId).maybeSingle();
      friendId = row.data ? (row.data.requester_user_id === ownerId ? row.data.recipient_user_id : row.data.requester_user_id) : null;
    }
    if (friendId && friendId !== ownerId) await client.from('library_shares').upsert({
      owner_user_id: ownerId,
      friend_user_id: friendId,
      visible: true
    }, {
      onConflict: 'owner_user_id,friend_user_id',
      ignoreDuplicates: true
    });
  } catch {/* Best effort. */}
}

// Newest of: becoming friends, or a book sent or answered between the two readers.

export function socialLastActivity(ownerId, friendships = [], shares = []) {
  const last = {};
  const note = (id, ...times) => {
    for (const time of times) {
      if (time && (!last[id] || time > last[id])) last[id] = time;
    }
  };
  for (const item of friendships) note(item.requester_user_id === ownerId ? item.recipient_user_id : item.requester_user_id, item.accepted_at, item.created_at);
  for (const share of shares || []) note(share.sender_user_id === ownerId ? share.recipient_user_id : share.sender_user_id, share.created_at, share.responded_at);
  return last;
}
