import seedBooks from './seed-books.json' with { type: 'json' };

// Tester tools (components/tester-tools.js, lib/server/tester.js): a tester account can fill
// its library from this sample, empty it, and get requests and shared books from three
// built-in test friends. Nothing here touches an account that is not marked as a tester.
export const SEED_BOOKS = seedBooks;
export const MAX_TESTER_BOOKS = 1500;
export const MAX_ADD_AT_ONCE = 300;
export const TEST_FRIEND_BOOKS = 24;
export const TESTER_TAGS = ['Favourites', 'Book club', 'Gift ideas'];

export const TEST_FRIENDS = [
  { slot: 1, name: 'mira', avatarId: 'female-1', message: 'You have to read these!' },
  { slot: 2, name: 'deniz', avatarId: 'male-2', message: 'Bunları çok sevdim, sen de oku.' },
  { slot: 3, name: 'jonas', avatarId: 'male-1', message: 'Die musst du lesen.' },
];

const lentNames = ['Mira', 'Deniz', 'Jonas', 'Elif', 'Sam'];

export const bookKey = (book) => `${String(book.title || '').trim().toLowerCase()}|${String(book.author || '').trim().toLowerCase()}`;

// A row the Tester tools added: a seed title (or a numbered copy of one) with that seed's
// own author and cover. On the owner's account only these are ever removed.
const seedByKey = new Map(SEED_BOOKS.map((book) => [bookKey(book), book]));
export function isSampleBook(row) {
  const title = String(row?.title || '').replace(/ \(copy \d+\)$/, '');
  const seed = seedByKey.get(bookKey({ title, author: row?.author }));
  return Boolean(seed && row.cover_url === seed.cover_url);
}
// The test friend's fixed identity for one tester. The username stays under 32 characters
// and the address is on a reserved domain, so no email is ever sent.
export function testFriendIdentity(testerId, slot) {
  const friend = TEST_FRIENDS.find((item) => item.slot === slot);
  if (!friend) throw new Error('Unknown test friend');
  const short = String(testerId).replace(/-/g, '').slice(0, 8);
  return { ...friend, username: `${friend.name}_test_${short}`, email: `test-friend-${short}-${slot}@example.com` };
}

// `count` rows from the sample the library doesn't have yet. Once all 300 are in, further
// books come back as numbered copies so any amount can be added. Reading and lending state
// is mixed so every filter and chip has something to show.
export function pickSampleBooks({ userId, existingKeys, count, random = Math.random }) {
  const taken = new Set(existingKeys);
  const rows = [];
  for (let round = 1; rows.length < count && round <= 20; round += 1) {
    const order = SEED_BOOKS.map((book, index) => ({ book, index, sort: random() })).sort((a, b) => a.sort - b.sort);
    for (const { book } of order) {
      if (rows.length >= count) break;
      const title = round === 1 ? book.title : `${book.title} (copy ${round})`;
      const key = bookKey({ title, author: book.author });
      if (taken.has(key)) continue;
      taken.add(key);
      rows.push(sampleRow({ ...book, title }, userId, random));
    }
  }
  return rows;
}

function sampleRow(book, userId, random) {
  const roll = random();
  const status = roll < 0.07 ? 'lent' : roll < 0.13 ? 'borrowed' : 'owned';
  return {
    user_id: userId,
    title: book.title.slice(0, 300),
    author: book.author.slice(0, 300),
    cover_url: book.cover_url,
    language: book.language,
    media_type: book.media_type,
    publication_year: book.publication_year,
    publisher: book.publisher,
    isbn: book.isbn,
    status,
    lent_to: status === 'lent' ? lentNames[Math.floor(random() * lentNames.length)] : null,
    is_read: random() < 0.42,
  };
}

// What a shared book carries, the same fields social_private.send_share copies.
export function shareItem(book, position) {
  return {
    position,
    book: {
      sourceBookId: book.id,
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      publisher: book.publisher,
      language: book.language,
      publication_year: book.publication_year,
      media_type: book.media_type,
      series: book.series,
      issue_number: book.issue_number,
    },
  };
}

export function clampCount(value, max) {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) ? Math.min(Math.max(number, 1), max) : 0;
}
