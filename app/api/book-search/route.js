import { NextResponse } from 'next/server';

const googleEndpoint = 'https://www.googleapis.com/books/v1/volumes';
const openLibraryEndpoint = 'https://openlibrary.org/search.json';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim();

  if (!query) {
    return NextResponse.json({ results: [] });
  }

  try {
    const [turkishGoogle, generalGoogle, openLibrary] = await Promise.allSettled([
      searchGoogleBooks(query, true),
      searchGoogleBooks(query, false),
      searchOpenLibrary(query),
    ]);

    const merged = [
      ...(turkishGoogle.status === 'fulfilled' ? turkishGoogle.value : []),
      ...(generalGoogle.status === 'fulfilled' ? generalGoogle.value : []),
      ...(openLibrary.status === 'fulfilled' ? openLibrary.value : []),
    ];

    return NextResponse.json({ results: uniqueResults(merged).slice(0, 12) });
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Book search failed' }, { status: 500 });
  }
}

async function searchGoogleBooks(query, turkishOnly) {
  const params = new URLSearchParams({
    q: query,
    maxResults: '12',
    printType: 'books',
    orderBy: 'relevance',
    country: turkishOnly ? 'TR' : 'US',
  });
  if (turkishOnly) params.set('langRestrict', 'tr');

  const response = await fetch(`${googleEndpoint}?${params}`, { next: { revalidate: 3600 } });
  if (!response.ok) return [];

  const data = await response.json();
  return (data.items || []).map((volume) => {
    const info = volume.volumeInfo || {};
    const authors = info.authors || [];
    const year = info.publishedDate?.slice(0, 4) || '';
    const cover =
      info.imageLinks?.extraLarge ||
      info.imageLinks?.large ||
      info.imageLinks?.medium ||
      info.imageLinks?.thumbnail ||
      info.imageLinks?.smallThumbnail ||
      '';

    return {
      id: `google-${volume.id}`,
      source: 'Google Books',
      title: info.title || '',
      author: authors.join(', '),
      cover_url: cover.replace('http://', 'https://'),
      language: info.language || '',
      publisher: info.publisher || '',
      year,
      isbn: firstIsbn(info.industryIdentifiers),
      score: turkishOnly || info.language === 'tr' ? 0 : 1,
    };
  });
}

async function searchOpenLibrary(query) {
  const params = new URLSearchParams({
    q: query,
    limit: '12',
    fields: 'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn',
  });
  const response = await fetch(`${openLibraryEndpoint}?${params}`, { next: { revalidate: 3600 } });
  if (!response.ok) return [];

  const data = await response.json();
  return (data.docs || []).map((book) => {
    const language = Array.isArray(book.language) ? book.language[0] : '';
    const publisher = Array.isArray(book.publisher) ? book.publisher[0] : '';
    return {
      id: `openlibrary-${book.key}`,
      source: 'Open Library',
      title: book.title || '',
      author: (book.author_name || []).join(', '),
      cover_url: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg` : '',
      language,
      publisher,
      year: book.first_publish_year ? String(book.first_publish_year) : '',
      isbn: Array.isArray(book.isbn) ? book.isbn[0] : '',
      score: language === 'tur' || language === 'tr' ? 0.5 : 2,
    };
  });
}

function firstIsbn(identifiers = []) {
  return identifiers.find((item) => item.type === 'ISBN_13')?.identifier || identifiers[0]?.identifier || '';
}

function uniqueResults(results) {
  const seen = new Set();
  return results
    .filter((book) => book.title)
    .sort((a, b) => a.score - b.score)
    .filter((book) => {
      const key = `${book.title.toLowerCase()}|${book.author.toLowerCase()}|${book.year}|${book.isbn}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
