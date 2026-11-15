// Copies the website's translations and legal texts into the app so both always use the same wording.
// Run after lib/i18n.js or lib/legal.js changes:  node android/tools/gen-strings.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dictionaries } from '../../lib/i18n.js';
import { LEGAL_UPDATED, privacySections, termsSections } from '../../lib/legal.js';

// Stop if the app asks for a text the website no longer has (it would show the raw key).
const sourceDir = fileURLToPath(new URL('../app/src/main/java', import.meta.url));
const kotlin = [];
const walk = (dir) => readdirSync(dir).forEach((name) => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) walk(path);
  else if (name.endsWith('.kt')) kotlin.push(readFileSync(path, 'utf8'));
});
walk(sourceDir);
// Whole keys only (`t("key")` or `t("key", …)`), outside comments; keys built from parts can't be checked here.
const code = kotlin.join('\n').split('\n').filter((line) => !/^\s*(\/\/|\/?\*)/.test(line)).join('\n');
const used = new Set([...code.matchAll(/\btr?\("([A-Za-z0-9_]+)"\s*[,)]/g)].map((match) => match[1]));
const missing = [...used].filter((key) => !(key in dictionaries.en));
if (missing.length) {
  console.error(`The app uses texts that lib/i18n.js does not have: ${missing.join(', ')}`);
  process.exit(1);
}

writeFileSync(new URL('../app/src/main/assets/i18n.json', import.meta.url), JSON.stringify(dictionaries));

// Same titles and intros as app/terms/page.js and app/privacy/page.js.
const legal = {
  updated: LEGAL_UPDATED,
  terms: { title: 'Terms of Service', intro: 'The short version: your library is yours and private, be kind, and we keep the service running as well as we can.', sections: termsSections },
  privacy: { title: 'Privacy Policy', intro: 'The short version: we only use your data to run Liquid Bookshelf for you. No ads, no tracking, and we never sell it.', sections: privacySections },
};
writeFileSync(new URL('../app/src/main/assets/legal.json', import.meta.url), JSON.stringify(legal));
console.log(Object.entries(dictionaries).map(([lang, d]) => `${lang}: ${Object.keys(d).length}`).join(', '), '+ legal.json');
