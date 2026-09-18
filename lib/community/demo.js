export function demoCommunity(key) {
  let hash = 2166136261;
  for (const character of key) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
  return { demo: true, available: false, myRating: null, summary: { average: (28 + hash % 22) / 10, count: 5 + (hash >>> 8) % 346 }, hasOlder: false,
    comments: ['Bookworm', 'ShelfReader', 'PageTurner', 'Reader42'].map((username, index) => ({ id: `demo-${index}`, body: ['A fictional reader stopping by the bookshelf.', 'Preview example: a good conversation starts with a book.', 'Synthetic comment to preview the reading room.', 'Demo reader checking the layout on a phone.'][index], created_at: `2026-09-17T12:0${index}:00Z`, profile: { username, avatarId: ['male-1', 'female-2', 'male-3', 'female-1'][index] } })) };
}
export function demoRatingSummary(summary, rating) {
  return { count: summary.count + 1, average: (summary.average * summary.count + rating) / (summary.count + 1) };
}
