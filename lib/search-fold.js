// Folds text for matching what a reader types against titles and authors: case and accents
// fall away, Turkish dotted and dotless i (I, İ, ı, i) all become i, German ß becomes ss, and
// letters of any script stay (so Cyrillic or Greek titles can be searched too).
const special = { ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ł: 'l', þ: 'th' };
export function foldSearchText(value = '') {
  return String(value ?? '')
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ıßæœøđłþ]/g, (char) => special[char])
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
