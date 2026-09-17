import { normalizeCandidate } from '../candidates.js';
import { isbnParts } from '../isbn.js';
import { inferSeriesPosition } from '../query.js';
import { cleanText, normalizeLanguage, normalizeSearchText, yearFromDate } from '../text.js';
import { fetchWithTimeout, providerResult } from './http.js';

const endpoint = 'https://services.dnb.de/sru/dnb';
const providerName = 'DNB SRU';

export const dnbProvider = {
  id: 'dnb-sru',
  label: providerName,
  shouldSearch(context) {
    return Boolean(
      context.isbn
      || context.mode === 'deep'
      || context.uiLocale === 'de'
      || context.languageFilter === 'de'
      || context.queryLanguage === 'de'
      || context.intent?.aliases.some((alias) => /[äöüß]|\b(gregs|tagebuch|schuld|sühne|elenden|hexer)\b/i.test(alias)),
    );
  },
  async search(context) {
    const startedAt = Date.now();
    const variants = context.variants.slice(0, context.mode === 'deep' ? 6 : 2);
    const settled = await Promise.allSettled(variants.map((variant) => fetchDnb(variant, context, context.mode === 'deep' ? 24 : 12)));
    const pages = settled.filter((result) => result.status === 'fulfilled').map((result) => result.value);
    return providerResult(providerName, pages.flatMap((page) => page.records), startedAt, {
      status: pages.some((page) => page.status === 200) ? 200 : (pages[0]?.status || 0),
      totalAvailable: Math.max(0, ...pages.map((page) => page.totalAvailable || 0)),
      error: settled.some((result) => result.status === 'rejected') ? 'partial provider failure' : '',
    });
  },
  async lookupISBN(isbn, context) {
    const startedAt = Date.now();
    const page = await fetchDnb(isbn, { ...context, isbn }, 12);
    return providerResult(providerName, page.records, startedAt, {
      status: page.status,
      totalAvailable: page.totalAvailable,
    });
  },
};

async function fetchDnb(query, context, limit) {
  const params = new URLSearchParams({
    version: '1.1',
    operation: 'searchRetrieve',
    query: buildDnbCql(query, context),
    recordSchema: 'MARC21-xml',
    maximumRecords: String(Math.min(limit, 100)),
  });
  const response = await fetchWithTimeout(`${endpoint}?${params}`, {
    timeoutMs: 3600,
    headers: { Accept: 'application/xml,text/xml' },
  });
  if (!response.ok) return { records: [], status: response.status, totalAvailable: 0 };
  const xml = await response.text();
  const records = parseDnbRecords(xml, context);
  const totalAvailable = Number(matchFirst(xml, /<[^:>]*:?numberOfRecords[^>]*>(\d+)<\/[^:>]*:?numberOfRecords>/i) || records.length);
  return { records, status: response.status, totalAvailable };
}

export function buildDnbCql(query, context) {
  if (context.isbn) return `isbn="${context.isbn}"`;
  if (context.field === 'author') return `PER="${cqlValue(query)}"`;
  if (context.field === 'title') return `TIT="${cqlValue(query)}"`;
  const title = cqlValue(query || context.query);
  const author = cqlValue(context.author || context.intent?.author || '');
  return author ? `WOE="${title}" and PER="${author}"` : `WOE="${title}"`;
}

export function parseDnbRecords(xml, context) {
  return [...xml.matchAll(/<[^:>]*:?recordData[^>]*>([\s\S]*?)<\/[^:>]*:?recordData>/gi)]
    .map((match, index) => normalizeDnbRecord(match[1], context, index))
    .filter(Boolean);
}

function normalizeDnbRecord(recordXml, context, providerRank) {
  const title = cleanText(marcSubfields(recordXml, '245', ['a', 'b']).join(' ').replace(/\s*\/\s*$/, ''));
  if (!title) return null;
  const author = cleanText(marcSubfields(recordXml, '100', ['a'])[0] || marcSubfields(recordXml, '700', ['a'])[0] || context.author || '');
  const publisher = cleanText(marcSubfields(recordXml, '264', ['b'])[0] || marcSubfields(recordXml, '260', ['b'])[0] || '');
  const publishedDate = cleanText(marcSubfields(recordXml, '264', ['c'])[0] || marcSubfields(recordXml, '260', ['c'])[0] || '');
  const isbn = firstValidIsbn(marcSubfields(recordXml, '020', ['a']));
  const control008 = marcControlField(recordXml, '008');
  const language = normalizeLanguage(control008.slice(35, 38) || marcSubfields(recordXml, '041', ['a'])[0] || 'de');
  const dnbId = marcControlField(recordXml, '001');
  const series = cleanText(marcSubfields(recordXml, '490', ['a'])[0] || (context.intent?.series && titleMatchesIntent(title, context) ? context.intent.series : ''));

  return normalizeCandidate({
    id: `dnb:${dnbId || isbn.normalized || normalizeSearchText(`${title}-${publisher}-${publishedDate}`)}`,
    source: providerName,
    title,
    authors: [author],
    series,
    seriesPosition: inferSeriesPosition(`${title} ${series}`),
    language,
    isbn10: isbn.isbn10,
    isbn13: isbn.isbn13,
    publisher,
    publishedDate,
    publicationYear: yearFromDate(publishedDate || control008.slice(7, 11)),
    categories: marcSubfields(recordXml, '650', ['a']),
    sourceIds: { dnb: dnbId },
    providerRank,
    confidence: 8,
  });
}

function marcControlField(xml, tag) {
  return cleanText(matchFirst(xml, new RegExp(`<[^>]*controlfield[^>]*tag=["']${tag}["'][^>]*>([\\s\\S]*?)<\\/[^>]*controlfield>`, 'i')));
}

function marcSubfields(xml, tag, codes) {
  return [...xml.matchAll(new RegExp(`<[^>]*datafield[^>]*tag=["']${tag}["'][^>]*>([\\s\\S]*?)<\\/[^>]*datafield>`, 'gi'))]
    .flatMap((field) => [...field[1].matchAll(/<[^>]*subfield[^>]*code=["']([^"']+)["'][^>]*>([\s\S]*?)<\/[^>]*subfield>/gi)])
    .filter((match) => codes.includes(match[1]))
    .map((match) => cleanText(match[2]))
    .filter(Boolean);
}

function firstValidIsbn(values = []) {
  for (const value of values) {
    const isbn = isbnParts(value);
    if (isbn.valid) return isbn;
  }
  return isbnParts('');
}

function matchFirst(value, pattern) {
  return String(value || '').match(pattern)?.[1] || '';
}

function cqlValue(value) {
  return cleanText(value).replace(/[^\p{L}\p{N}\s'’-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function titleMatchesIntent(title, context) {
  const normalized = normalizeSearchText(title);
  return context.intent?.aliases.some((alias) => normalized.includes(normalizeSearchText(alias)));
}
