import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dictionaries } from '../lib/i18n.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Book page: blurred cover layer (no backdrop-filter), X closes, edit/delete behind More', () => {
  const modal = read('components/book-modal.js');
  const css = read('app/app-consistency.css');
  assert.ok(modal.includes('className="detail-cover-glow" aria-hidden="true"'));
  assert.match(css, /\.book-detail \.detail-cover-glow \{[^}]*filter:blur\(36px\)/);
  assert.doesNotMatch(css.slice(css.indexOf('/* ===== Redesign: Book page')), /backdrop-filter:\s*blur/);
  assert.ok(modal.includes('onClick={dismissOnce} aria-label={t(\'close\')}'));
  assert.ok(modal.includes('aria-label={t(\'bookMoreActions\')}'));
  // Lend for an owned copy, Returned for a lent one.
  assert.ok(modal.includes("draft.status === 'lent' ? { status: 'owned'"));
});

test('Add a book opens on search unless the draft arrives filled (Discover), and keeps the scanner', () => {
  const modal = read('components/book-modal.js');
  assert.ok(modal.includes("useState(() => (mode === 'add' && !draft.title ? 'search' : 'form'))"));
  assert.ok(modal.includes('setBookLookup(event.target.value); setSuggestionsOpen(true);'));
  assert.ok(modal.includes('onSelectSuggestion(book); setAddStep(\'form\');'));
  assert.ok(modal.includes("setScannerOpen(false);\r\n    setAddStep('form');") || modal.includes("setScannerOpen(false);\n    setAddStep('form');"));
});

test('comments: friends first, stars, spoiler reveal, helpful toggle and spoiler composer', () => {
  const community = read('components/book-community.js');
  assert.ok(community.includes('Number(Boolean(b.isFriend)) - Number(Boolean(a.isFriend)) || (b.likes || 0) - (a.likes || 0)'));
  assert.ok(community.includes('{comment.rating != null && <CommentStars'));
  assert.ok(community.includes('className="comment-spoiler-text" aria-hidden="true"'));
  assert.ok(community.includes("body: JSON.stringify({ action: 'like', commentId: comment.id, liked })"));
  assert.ok(community.includes("disabled={communityMode === 'demo' || !data?.available} onClick={() => toggleHelpful(comment)}"));
  assert.match(community, /patch\(\{ likedByMe: comment\.likedByMe, likes: comment\.likes \|\| 0 \}\)/, 'a failed mark is reverted');
  assert.match(community, /write\('comment', \{\s*body,\s*spoiler\s*\}\)/);
});

test('new Book page and Add a book strings exist in every language', () => {
  const keys = ['bookMoreActions', 'markReturned', 'bookNote', 'bookDetailsTitle', 'communitySeeAll', 'communitySeeAllCount', 'communityShowFewer', 'addBookTitle', 'addBookSearchPlaceholder', 'addBookResults', 'addBookByHand', 'addBookPick', 'communitySpoilerShow', 'communityHelpfulCount', 'communityContainsSpoilers', 'communityHelpfulFailed', 'communityStarsAria'];
  for (const language of ['en', 'tr', 'de']) for (const key of keys) assert.ok(dictionaries[language][key], `${language} ${key}`);
});
