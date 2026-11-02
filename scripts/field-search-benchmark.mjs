// Live benchmark for the Add/Edit title and author autofill (needs a running server
// and network access to the book providers; not a unit test).
//   SEARCH_BENCHMARK_ORIGIN=http://localhost:3012 node scripts/field-search-benchmark.mjs
import { normalizeSearchText } from '../lib/book-search/text.js';

const origin = process.env.SEARCH_BENCHMARK_ORIGIN || 'http://localhost:3012';
// [field, what the reader has typed so far, text the right suggestion must contain]
const cases = [
  ['title', 'harry pot', 'harry potter'],
  ['title', 'kurk mant', 'kurk mantolu madonna'],
  ['title', 'suc ve c', 'suc ve ceza'],
  ['title', 'saatleri ayar', 'saatleri ayarlama'],
  ['title', 'tutunamay', 'tutunamayanlar'],
  ['title', 'seker portak', 'seker portakali'],
  ['title', 'kucuk pre', 'kucuk prens'],
  ['title', 'simyac', 'simyaci'],
  ['title', 'dune', 'dune'],
  ['title', 'the hobb', 'hobbit'],
  ['title', 'yuzuklerin efen', 'yuzuklerin efendisi'],
  ['title', 'metro 2033', 'metro 2033'],
  ['title', 'tutnamayanlar', 'tutunamayanlar'],
  ['title', 'kralların carpismasi', 'krallarin carpismasi'],
  ['title', 'der proz', 'der prozess'],
  ['author', 'sabahattin al', 'sabahattin ali'],
  ['author', 'orhan pam', 'orhan pamuk'],
  ['author', 'dostoyevsk', 'dosto'],
  ['author', 'ahmet umit', 'ahmet umit'],
  ['author', 'george orw', 'george orwell'],
  ['author', 'tanpinar', 'tanpinar'],
  ['author', 'stefan zwei', 'stefan zweig'],
  ['author', 'agatha chris', 'agatha christie'],
  ['author', 'yasar kemal', 'yasar kemal'],
];

const matches = (row, field, expect) => {
  const text = field === 'title'
    ? [row.editionTitle, row.displayTitle, row.title]
    : [row.editionAuthor, row.displayAuthor, row.author, ...(row.authors || [])];
  return text.some((value) => normalizeSearchText(value || '').includes(expect));
};

const results = [];
for (const [field, query, expect] of cases) {
  const params = new URLSearchParams({ q: query, locale: 'tr', mode: 'fast', field, language: 'all', country: 'TR' });
  const started = Date.now();
  let rows = [];
  let status = 0;
  try {
    const response = await fetch(`${origin}/api/book-search?${params}`);
    status = response.status;
    rows = (await response.json()).results || [];
  } catch { status = -1; }
  const ms = Date.now() - started;
  const rank = rows.slice(0, 8).findIndex((row) => matches(row, field, expect)) + 1;
  results.push({ field, query, rank, ms, status, count: rows.length });
  console.log(`${field.padEnd(6)} ${query.padEnd(22)} rank=${rank || '-'} n=${rows.length} ${ms}ms${status === 200 ? '' : ` status=${status}`}`);
}
const share = (test) => `${Math.round((results.filter(test).length / results.length) * 100)}%`;
const times = results.map((row) => row.ms).sort((a, b) => a - b);
console.log(`\nhit@1 ${share((row) => row.rank === 1)}  hit@3 ${share((row) => row.rank && row.rank <= 3)}  hit@8 ${share((row) => row.rank > 0)}  median ${times[Math.floor(times.length / 2)]}ms  p90 ${times[Math.floor(times.length * 0.9)]}ms`);
