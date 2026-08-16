import assert from 'node:assert/strict';
import test from 'node:test';
import { countryDefaultLanguage, normalizeCountryCode } from '../lib/book-search/country.js';
import { filterByEditionLanguage, mergeCandidates, rankCandidates } from '../lib/book-search/candidates.js';
import { buildSearchContext } from '../lib/book-search/query.js';
import { canCacheDiscovery } from '../lib/book-search/search-service.js';
import { normalizeSearchText } from '../lib/book-search/text.js';

test('Turkish matching is accent-insensitive but preserves display text', () => {
  assert.equal(normalizeSearchText('suc ve ceza'), normalizeSearchText('Suç ve Ceza'));
  const context = buildSearchContext({ query: 'suc', languageFilter: 'tr', countryCode: 'GB' });
  const [edition] = mergeCandidates([{ title: 'Suç ve Ceza', author: 'Fyodor Dostoevsky', language: 'tr', isbn13: '9786053321234' }], context);
  assert.equal(edition.title, 'Suç ve Ceza');
  assert.equal(filterByEditionLanguage([edition], 'tr').length, 1);
});

test('relevance buckets keep unrelated popularity below relevant editions', () => {
  const context = buildSearchContext({ query: 'suc', languageFilter: 'tr' });
  const ranked = rankCandidates(mergeCandidates([
    { id: 'crime', title: 'Suç ve Ceza', authors: ['Fyodor Dostoevsky'], language: 'tr', popularitySignals: { ratingsCount: 1000 } },
    { id: 'obscure', title: 'Suc adlı kitap', authors: ['Unknown'], language: 'tr', popularitySignals: { ratingsCount: 1 } },
    { id: 'popular', title: 'A Famous Unrelated Book', authors: ['Someone Else'], language: 'en', popularitySignals: { ratingsCount: 100000 } },
  ], context), context);
  assert.deepEqual(ranked.slice(0, 2).map((book) => book.id), ['crime', 'obscure']);
});

test('explicit book language overrides country preference', () => {
  const context = buildSearchContext({ query: 'Crime and Punishment', languageFilter: 'tr', countryCode: 'GB', uiLocale: 'en' });
  const ranked = rankCandidates(mergeCandidates([
    { id: 'en', title: 'Crime and Punishment', authors: ['Fyodor Dostoevsky'], language: 'en' },
    { id: 'tr', title: 'Suç ve Ceza', authors: ['Fyodor Dostoevsky'], language: 'tr', isbn13: '9786053321234' },
  ], context), context);
  assert.equal(filterByEditionLanguage(ranked, 'tr')[0].id, 'tr');
  assert.equal(context.countryCode, 'GB');
});

test('country defaults are stable and account values are ISO codes', () => {
  assert.equal(normalizeCountryCode('tr'), 'TR');
  assert.equal(countryDefaultLanguage('TR'), 'tr');
  assert.equal(countryDefaultLanguage('DE'), 'de');
  assert.equal(countryDefaultLanguage('CA'), 'en');
});

test('provider degradation is not cacheable but disabled optional providers are', () => {
  assert.equal(canCacheDiscovery({ candidates: [{ title: 'Found' }], groups: [{ error: 'http 429' }] }), false);
  assert.equal(canCacheDiscovery({ candidates: [{ title: 'Found' }], groups: [{ error: 'not configured', disabled: true }] }), true);
});

test('auto and explicit language contexts remain distinct', () => {
  const auto = buildSearchContext({ query: 'Saftirik', languageFilter: 'auto', countryCode: 'TR', uiLocale: 'en' });
  const explicit = buildSearchContext({ query: 'Saftirik', languageFilter: 'en', countryCode: 'TR', uiLocale: 'en' });
  assert.equal(auto.languageFilter, 'auto');
  assert.equal(auto.preferredSearchLanguage, 'en');
  assert.equal(explicit.languageFilter, 'en');
  assert.equal(explicit.preferredSearchLanguage, 'en');
});
