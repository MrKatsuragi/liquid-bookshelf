import { isValidIsbn10, isValidIsbn13, normalizeIsbn } from './isbn.js';

const supportedScannerFormats = new Set(['ean_13', 'ean_8', 'upc_a', 'upc_e']);

export function detectIdentifier(input = '', formatHint = '') {
  const raw = String(input || '').trim();
  if (!raw) return { type: 'text', value: '', raw, lookup: 'text' };

  const normalizedFormat = normalizeBarcodeFormat(formatHint);
  const identifierSyntax = /^[\dXx\s+.-]+$/.test(raw);
  if (!identifierSyntax) return { type: 'text', value: raw, raw, lookup: 'text' };

  const isbn = normalizeIsbn(raw);
  if (isValidIsbn10(isbn)) {
    return { type: 'isbn10', value: isbn, raw, lookup: 'isbn', format: normalizedFormat };
  }
  if (isValidIsbn13(isbn)) {
    return { type: 'isbn13', value: isbn, raw, lookup: 'isbn', format: normalizedFormat };
  }

  const digits = raw.replace(/\D/g, '');
  const extended = splitExtendedComicBarcode(digits);
  if (extended) {
    return {
      type: 'comic_barcode',
      value: digits,
      raw,
      lookup: 'comic',
      format: normalizedFormat,
      baseValue: extended.baseValue,
      supplemental: extended.supplemental,
    };
  }

  if (normalizedFormat === 'upc_e' && [6, 8].includes(digits.length)) {
    return { type: 'upc', value: digits, raw, lookup: 'comic', format: normalizedFormat };
  }
  if (digits.length === 12 && isValidGtin(digits)) {
    return { type: 'upc', value: digits, raw, lookup: 'comic', format: normalizedFormat || 'upc_a' };
  }
  if ([8, 13, 14].includes(digits.length) && isValidGtin(digits)) {
    return { type: 'ean', value: digits, raw, lookup: 'identifier', format: normalizedFormat };
  }
  if (digits && digits.length === raw.replace(/[\s+.-]/g, '').length) {
    return { type: 'unknown_numeric', value: digits, raw, lookup: 'identifier', format: normalizedFormat };
  }

  return { type: 'text', value: raw, raw, lookup: 'text' };
}

export function isExactIdentifier(detected) {
  return Boolean(detected?.value && detected.type !== 'text');
}

export function isScannableIdentifier(detected) {
  return isExactIdentifier(detected)
    && (detected.type !== 'unknown_numeric' || detected.value.length >= 6);
}

export function identifierStatusKey(detected) {
  return {
    isbn10: 'isbn10Detected',
    isbn13: 'isbn13Detected',
    upc: 'comicBarcodeDetected',
    comic_barcode: 'comicBarcodeDetected',
    ean: 'barcodeDetected',
    unknown_numeric: 'numericIdentifierDetected',
  }[detected?.type] || '';
}

export function scannerFormats(formats = []) {
  return formats.map(normalizeBarcodeFormat).filter((format) => supportedScannerFormats.has(format));
}

export function normalizeBarcodeFormat(value = '') {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replaceAll('-', '_')
    .replace(/^ean13$/, 'ean_13')
    .replace(/^ean8$/, 'ean_8')
    .replace(/^upca$/, 'upc_a')
    .replace(/^upce$/, 'upc_e');
}

export function isValidGtin(value = '') {
  const digits = String(value || '').replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(digits.length)) return false;
  const body = digits.slice(0, -1);
  const sum = [...body].reduce((total, digit, index) => {
    const distanceFromRight = body.length - 1 - index;
    return total + Number(digit) * (distanceFromRight % 2 === 0 ? 3 : 1);
  }, 0);
  return (10 - (sum % 10)) % 10 === Number(digits.at(-1));
}

function splitExtendedComicBarcode(digits) {
  if (![17, 18].includes(digits.length)) return null;
  const baseLength = digits.length - 5;
  const baseValue = digits.slice(0, baseLength);
  if (!isValidGtin(baseValue)) return null;
  return { baseValue, supplemental: digits.slice(baseLength) };
}
