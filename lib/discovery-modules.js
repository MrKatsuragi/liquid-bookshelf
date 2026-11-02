// Picks the discovery shelf for one local day. Each module only ever shows a book
// that actually matches its label, and the choice is stable for the whole day so
// editing a book elsewhere never reshuffles the shelf.

function hash(value) {
  let result = 2166136261;
  for (const character of String(value)) {
    result ^= character.codePointAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function seeded(list, seed) {
  if (!list.length) return null;
  return [...list].sort((a, b) => hash(`${seed}:${a.id}`) - hash(`${seed}:${b.id}`) || String(a.id).localeCompare(String(b.id)))[0];
}

const usable = (book) => book && !book.deleted_at && !book.archived;
const addedAt = (book) => Date.parse(book.created_at || '') || 0;

export function discoveryModules({ dailyBook, books = [], dateKey }) {
  if (!usable(dailyBook)) return [];
  const used = new Set([dailyBook.id]);
  const pool = () => books.filter((book) => usable(book) && !used.has(book.id));
  const modules = [{ id: 'today', book: dailyBook }];
  const take = (id, book) => { if (book) { used.add(book.id); modules.push({ id, book }); } };

  take('again', seeded(pool().filter((book) => book.is_read), `${dateKey}:again`));
  take('shelf', pool().filter((book) => !book.is_read).sort((a, b) => addedAt(a) - addedAt(b) || String(a.id).localeCompare(String(b.id)))[0] || null);
  take('another', seeded(pool().filter((book) => !book.is_read), `${dateKey}:another`) || seeded(pool(), `${dateKey}:another`));
  return modules;
}
