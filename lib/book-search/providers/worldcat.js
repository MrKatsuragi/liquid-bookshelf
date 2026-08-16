import { normalizeCandidate } from '../candidates.js';
import { isbnParts } from '../isbn.js';
import { cleanText, normalizeLanguage, yearFromDate } from '../text.js';
import { fetchWithTimeout, providerResult } from './http.js';

const providerName = 'WorldCat/OCLC';

// WorldCat is intentionally disabled until a legitimate OCLC endpoint and WSKey are supplied.
export const worldCatProvider = {
  id: 'worldcat',
  label: providerName,
  shouldSearch() {
    return Boolean(process.env.WORLDCAT_API_KEY?.trim() && process.env.WORLDCAT_API_URL?.trim());
  },
  async search(context) {
    if (!this.shouldSearch()) return providerResult(providerName, [], Date.now(), { status: 0, error: 'not configured', disabled: true });
    const startedAt = Date.now();
    const url = new URL(process.env.WORLDCAT_API_URL.trim());
    url.searchParams.set('q', context.query);
    const response = await fetchWithTimeout(url.toString(), {
      timeoutMs: 4000,
      headers: { Accept: 'application/json', Authorization: `Bearer ${process.env.WORLDCAT_API_KEY.trim()}` },
    });
    if (!response.ok) return providerResult(providerName, [], startedAt, { status: response.status, error: `http ${response.status}` });
    const payload = await response.json();
    const records = (payload.records || payload.results || []).map((record, index) => normalizeWorldCatRecord(record, index));
    return providerResult(providerName, records, startedAt, { status: response.status, totalAvailable: records.length });
  },
};

function normalizeWorldCatRecord(record, providerRank) {
  const isbn = isbnParts(record.isbn || record.isbn13 || record.isbn10 || '');
  return normalizeCandidate({
    id: `worldcat:${isbn.normalized || record.id || providerRank}`,
    source: providerName,
    title: cleanText(record.title || record.name || ''),
    authors: Array.isArray(record.authors) ? record.authors : [record.author].filter(Boolean),
    language: normalizeLanguage(record.language),
    isbn10: isbn.isbn10,
    isbn13: isbn.isbn13,
    publisher: record.publisher,
    publicationYear: yearFromDate(record.year || record.date),
    publishedDate: record.date,
    coverUrl: record.cover || record.coverUrl || '',
    sourceIds: { worldcat: String(record.id || isbn.normalized || '') },
    popularitySignals: { libraryHoldings: Number(record.holdings || record.libraryHoldings || 0) || 0 },
    providerRank,
    confidence: 8,
  });
}
