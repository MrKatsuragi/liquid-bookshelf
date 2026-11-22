import { privateJson as json } from '@/lib/server/private-json';
import { demoCommunity } from '@/lib/community/demo';
import { feedbackSession } from '@/lib/server/feedback-session';
import { canonicalBook, previewDemoAllowed, safePublicProfile, validRating } from '@/lib/community/model';
import { communityAvatars } from '@/lib/server/community-avatars';
import { CommunityInputError, readCommunityBody, sameCommunityOrigin } from '@/lib/community/request';
import { createRateLimiter } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
// One account can't flood a book's comments: 5 a minute (kept per server instance, a backstop).
const commentsPerUser = createRateLimiter({ limit: 5, windowMs: 60 * 1000 });

// On wherever the server flag is set, Production included (v3.0.0).

function enabled() {
  return process.env.LIQUID_BOOKSHELF_COMMUNITY_ENABLED === 'true';
}

export async function GET(request) {
  const {
    client,
    user
  } = await feedbackSession();
  if (!user) return json({
    error: 'Sign in to view community.'
  }, 401);
  const url = new URL(request.url);
  const key = url.searchParams.get('key') || '';
  if (!/^(isbn13:|provider:|metadata:)/.test(key) || key.length > 1200) return json({
    error: 'Invalid book identity.'
  }, 400);
  if (!enabled()) {
    const demo = previewDemoAllowed({
      vercelEnv: process.env.VERCEL_ENV,
      nodeEnv: process.env.NODE_ENV,
      hostname: url.hostname
    });
    return json(demo ? demoCommunity(key) : {
      demo: false,
      available: false,
      myRating: null,
      summary: {
        average: null,
        count: 0
      },
      hasOlder: false,
      comments: []
    });
  }
  try {
    const {
      data: entity,
      error
    } = await client.from('public_book_entities').select('id').eq('canonical_key', key).maybeSingle();
    if (error) throw error;
    if (!entity) return json({
      available: true,
      demo: false,
      myRating: null,
      summary: {
        average: null,
        count: 0
      },
      comments: [],
      hasOlder: false
    });
    let query = client.from('public_book_comments').select('id,user_id,body,created_at').eq('public_book_id', entity.id).order('created_at', {
      ascending: false
    }).order('id', {
      ascending: false
    }).limit(31);
    const before = url.searchParams.get('before');
    const beforeId = url.searchParams.get('beforeId');
    if (before) {
      if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/.test(before) || !/^[a-f0-9-]{36}$/i.test(beforeId || '')) return json({
        error: 'Invalid page.'
      }, 400);
      query = query.or(`created_at.lt.${before},and(created_at.eq.${before},id.lt.${beforeId})`);
    }
    const [comments, summary, mine] = await Promise.all([query, client.rpc('community_rating_summary', {
      book_id: entity.id
    }), client.from('public_book_ratings').select('rating').eq('public_book_id', entity.id).eq('user_id', user.id).maybeSingle()]);
    if (comments.error || summary.error || mine.error) throw comments.error || summary.error || mine.error;
    const rows = comments.data.slice(0, 30).reverse();
    const profiles = rows.length ? await client.rpc('community_profiles', {
      user_ids: [...new Set(rows.map(row => row.user_id))]
    }) : {
      data: []
    };
    if (profiles.error) throw profiles.error;
    const identities = new Map((profiles.data || []).map(profile => [profile.user_id, safePublicProfile(profile)]));
    const avatars = await communityAvatars(rows.map(row => row.user_id));
    return json({
      available: true,
      demo: false,
      myRating: mine.data ? Number(mine.data.rating) : null,
      summary: {
        count: Number(summary.data?.[0]?.count || 0),
        average: summary.data?.[0]?.average == null ? null : Number(summary.data[0].average)
      },
      hasOlder: comments.data.length > 30,
      comments: rows.map(({
        user_id,
        ...row
      }) => ({
        ...row,
        isOwn: user_id === user.id,
        profile: {
          ...(identities.get(user_id) || safePublicProfile()),
          avatarUrl: avatars.get(user_id) || ''
        }
      }))
    });
  } catch {
    return json({
      error: 'Community is awaiting database setup.'
    }, 503);
  }
}

