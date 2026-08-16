import { dnbProvider } from './providers/dnb.js';
import { googleBooksProvider } from './providers/google-books.js';
import { isbnDbProvider } from './providers/isbndb.js';
import { openLibraryProvider } from './providers/open-library.js';
import { worldCatProvider } from './providers/worldcat.js';

export const BOOK_SEARCH_PROVIDERS = [
  googleBooksProvider,
  openLibraryProvider,
  dnbProvider,
  isbnDbProvider,
  worldCatProvider,
];

// Comic adapters can be registered here without changing the route or scanner.
// No approved public comic catalogue is configured today.
export const COMIC_SEARCH_PROVIDERS = [];

export function activeProviders(context) {
  const requested = context.providerGroup === 'books'
    ? BOOK_SEARCH_PROVIDERS
    : context.providerGroup === 'comics'
      ? COMIC_SEARCH_PROVIDERS
      : [...BOOK_SEARCH_PROVIDERS, ...COMIC_SEARCH_PROVIDERS];
  const identifierProviders = context.identifier
    ? requested.filter((provider) => typeof provider.lookupIdentifier === 'function')
    : context.isbn
      ? requested.filter((provider) => typeof provider.lookupISBN === 'function')
      : requested;
  return identifierProviders.filter((provider) => !provider.shouldSearch || provider.shouldSearch(context));
}

export function providerLabels() {
  return [...BOOK_SEARCH_PROVIDERS, ...COMIC_SEARCH_PROVIDERS].map((provider) => provider.label);
}
