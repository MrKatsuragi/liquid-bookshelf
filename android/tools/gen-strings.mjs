// Copies the website's translations into the app so both always use the same wording.
// Run after lib/i18n.js changes:  node android/tools/gen-strings.mjs
import { writeFileSync } from 'node:fs';
import { dictionaries } from '../../lib/i18n.js';
const out = new URL('../app/src/main/assets/i18n.json', import.meta.url);
writeFileSync(out, JSON.stringify(dictionaries));
console.log(Object.entries(dictionaries).map(([lang, d]) => `${lang}: ${Object.keys(d).length}`).join(', '));