export async function DELETE(request) {
  if (!sameCommunityOrigin(request)) return json({
    error: 'Request denied.'
  }, 403);
  const {
    client,
    user
  } = await feedbackSession();
  if (!user) return json({
    error: 'Sign in to delete.'
  }, 401);
  if (!enabled()) return json({
    error: 'Preview demo cannot delete comments.'
  }, 503);
  try {
    const input = await readCommunityBody(request);
    if (typeof input?.commentId !== 'string' || !/^[a-f0-9-]{36}$/i.test(input.commentId)) return json({
      error: 'Invalid comment.'
    }, 400);
    // The user_id filter is in addition to the comments_delete RLS policy.
    const removed = await client.from('public_book_comments').delete().eq('id', input.commentId).eq('user_id', user.id).select('id');
    if (removed.error) throw removed.error;
    if (!removed.data?.length) return json({
      error: 'Comment not found.'
    }, 404);
    return json({
      deleted: true
    });
  } catch (error) {
    if (error instanceof CommunityInputError) return json({
      error: error.message
    }, error.status);
    return json({
      error: 'Could not delete the comment. Try again.'
    }, 503);
  }
}

export async function POST(request) {
  if (!sameCommunityOrigin(request)) return json({
    error: 'Request denied.'
  }, 403);
  const {
    client,
    user
  } = await feedbackSession();
  if (!user) return json({
    error: 'Sign in to post.'
  }, 401);
  if (!enabled()) return json({
    error: 'Preview demo cannot save ratings or comments.'
  }, 503);
  try {
    const input = await readCommunityBody(request);
    const entity = canonicalBook({
      ...input?.entity,
      isbn: input?.entity?.isbn13 || input?.entity?.isbn10
    });
    // Reconstruct and verify client identity instead of trusting an arbitrary supplied key.
    if (!entity || entity.canonical_key !== input.entity?.canonical_key) return json({
      error: 'Choose a book with a stable identifier.'
    }, 400);
    if (input.action === 'rating' ? !validRating(input.rating) : input.action !== 'comment' || typeof input.body !== 'string' || !input.body.trim() || input.body.trim().length > 1000) return json({
      error: 'Invalid rating or comment.'
    }, 400);
    if (input.action === 'comment' && commentsPerUser.hit(user.id)) return json({
      error: 'You are commenting too quickly. Please wait a moment.'
    }, 429);
    let found = await client.from('public_book_entities').select('id').eq('canonical_key', entity.canonical_key).maybeSingle();
    if (found.error) throw found.error;
    if (input.action === 'rating' && input.rating === 0) {
      // Clearing: nothing to delete (and no entity to create) when the book has no public entity yet.
      if (!found.data) return json({
        rating: null,
        summary: {
          average: null,
          count: 0
        }
      });
      const removed = await client.from('public_book_ratings').delete().eq('public_book_id', found.data.id).eq('user_id', user.id);
      if (removed.error) throw removed.error;
      const summary = await client.rpc('community_rating_summary', {
        book_id: found.data.id
      });
      return json({
        rating: null,
        summary: summary.error ? null : {
          average: summary.data[0].average == null ? null : Number(summary.data[0].average),
          count: Number(summary.data[0].count)
        }
      });
    }
    if (!found.data) {
      const insert = Object.fromEntries(['canonical_key', 'isbn13', 'isbn10', 'title', 'author', 'publisher', 'language', 'provider_identifiers'].map(key => [key, entity[key]]));
      const created = await client.from('public_book_entities').insert(insert).select('id').single();
      if (created.error && created.error.code !== '23505') throw created.error;
      found = created.error ? await client.from('public_book_entities').select('id').eq('canonical_key', entity.canonical_key).single() : created;
    }
    if (found.error || !found.data) throw found.error || new Error();
    if (input.action === 'rating') {
      const existing = await client.from('public_book_ratings').select('id').eq('public_book_id', found.data.id).eq('user_id', user.id).maybeSingle();
      if (existing.error) throw existing.error;
      const saved = existing.data ? await client.from('public_book_ratings').update({
        rating: input.rating
      }).eq('id', existing.data.id) : await client.from('public_book_ratings').insert({
        public_book_id: found.data.id,
        user_id: user.id,
        rating: input.rating
      });
      if (saved.error) throw saved.error;
      const summary = await client.rpc('community_rating_summary', {
        book_id: found.data.id
      });
      return json({
        rating: input.rating,
        summary: summary.error ? null : {
          average: Number(summary.data[0].average),
          count: Number(summary.data[0].count)
        }
      });
    }
    const saved = await client.from('public_book_comments').insert({
      public_book_id: found.data.id,
      user_id: user.id,
      body: input.body.trim()
    }).select('id,body,created_at').single();
    if (saved.error) throw saved.error;
    const profile = await client.rpc('community_profiles', {
      user_ids: [user.id]
    });
    return json({
      comment: {
        ...saved.data,
        isOwn: true,
        profile: safePublicProfile(profile.data?.[0])
      }
    });
  } catch (error) {
    if (error instanceof CommunityInputError) return json({
      error: error.message
    }, error.status);
    return json({
      error: error?.code === 'P0001' ? 'Please wait a few seconds before posting again.' : 'Could not save community content. Try again.'
    }, error?.code === 'P0001' ? 429 : 503);
  }
}
