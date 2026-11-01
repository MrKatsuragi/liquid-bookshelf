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
