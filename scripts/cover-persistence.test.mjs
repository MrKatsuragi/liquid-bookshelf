import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyCoverSave,
  coverPayload,
  normalizeSelectedCover,
  selectedExternalCover,
} from '../lib/cover-persistence.js';
import {
  BACKFILL_FAILURE_CODES,
  chooseBackfillCandidate,
  isEligibleCoverlessBook,
  isTrustedBackfillUrl,
  summarizeBackfill,
} from '../lib/cover-backfill.js';

test('selected provider cover fields normalize into one external cover', () => {
  const result = normalizeSelectedCover({ editionCover: 'https://covers.openlibrary.org/b/id/123-L.jpg' });
  assert.deepEqual(result, { type: 'external', url: 'https://covers.openlibrary.org/b/id/123-L.jpg' });
  assert.equal(selectedExternalCover({ displayCover: 'data:image/png;base64,not-persistable' }), '');
});

test('cover payload persists an external selection and never a placeholder', () => {
  assert.deepEqual(coverPayload({ displayCover: 'https://books.google.com/books/content?id=abc' }), {
    cover_url: 'https://books.google.com/books/content?id=abc',
    cover_path: null,
  });
  assert.deepEqual(coverPayload({ displayCover: 'https://example.com/liquid-bookshelf-icon.png' }), {
    cover_url: null,
    cover_path: null,
  });
});

test('uploaded storage cover stays separate from external cover', () => {
  assert.deepEqual(coverPayload({ cover_path: 'user/book/cover.webp' }), {
    cover_url: null,
    cover_path: 'user/book/cover.webp',
  });
  assert.equal(classifyCoverSave({ selectedCover: { type: 'storage' }, savedPayload: { cover_path: 'x.webp' } }), 'PERSISTED_COVER');
});

test('save diagnostics distinguish a lost cover from an intentional coverless save', () => {
  assert.equal(classifyCoverSave({ selectedCover: { type: 'external' }, savedPayload: {} }), 'COVER_LOST_BEFORE_SAVE');
  assert.equal(classifyCoverSave({ selectedCover: { type: 'none' }, savedPayload: {} }), 'NO_PROVIDER_COVER');
});

test('backfill eligibility never includes existing URL or Storage references', () => {
  assert.equal(isEligibleCoverlessBook({ cover_url: null, cover_path: null }), true);
  assert.equal(isEligibleCoverlessBook({ cover_url: '', cover_path: '' }), true);
  assert.equal(isEligibleCoverlessBook({ cover_url: 'https://example.com/cover.jpg', cover_path: null }), false);
  assert.equal(isEligibleCoverlessBook({ cover_url: null, cover_path: 'user/cover.webp' }), false);
});

test('backfill prefers exact ISBN over a stronger-looking title-only match', () => {
  const candidate = chooseBackfillCandidate(
    { title: 'Saftirik', author: 'Jeff Kinney', isbn: '9780306406157', language: 'tr' },
    [
      { title: 'Saftirik', author: 'Jeff Kinney', isbn: '9780306406157', language: 'tr', coverUrl: 'https://covers.openlibrary.org/b/id/100-L.jpg', source: 'Open Library' },
      { title: 'Saftirik', author: 'Jeff Kinney', isbn: '9789999999999', language: 'tr', coverUrl: 'https://covers.openlibrary.org/b/id/200-L.jpg', source: 'Google Books' },
    ],
  );
  assert.equal(candidate.matchType, 'exact_isbn');
  assert.equal(candidate.coverUrl, 'https://covers.openlibrary.org/b/id/100-L.jpg');
});

test('backfill rejects untrusted or weak candidates', () => {
  assert.equal(isTrustedBackfillUrl('https://covers.openlibrary.org/b/id/100-L.jpg'), true);
  assert.equal(isTrustedBackfillUrl('https://example.com/cover.jpg'), false);
  assert.equal(chooseBackfillCandidate({ title: 'A book', author: 'Author' }, [{ title: 'Unrelated', author: 'Else', coverUrl: 'https://covers.openlibrary.org/b/id/100-L.jpg' }]), null);
});

test('backfill summary reports exact, title-author, no-safe, and degraded outcomes', () => {
  const summary = summarizeBackfill([
    { matchType: 'exact_isbn', failureCode: '', outcomes: [] },
    { matchType: 'title_author', failureCode: '', outcomes: [] },
    { matchType: '', failureCode: BACKFILL_FAILURE_CODES.NO_SAFE_COVER, outcomes: [] },
    { matchType: '', failureCode: BACKFILL_FAILURE_CODES.PROVIDER_FAILURE, outcomes: [{ status: 429 }] },
  ]);
  assert.deepEqual(summary, { eligible: 4, exactIsbnMatches: 1, titleAuthorMatches: 1, noSafeCover: 1, providerFailures: 1, rateLimited: 1 });
});
