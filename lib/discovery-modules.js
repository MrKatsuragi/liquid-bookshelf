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
// Featured books must be on the shelf: lent and borrowed copies stay out of the feed.
const featurable = (book) => usable(book) && book.status !== 'lent' && book.status !== 'borrowed';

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

// Today's Pick and Read Again come from the reader's own shelf; Hot Topics are new
// releases fetched online (one per language), appended in the order given.
export function discoveryModules({ dailyBook, books = [], dateKey, hotBooks = [] }) {
  if (!usable(dailyBook)) return [];
  const used = new Set([dailyBook.id]);
  const pool = () => books.filter((book) => usable(book) && !used.has(book.id));
  const modules = [{ id: 'today', book: dailyBook }];
  const take = (id, book) => { if (book) { used.add(book.id); modules.push({ id, book }); } };

  take('again', seeded(pool().filter((book) => featurable(book) && book.is_read), `${dateKey}:again`));
  for (const book of hotBooks) if (book?.external && book.title) modules.push({ id: 'hot', book });
  return modules;
}
