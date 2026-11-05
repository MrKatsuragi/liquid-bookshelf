import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  detectIdentifier,
  isScannableIdentifier,
  isValidGtin,
  scannerFormats,
} from '../lib/book-search/identifier.js';
import { activeProviders } from '../lib/book-search/provider-registry.js';
import { buildBookSearchRequest } from '../lib/book-search/request.js';
import { executeProviderLookup } from '../lib/book-search/search-service.js';

test('universal input detects text and normalized ISBN forms', () => {
  assert.deepEqual(pick(detectIdentifier('Batman 125')), { type: 'text', value: 'Batman 125', lookup: 'text' });
  assert.deepEqual(pick(detectIdentifier('0-306-40615-2')), { type: 'isbn10', value: '0306406152', lookup: 'isbn' });
  assert.deepEqual(pick(detectIdentifier('978 0 306 40615 7')), { type: 'isbn13', value: '9780306406157', lookup: 'isbn' });
  assert.equal(detectIdentifier('9780306406158').type, 'unknown_numeric');
});

test('UPC, EAN, extended comic barcodes, and unknown numeric values remain identifiers', () => {
  assert.equal(isValidGtin('036000291452'), true);
  assert.deepEqual(pick(detectIdentifier('036000291452')), { type: 'upc', value: '036000291452', lookup: 'comic' });
  assert.deepEqual(pick(detectIdentifier('4006381333931')), { type: 'ean', value: '4006381333931', lookup: 'identifier' });
  const extended = detectIdentifier('036000291452 + 00125');
  assert.equal(extended.type, 'comic_barcode');
  assert.equal(extended.baseValue, '036000291452');
  assert.equal(extended.supplemental, '00125');
  assert.deepEqual(pick(detectIdentifier('123456789')), { type: 'unknown_numeric', value: '123456789', lookup: 'identifier' });
});

test('scanner formats include EAN and UPC while filtering unsupported detector formats', () => {
  assert.deepEqual(scannerFormats(['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code']), ['ean_13', 'ean_8', 'upc_a', 'upc_e']);
  assert.equal(isScannableIdentifier(detectIdentifier('9780306406157')), true);
  assert.equal(isScannableIdentifier(detectIdentifier('036000291452')), true);
  assert.equal(isScannableIdentifier(detectIdentifier('1234')), false);
});

test('request routing sends text, ISBN, and comic UPC to distinct API parameters', () => {
  assert.equal(buildBookSearchRequest('Saftirik').params.get('q'), 'Saftirik');
  assert.equal(buildBookSearchRequest('978-0-306-40615-7').params.get('isbn'), '9780306406157');
  const comic = buildBookSearchRequest('036000291452');
  assert.equal(comic.params.get('identifier'), '036000291452');
  assert.equal(comic.params.get('identifierType'), 'upc');
});

test('provider execution calls only the route matching the detected input', async () => {
  const calls = [];
  const provider = {
    lookupISBN: async () => calls.push('isbn'),
    lookupIdentifier: async () => calls.push('identifier'),
    search: async () => calls.push('text'),
  };
  await executeProviderLookup(provider, { isbn: '9780306406157' });
  await executeProviderLookup(provider, { identifier: '036000291452' });
  await executeProviderLookup(provider, { query: 'Batman 125' });
  assert.deepEqual(calls, ['isbn', 'identifier', 'text']);
});

test('provider groups preserve Books/Comics routing without inventing a comic provider', () => {
  const base = { query: 'Batman 125', variants: ['Batman 125'], providerVariants: ['Batman 125'] };
  assert.ok(activeProviders({ ...base, providerGroup: 'books' }).length >= 2);
  assert.equal(activeProviders({ ...base, providerGroup: 'comics' }).length, 0);
  assert.ok(activeProviders({ ...base, providerGroup: 'all' }).length >= 2);
});

test('Google Books is the lowest-priority normal provider', () => {
  const providers = activeProviders({ query: 'Metro', variants: ['Metro'], providerVariants: ['Metro'], providerGroup: 'books', mode: 'fast' });
  assert.equal(providers.at(-1)?.id, 'google-books');
});

test('Add Book embeds search in metadata fields and retains ISBN scanning', async () => {
  const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.equal(source.includes('book-discovery-modes'), false);
  assert.equal(source.includes('isbn-lookup-panel'), false);
  assert.equal(source.includes('onManualEntry='), false);
  assert.ok(!source.includes('className="book-search-row"'));
  assert.ok(source.includes('<BookFieldSearch field="title"'));
  assert.ok(source.includes('<BookFieldSearch field="author"'));
  assert.ok(source.includes('className="isbn-actions"'));
  assert.ok(source.includes("t('saveBook')"));
});

test('Add Book metadata fields appear in order with translated labels', async () => {
  const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const gridStart = source.indexOf('<div className="metadata-grid">');
  const gridEnd = source.indexOf('{orderedCoverCandidates', gridStart);
  const metadataGrid = source.slice(gridStart, gridEnd);

  assert.ok(gridStart >= 0 && gridEnd > gridStart);
  const visibleFields = ['publisher', 'isbn', 'language', 'mediaType'];
  const fieldPositions = visibleFields.map((field) => metadataGrid.indexOf(`t('${field}')`));
  assert.ok(fieldPositions.every((position) => position >= 0));
  assert.deepEqual(fieldPositions, [...fieldPositions].sort((a, b) => a - b));

  // Year, Series and Issue number are shown too (translated). Barcode has no field: the camera scan
  // stores a non-ISBN barcode by itself, and ISBN covers the rest.
  assert.ok(!source.includes("aria-label={t('barcode')}"));
  for (const field of ['year', 'series', 'issueNumber']) assert.ok(source.includes(`{t('${field}')}<input aria-label={t('${field}')}`), field);
});

test('scanner results populate the universal input, start lookup, and ignore duplicate callbacks', async () => {
  const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const handlerStart = source.indexOf('async function handleScannedIdentifier(detected)');
  const handlerEnd = source.indexOf('\n  const hasVisibleCover', handlerStart);
  const handler = source.slice(handlerStart, handlerEnd);

  assert.ok(handlerStart >= 0 && handlerEnd > handlerStart);
  assert.ok(handler.includes('lastScannedIdentifierRef.current === scanKey'));
  assert.ok(handler.includes('setBookLookup(detected.value)'));
  assert.ok(handler.includes("detected.lookup === 'isbn' ? detected.value"));
  assert.ok(handler.includes("detected.lookup === 'isbn' ? current.barcode : detected.value"));
  assert.ok(handler.includes('await submitIdentifier(detected)'));
});

function pick(detected) {
  return { type: detected.type, value: detected.value, lookup: detected.lookup };
}
