import assert from 'node:assert/strict';
import test from 'node:test';
import { COVER_FAILURE_CODES, classifyCoverFailure, isAbsoluteCoverUrl, summarizeCoverDiagnostics } from '../lib/cover-diagnostic.js';

test('classifies a missing persisted cover', () => assert.equal(classifyCoverFailure({ book: {} }), COVER_FAILURE_CODES.NO_STORED_COVER));
test('classifies an invalid stored URL', () => { assert.equal(classifyCoverFailure({ book: { cover_url: 'not-a-url' } }), COVER_FAILURE_CODES.INVALID_URL); assert.equal(isAbsoluteCoverUrl('https://example.com/cover.jpg'), true); });
test('classifies HTTP cover failures and non-image responses', () => { assert.equal(classifyCoverFailure({ book: { cover_url: 'https://example.com/cover.jpg' }, probe: { status: 404 } }), COVER_FAILURE_CODES.REMOTE_404); assert.equal(classifyCoverFailure({ book: { cover_url: 'https://example.com/cover.jpg' }, probe: { status: 200, isImage: false } }), COVER_FAILURE_CODES.REMOTE_NON_IMAGE); });
test('classifies provider covers that were not persisted', () => { assert.equal(classifyCoverFailure({ book: {}, google: { coverAvailable: true } }), COVER_FAILURE_CODES.GOOGLE_COVER_AVAILABLE_NOT_MERGED); assert.equal(classifyCoverFailure({ book: {}, openLibrary: { coverAvailable: true } }), COVER_FAILURE_CODES.OPENLIBRARY_COVER_AVAILABLE_NOT_MERGED); });
test('summarizes working and failed diagnostic entries', () => { const summary = summarizeCoverDiagnostics([{ failureCode: 'WORKING' }, { failureCode: COVER_FAILURE_CODES.NO_STORED_COVER }, { failureCode: COVER_FAILURE_CODES.REMOTE_404 }]); assert.equal(summary.total, 3); assert.equal(summary.working, 1); assert.equal(summary.missing, 2); assert.equal(summary.byFailureCode.NO_STORED_COVER, 1); });

