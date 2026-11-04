// Google Books' public rating from a volumes response: the most-rated matching volume wins
// (Google sometimes lists an edition twice); unrated volumes are ignored.
export function googleRating(payload) {
  const best = (payload?.items || []).map((item) => item.volumeInfo || {})
    .filter((info) => Number(info.ratingsCount) > 0 && Number.isFinite(Number(info.averageRating)))
    .sort((a, b) => Number(b.ratingsCount) - Number(a.ratingsCount))[0];
  return best ? { average: Number(best.averageRating), count: Number(best.ratingsCount), source: 'Google Books' } : { average: null, count: 0, source: 'Google Books' };
}
