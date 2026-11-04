// Builds the Open Library query for as-you-type title/author autofill.
// The whole phrase is grouped under the field (`title:(harry pot*)`): without the
// parentheses only the first word is field-scoped. Only a last word of 3+ letters
// gets a prefix wildcard, kept alongside the plain word: the index stems titles, so a
// finished word (`oteli*`) can match nothing while `oteli` matches. Shorter fragments
// (`c*`) make the index expand thousands of terms and time out, so they are dropped
// until the reader types more.
export function buildFieldQuery(field, input) {
  const tokens = String(input || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return '';
  const last = tokens.at(-1);
  if (last.length >= 3) tokens[tokens.length - 1] = `(${last} OR ${last}*)`;
  else if (tokens.length > 1) tokens.pop();
  return `${field}:(${tokens.join(' ')})`;
}
