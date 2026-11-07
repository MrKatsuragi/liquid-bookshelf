import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
const tutorial = source.slice(source.indexOf('function OnboardingTour'), source.indexOf('function ProfileModal'));

assert.match(source, /useLayoutEffect/);
assert.match(tutorial, /const measurementRequestRef = useRef\(0\)/);
assert.match(tutorial, /setPlacementReady\(false\)/);
assert.match(tutorial, /window\.requestAnimationFrame/);
assert.match(tutorial, /behavior: 'auto'/);
assert.match(tutorial, /visibility:placementReady\?'visible':'hidden'/);
assert.match(tutorial, /setStep\(\(currentStep\)/);
assert.doesNotMatch(tutorial, /setTimeout\(measure, 120\)/);

console.log('Tutorial positioning regression checks passed.');

test('menu tours: once per menu, every step has a target that exists and copy in all languages', async () => {
  const { readFileSync } = await import('node:fs');
  const { createTranslator } = await import('../lib/i18n.js');
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const community = readFileSync(new URL('../components/book-community.js', import.meta.url), 'utf8');
  assert.ok(app.includes("const contextTourKey = 'liquid-bookshelf:context-tours-v2';"));
  for (const target of ['bulk-bar', 'bulk-more', 'detail-actions', 'add-cover', 'add-fields']) assert.ok(app.includes(`data-tour="${target}"`), target);
  for (const target of ['detail-rating', 'detail-community']) assert.ok(community.includes(`data-tour="${target}"`), target);
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['contextTourSelection', 'contextTourSelectionActions', 'contextTourDetail', 'contextTourDetailRating', 'contextTourDetailNotes', 'contextTourAdd', 'contextTourAddCover', 'contextTourFriends', 'contextTourInbox']) {
      assert.notEqual(t(key), key, `${language} ${key}`);
      assert.notEqual(t(`${key}Title`), `${key}Title`, `${language} ${key}Title`);
    }
  }
});

test('a tour step with nothing measurable still shows its card, centred', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const tour = app.slice(app.indexOf('function OnboardingTour('));
  assert.ok(tour.includes('} else placeCentered();'));
  assert.ok(tour.includes('return rect.width && rect.height;') && tour.includes('.flatMap((name) => [...document.querySelectorAll('));
  // The tour uses the shared counted scroll lock, so a menu closing first can't leave the page frozen.
  assert.ok(tour.includes('const releaseScroll = lockBodyScroll();'));
});

test('highlights show the real control (no offset copy) and Reset clears every menu tour', async () => {
  const { readFileSync } = await import('node:fs');
  const { createTranslator } = await import('../lib/i18n.js');
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const tour = app.slice(app.indexOf('function OnboardingTour('), app.indexOf('function ProfileModal'));
  assert.ok(!tour.includes('tour-target-clone'));
  assert.ok(tour.includes('{!targetRect && <div className="tour-dim" />}'));
  assert.ok(app.includes('localStorage.removeItem(contextTourKey)'));
  assert.ok(app.includes('resetContextTours();'));
  assert.equal(createTranslator('en')('replayTutorial'), 'Reset Tutorials');
});
