// The library app's source, for tests that check its code: the main component plus the files split out of it.
import { readFileSync } from 'node:fs';

// In the order the code had when it was one file, so tests that cut out the text between two
// neighbouring functions keep working.
export const APP_FILES = [
  'components/bookshelf-app.js',
  'components/library-panels.js',
  'components/account-forms.js',
  'components/account-menu.js',
  'components/book-modal.js',
  'components/book-card.js',
  'components/onboarding-tour.js',
  'components/profile-modal.js',
  'components/book-cover.js',
  'lib/library-helpers.js',
];

export function appSource() {
  return APP_FILES.map((file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')).join('\n');
}
