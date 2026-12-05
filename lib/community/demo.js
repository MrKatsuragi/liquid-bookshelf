export function communityMode(demo) { return demo ? 'demo' : 'live'; }

export function demoCommunity(key) {
  let hash = 2166136261;
  for (const character of key) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
  const names = ['Bookworm', 'ShelfReader', 'PageTurner', 'Reader42'];
  return {
    mode: 'demo', demo: true, available: true, myRating: null,
    summary: { average: (28 + hash % 22) / 10, count: 41 + (hash >>> 8) % 294 }, hasOlder: false,
    comments: names.map((username, index) => ({
      id: `demo-${index}`, isFriend: username === 'Bookworm',
      rating: [4, 5, null, 3.5][index], likes: [12, 48, 3, 0][index], likedByMe: false, spoiler: index === 1,
      body: ['I kept thinking about this one after the last page.', 'The writing rewards a slow read.', 'A thoughtful choice for a quiet weekend.', 'This belongs on a reread shelf.'][index],
      created_at: `2026-09-17T${12 + index}:0${index}:00Z`,
      profile: { username, avatarId: ['male-1', 'female-2', 'female-2', 'male-3'][index] },
    })),
  };
}

export function demoRatingSummary(summary, rating, previousRating = null) {
  if (!rating) {
    if (!previousRating) return summary;
    const count = Math.max(0, summary.count - 1);
    return { count, average: count ? (summary.average * summary.count - previousRating) / count : null };
  }
  if (previousRating) return { count: summary.count, average: (summary.average * summary.count - previousRating + rating) / summary.count };
  return { count: summary.count + 1, average: (summary.average * summary.count + rating) / (summary.count + 1) };
}
