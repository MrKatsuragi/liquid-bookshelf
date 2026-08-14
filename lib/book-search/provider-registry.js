// Public bibliographic providers used by the server-side search pipeline.
// This registry is metadata, not a per-search fan-out list.
export const BOOK_SEARCH_PROVIDERS = [
  { id: 'google-books', label: 'Google Books', type: 'API', languages: ['tr', 'en', 'de'] },
  { id: 'open-library', label: 'Open Library', type: 'API', languages: ['tr', 'en', 'de'] },
  { id: 'kitapyurdu', label: 'Kitapyurdu', type: 'structured HTML/JSON-LD', languages: ['tr'] },
  { id: 'dnb-sru', label: 'Deutsche Nationalbibliothek SRU', type: 'SRU', languages: ['de'] },
];

// Broad publisher vocabulary used for metadata normalization and targeted
// query expansion. It never causes one request per publisher.
export const TURKISH_PUBLISHERS = [
  'Can Yayınları', 'Türkiye İş Bankası Kültür Yayınları', 'Yapı Kredi Yayınları',
  'İletişim Yayınları', 'Doğan Kitap', 'Pegasus Yayınları', 'Timaş', 'Kronik Kitap',
  'Alfa', 'Everest', 'Metis', 'Sel Yayıncılık', 'Ayrıntı', 'İthaki', 'Artemis',
  'Martı', 'Destek', 'Profil Kitap', 'Kırmızı Kedi', 'Remzi Kitabevi', 'Epsilon',
  'Tudem', 'Günışığı Kitaplığı', 'Beyaz Balina', 'Nemesis', 'Parodi', 'Eksik Parça',
  'Yabancı', 'Pegasus Çocuk', 'Mundi', 'Doğan Egmont', 'Gerekli Kitap', 'KDY',
  'Mavi Bulut', 'Türkiye İş Bankası', 'İnkılâp Kitabevi', 'Nobel Akademik',
  'Ankara Yayıncılık', 'İnsan Yayınları', 'Dergâh Yayınları', 'Hece Yayınları',
  'Panama Yayıncılık', 'Karbon Kitaplar', 'İş Bankası Kültür', 'Beta', 'Final',
  'Marmara Çizgi', 'Gerekli Şeyler', 'Lal Kitap', 'Çizgi Düşler', 'Athica',
];

export function providerLabels() {
  return BOOK_SEARCH_PROVIDERS.map((provider) => provider.label);
}
