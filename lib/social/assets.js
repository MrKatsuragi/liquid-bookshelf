const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);

export function socialImageUrl(ref) {
  if (!uuid(ref?.target) || !['avatar', 'library', 'share', 'accepted'].includes(ref.kind)) return '';
  const query = new URLSearchParams({
    kind: ref.kind,
    target: ref.target
  });
  if (ref.kind === 'library') {
    if (!uuid(ref.book)) return '';
    query.set('book', ref.book);
  }
  if (ref.kind === 'share') {
    if (!Number.isInteger(ref.position) || ref.position < 1 || ref.position > 20) return '';
    query.set('position', String(ref.position));
  }
  return '/api/social/image?' + query;
}

export function isSocialImageUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('/api/social/image?')) return false;
  try {
    const url = new URL(value, 'http://localhost');
    const ref = {
      kind: url.searchParams.get('kind'),
      target: url.searchParams.get('target'),
      book: url.searchParams.get('book'),
      position: Number(url.searchParams.get('position'))
    };
    return socialImageUrl(ref) === value;
  } catch {
    return false;
  }
}

// Versions are requested in one bounded RPC for the metadata page. No private

// paths, signed URLs, image bytes or service credentials reach this projection.

export async function hydrateSocialImages(client, {
  users = [],
  library = [],
  friendId,
  inbox = [],
  accepted = []
} = {}) {
  const refs = [];
  const targets = [];
  for (const user of users) {
    refs.push({
      kind: 'avatar',
      target: user.id
    });
    targets.push({
      value: user,
      avatar: true
    });
  }
  for (const book of library) {
    refs.push({
      kind: 'library',
      target: friendId,
      book: book.id
    });
    targets.push({
      value: book
    });
  }
  for (const share of inbox) for (const item of share.book_share_items || []) {
    refs.push({
      kind: 'share',
      target: share.id,
      position: item.position
    });
    targets.push({
      value: item.book
    });
  }
  for (const book of accepted) {
    refs.push({
      kind: 'accepted',
      target: book.id
    });
    targets.push({
      value: book,
      accepted: true
    });
  }
  if (!refs.length) return;
  const result = await client.rpc('social_image_revisions', {
    refs
  });
  if (result.error) throw result.error;
  const versions = new Map((Array.isArray(result.data) ? result.data : []).map(ref => [socialImageUrl(ref), ref.revision]));
  for (let i = 0; i < refs.length; i++) {
    const url = socialImageUrl(refs[i]);
    const revision = versions.get(url);
    const target = targets[i];
    if (!url || !/^[a-f0-9]{32}$/.test(revision || '')) continue;
    if (target.avatar) {
      target.value.avatarUrl = url;
      target.value.avatarVersion = revision;
    } else if (target.accepted) {
      target.value.social_cover_url = url;
      target.value.social_cover_version = revision;
    } else {
      target.value.cover_url = url;
      target.value.cover_version = revision;
    }
  }
}
