// Phone Home: which chip is on, and the books for the rows above the grid.
// Phones show 12 per row; computers have room for more and pass a bigger limit.
export const ROW_SIZE = 12;
export const DESK_ROW_SIZE = 36;

// Chip id -> which existing filter it sets (Read/Unread are readFilter, Lent/Borrowed ownership).
export const HOME_CHIPS = [
  ['all', 'homeChipAll'],
  ['unread', 'unread'],
  ['read', 'read'],
  ['lent', 'lent'],
  ['borrowed', 'borrowed'],
];

export function activeHomeChip(readFilter, activeTab) {
  if (activeTab === 'lent' || activeTab === 'borrowed') return readFilter === 'all' ? activeTab : '';
  if (activeTab !== 'all') return '';
  return readFilter === 'all' ? 'all' : readFilter;
}

export function homeRows(books, limit = ROW_SIZE) {
  const recent = [...books]
    .filter((book) => book.created_at)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, limit);
  // Suggested by friends lists only what is still to read; a book you have read leaves the row.
  const suggested = books.filter((book) => (book.status === 'suggested' || book.preview_suggested) && !book.is_read).slice(0, limit);
  return { recent, suggested };
}
