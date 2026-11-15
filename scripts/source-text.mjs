// Helpers for tests that look for a piece of code in a source file, ignoring how it is formatted:
// whitespace and the optional `;` or `,` before a closing bracket don't count.
export const compactSource = (text) => text.replace(/\s+/g, '').replace(/[;,](?=[}\])])/g, '');

export const has = (source, snippet) => compactSource(source).includes(compactSource(snippet));
