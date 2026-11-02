// Maps a pointer x position to a half-star rating using the bounding box of the stars themselves
// (first star's left edge to last star's right edge). Left of the stars by more than `threshold`
// (after the pointer really moved) means 0, which clears the rating; right of them clamps to 5.
export function ratingFromPointer(clientX, rect, threshold = 6, allowZero = false) {
  if (!rect || !(rect.width > 0)) return 0.5;
  if (allowZero && clientX < rect.left - threshold) return 0;
  const half = Math.ceil(((clientX - rect.left) / (rect.width / 5)) * 2) / 2;
  return Math.max(0.5, Math.min(5, half));
}
