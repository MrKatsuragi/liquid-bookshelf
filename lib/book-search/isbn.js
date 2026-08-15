export function normalizeIsbn(value = '') {
  return String(value).toUpperCase().replace(/[^0-9X]/g, '');
}

export function isValidIsbn10(value = '') {
  const isbn = normalizeIsbn(value);
  if (!/^\d{9}[\dX]$/.test(isbn)) return false;

  const sum = [...isbn].reduce((total, character, index) => {
    const digit = character === 'X' ? 10 : Number(character);
    return total + digit * (10 - index);
  }, 0);
  return sum % 11 === 0;
}

export function isValidIsbn13(value = '') {
  const isbn = normalizeIsbn(value);
  if (!/^(978|979)\d{10}$/.test(isbn)) return false;

  const sum = [...isbn.slice(0, 12)].reduce(
    (total, character, index) => total + Number(character) * (index % 2 === 0 ? 1 : 3),
    0,
  );
  return (10 - (sum % 10)) % 10 === Number(isbn[12]);
}

export function isValidIsbn(value = '') {
  const isbn = normalizeIsbn(value);
  return isbn.length === 10 ? isValidIsbn10(isbn) : isValidIsbn13(isbn);
}

export function isbn10To13(value = '') {
  const isbn10 = normalizeIsbn(value);
  if (!isValidIsbn10(isbn10)) return '';

  const firstTwelve = `978${isbn10.slice(0, 9)}`;
  const sum = [...firstTwelve].reduce(
    (total, character, index) => total + Number(character) * (index % 2 === 0 ? 1 : 3),
    0,
  );
  return `${firstTwelve}${(10 - (sum % 10)) % 10}`;
}

export function isbnParts(value = '') {
  const normalized = normalizeIsbn(value);
  if (!isValidIsbn(normalized)) return { isbn10: '', isbn13: '', normalized, valid: false };
  if (normalized.length === 10) {
    return { isbn10: normalized, isbn13: isbn10To13(normalized), normalized, valid: true };
  }
  return { isbn10: '', isbn13: normalized, normalized, valid: true };
}

export function extractValidIsbn(value = '') {
  const text = String(value || '');
  const candidates = [
    ...text.matchAll(/(?:97[89][\d\s-]{10,20}\d)/g),
    ...text.matchAll(/(?:\d[\d\s-]{7,16}[\dXx])/g),
  ];

  for (const match of candidates) {
    const isbn = normalizeIsbn(match[0]);
    if (isValidIsbn(isbn)) return isbn;
  }
  const direct = normalizeIsbn(text);
  return isValidIsbn(direct) ? direct : '';
}

export function extractBookBarcode(value = '') {
  const isbn = normalizeIsbn(value);
  return isValidIsbn13(isbn) ? isbn : '';
}
