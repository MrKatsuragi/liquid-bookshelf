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

// Decorative neighbours for the shelf: other books from the same library, stable
// for the day, alternating left and right of the featured books (depth 1 is nearest).
export function shelfFillers({ books = [], exclude = [], dateKey, perSide = 5 }) {
  const skip = new Set(exclude);
  const picked = books.filter((book) => usable(book) && !skip.has(book.id))
    .sort((a, b) => hash(`${dateKey}:filler:${a.id}`) - hash(`${dateKey}:filler:${b.id}`) || String(a.id).localeCompare(String(b.id)))
    .slice(0, perSide * 2);
  const left = [], right = [];
  picked.forEach((book, index) => (index % 2 ? right : left).push({ book, depth: Math.floor(index / 2) + 1 }));
  return { left: left.reverse(), right };
}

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
