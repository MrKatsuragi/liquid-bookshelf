import { normalizeSearchText } from './text.js';

// Book / comic / graphic novel / manga from catalogue evidence: subject tags, the
// publisher (imprints that only publish one kind) and wording in the title.
// Matching runs on normalizeSearchText output (lower case, Turkish/other accents folded).

const MANGA_PUBLISHERS = [
  'viz media', 'viz llc', 'shonen jump', 'kodansha', 'yen press', 'seven seas', 'tokyopop', 'dark horse manga',
  'vertical comics', 'square enix manga', 'shueisha', 'shogakukan', 'kadokawa', 'j novel', 'denpa',
  'gerekli seyler', 'akilcelen', 'komikseyler', 'komik seyler', 'kurukafa', 'athica',
  'carlsen manga', 'egmont manga', 'tokyopop gmbh', 'kaze manga',
];
const COMIC_PUBLISHERS = [
  'marvel', 'dc comics', 'image comics', 'idw publishing', 'boom studios', 'dark horse comics', 'titan comics',
  'oni press', 'dynamite entertainment', 'archie comics', 'fantagraphics', 'drawn quarterly', 'top shelf',
  'oglak', 'presstij', 'jbc yayincilik', 'lal kitap', 'rodeo strip', 'cizgi dusler', 'arka bahce', 'marmara cizgi',
  'tudem cizgi', 'panini comics', 'egmont ehapa', 'splitter verlag', 'dupuis', 'dargaud', 'casterman',
];
const MANGA_WORDS = /\b(manga|manhwa|manhua|light novel|shonen|shojo|seinen|josei)\b/;
const GRAPHIC_NOVEL_WORDS = /\b(graphic novels?|grafik roman|bande dessinee|bandes dessinees)\b/;
const COMIC_WORDS = /\b(comics?|comic books?|comic strips?|cizgi roman(?:lar)?|cizgi romani|fumetti|fumetto|bd|strips?)\b/;

export function inferMediaType({ title = '', subtitle = '', publisher = '', categories = [], series = '', issueNumber = '' } = {}) {
  const subjects = normalizeSearchText((categories || []).join(' | '));
  const pub = normalizeSearchText(publisher);
  const text = normalizeSearchText(`${title} ${subtitle} ${series}`);
  if (MANGA_WORDS.test(subjects) || MANGA_PUBLISHERS.some(name => hasPhrase(pub, name)) || /\bmanga\b/.test(text)) return 'manga';
  if (GRAPHIC_NOVEL_WORDS.test(subjects) || /\bgraphic novel\b/.test(text)) return 'graphic_novel';
  if (COMIC_WORDS.test(subjects) || COMIC_PUBLISHERS.some(name => hasPhrase(pub, name)) || /\b(comics?|cizgi roman)\b/.test(text)) {
    // A numbered issue is a comic; an unnumbered comic-subject book is usually a graphic novel.
    return issueNumber || volumeFromTitle(title).volume ? 'comic' : 'graphic_novel';
  }
  return 'book';
}

// "Naruto 1. Cilt", "One Piece, Vol. 3", "Berserk Volume 12", "Tex Sayı 45", "Saga #7",
// "Cilt 2: …" → { series, volume }. Only explicit volume words or "#", never a bare
// trailing number ("Metro 2033", "1984").
export function volumeFromTitle(title = '') {
  const text = String(title || '').trim();
  const patterns = [
    /^(.+?)[\s,:–-]*(?:vol(?:ume)?\.?|band|bd\.|tome|cilt|sayı|sayi|no\.?|#)\s*(\d{1,4})\b/i,
    /^(.+?)[\s,:–-]+(\d{1,4})\s*\.\s*(?:cilt|kitap|sayı|sayi|bölüm|bolum)\b/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1].trim().length >= 2) return { series: match[1].replace(/[\s,:–-]+$/, '').trim(), volume: String(Number(match[2])) };
  }
  return { series: '', volume: '' };
}

function hasPhrase(text, phrase) {
  return ` ${text} `.includes(` ${phrase} `);
}
