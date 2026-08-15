import { dnbProvider } from './providers/dnb.js';
import { googleBooksProvider } from './providers/google-books.js';
import { openLibraryProvider } from './providers/open-library.js';

export const BOOK_SEARCH_PROVIDERS = [
  googleBooksProvider,
  openLibraryProvider,
  dnbProvider,
];

export function activeProviders(context) {
  return BOOK_SEARCH_PROVIDERS.filter((provider) => !provider.shouldSearch || provider.shouldSearch(context));
}

export function providerLabels() {
  return BOOK_SEARCH_PROVIDERS.map((provider) => provider.label);
}
