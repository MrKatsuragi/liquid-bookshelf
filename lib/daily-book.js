export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function previousLocalDateKey(date = new Date()) {
  const previous = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return localDateKey(previous);
}

export function stableDailyHash(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function eligibleDailyBooks(books = []) {
  return books
    .filter((book) => (
      book?.id &&
      String(book.title || '').trim() &&
      String(book.author || '').trim() &&
      !book.deleted_at &&
      !book.archived_at
    ))
    .sort((left, right) => String(left.id).localeCompare(String(right.id)));
}

export function selectDailyBook(books, userId, dateKey, previousDateKey) {
  const allEligible = eligibleDailyBooks(books);
  const unread = allEligible.filter((book) => !book.is_read);
  const eligible = unread.length > 0 ? unread : allEligible;
  if (!userId || !dateKey || eligible.length === 0) return null;

  let index = stableDailyHash(`${userId}:${dateKey}`) % eligible.length;
  if (eligible.length > 1 && previousDateKey) {
    const previousIndex = stableDailyHash(`${userId}:${previousDateKey}`) % eligible.length;
    if (index === previousIndex) index = (index + 1) % eligible.length;
  }
  return eligible[index];
}
