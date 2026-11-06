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
      !book.archived_at &&
      // A lent or borrowed copy isn't on the shelf to pick up, so the feed never offers it.
      book.status !== 'lent' &&
      book.status !== 'borrowed'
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

export function lockDailyBook(books, userId, dateKey, storedToday, storedYesterday) {
  if (!userId || !dateKey) return null;
  // A read-status or metadata edit must not change an already chosen book.
  if (storedToday?.user_id === userId && storedToday.local_date === dateKey
    && eligibleDailyBooks(books).some(book => book.id === storedToday.selected_book_id)) return storedToday;
  const all = eligibleDailyBooks(books);
  const unread = all.filter(book => !book.is_read);
  const pool = unread.length ? unread : all;
  if (!pool.length) return null;
  let selected = selectDailyBook(books, userId, dateKey);
  if (pool.length > 1 && storedYesterday?.user_id === userId && selected.id === storedYesterday.selected_book_id) {
    selected = pool[(pool.findIndex(book => book.id === selected.id) + 1) % pool.length];
  }
  return {user_id:userId,local_date:dateKey,selected_book_id:selected.id};
}
