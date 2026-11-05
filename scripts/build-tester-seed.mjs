// Builds lib/tester/seed-books.json, the sample library the Tester tools add: real books with
// Open Library covers, in English, Turkish and German, plus manga and comics. Run it again
// only to refresh the list: node scripts/build-tester-seed.mjs
import { writeFile, mkdir } from 'node:fs/promises';

const groups = [
  { q: 'subject:classics language:eng', count: 70, language: 'en', media: 'book' },
  { q: 'subject:fantasy language:eng', count: 35, language: 'en', media: 'book' },
  { q: 'subject:science_fiction language:eng', count: 30, language: 'en', media: 'book' },
  { q: 'subject:mystery language:eng', count: 20, language: 'en', media: 'book' },
  { q: 'subject:history language:eng', count: 20, language: 'en', media: 'book' },
  { q: 'language:tur -language:eng', count: 45, language: 'tr', media: 'book', edition: 'tur' },
  { q: 'language:ger -language:eng', count: 40, language: 'de', media: 'book', edition: 'ger' },
  { q: 'subject:manga', count: 20, language: 'en', media: 'manga' },
  { q: 'subject:superheroes', count: 15, language: 'en', media: 'comic' },
  { q: 'subject:"graphic novels"', count: 10, language: 'en', media: 'graphic_novel' },
];

const headers = { Accept: 'application/json', 'User-Agent': 'LiquidBookshelf/3.1 (tester seed builder; contact via GitHub)' };
const seen = new Set();
const books = [];

for (const group of groups) {
  const params = new URLSearchParams({ q: group.q, sort: 'readinglog', limit: String(group.count * 3), fields: 'key,title,author_name,first_publish_year,cover_i,isbn,publisher,editions,editions.title,editions.language,editions.cover_i,editions.isbn,editions.publisher' });
  if (group.edition) params.set('lang', group.language);
  const response = await fetch(`https://openlibrary.org/search.json?${params}`, { headers });
  if (!response.ok) throw new Error(`${group.q}: ${response.status}`);
  const { docs = [] } = await response.json();
  let added = 0;
  for (const work of docs) {
    if (added >= group.count) break;
    // Turkish and German picks use the edition in that language: its title and cover.
    const edition = group.edition ? work.editions?.docs?.find((item) => item.language?.includes(group.edition)) : null;
    if (group.edition && !edition) continue;
    const doc = edition ? { ...work, title: edition.title, cover_i: edition.cover_i, isbn: edition.isbn, publisher: edition.publisher } : work;
    const title = String(doc.title || '').trim();
    const author = String(doc.author_name?.[0] || '').trim();
    const key = `${title}|${author}`.toLowerCase();
    if (!title || !author || !doc.cover_i || seen.has(key) || title.length > 160) continue;
    seen.add(key);
    const isbn = (doc.isbn || []).find((value) => /^97[89]\d{10}$/.test(value)) || null;
    books.push({
      title,
      author,
      cover_url: `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`,
      language: group.language,
      media_type: group.media,
      publication_year: /^\d{4}$/.test(String(doc.first_publish_year || '')) ? String(doc.first_publish_year) : null,
      publisher: String(doc.publisher?.[0] || '').slice(0, 120) || null,
      isbn,
    });
    added += 1;
  }
  console.log(`${group.q}: ${added}/${group.count}`);
  await new Promise((resolve) => setTimeout(resolve, 800));
}

await mkdir(new URL('../lib/tester/', import.meta.url), { recursive: true });
await writeFile(new URL('../lib/tester/seed-books.json', import.meta.url), JSON.stringify(books, null, 0).replace(/\},\{/g, '},\n{') + '\n');
console.log(`total ${books.length}`);
