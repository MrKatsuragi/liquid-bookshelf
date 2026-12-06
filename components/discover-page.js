'use client';
// The Discover tab: Today's Pick, then shelf rows of books to find (from /api/discover, which
// asks Open Library). Rows with nothing to show hide themselves; while loading, the rows are
// soft skeletons of the same size, so nothing jumps.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookCheck, BookMarked, ChevronRight, Flame, Library, Search, X } from 'lucide-react';
import { Cover } from '@/components/book-cover';
import { FullPage } from '@/components/full-page';
import { StripArrows } from '@/components/strip-arrows';
import { discoverQueryString, pickDiscoverSeeds, pickLine } from '@/lib/discover';
import { foldSearchText } from '@/lib/search-fold';

const chips = [['all', 'discoverForYou'], ['tur', 'discoverTurkish'], ['ger', 'discoverGerman'], ['eng', 'discoverEnglish'], ['comics', 'discoverComicsChip']];
// Row order on the page. TODO: "Friends are reading" (discoverFriendsReading) needs a cheap
// friends' recent-books endpoint; lib/social has none yet, so the row is left out for now.
const rowLabels = { popular: 'discoverPopular', because: 'discoverBecauseYouRead', new: 'discoverNewReleases', authors: 'discoverMoreFromAuthors', series: 'discoverContinueSeries', short: 'discoverShortReads', classics: 'discoverClassics', awards: 'discoverAwardWinners', comics: 'discoverComics' };
const rowOrder = Object.keys(rowLabels);
const languageOf = { tur: 'tr', ger: 'de', eng: 'en' };

// The top bar's search on Discover: it looks for books to add, so Enter opens Add Book with the
// search already running. Its text is its own; the library search keeps what you typed there.
export function DiscoverSearch({ t, onSearch }) {
  const [value, setValue] = useState('');
  function submit(event) {
    event.preventDefault();
    const query = value.trim();
    if (!query) return;
    event.currentTarget.querySelector('input')?.blur();
    onSearch(query);
    setValue('');
  }
  return (
    <form className="library-search library-search-mobile discover-bar-search" role="search" onSubmit={submit} data-tour="discover-search">
      <div className="search-filter library-search-box">
        <Search size={18} aria-hidden="true" />
        <input type="search" value={value} onChange={(event) => setValue(event.target.value)} placeholder={t('discoverSearch')} aria-label={t('discoverSearch')} enterKeyHint="search" />
        {value && <button type="button" className="search-clear" aria-label={t('clearSearch')} title={t('clearSearch')} onClick={() => setValue('')}><X size={16} /></button>}
      </div>
    </form>
  );
}

// One answer per query for the whole session (the server and CDN cache it for an hour too).
const responses = new Map();
let lastFilter = 'all';

function loadSections(query) {
  if (!responses.has(query)) {
    responses.set(query, fetch(`/api/discover?${query}`)
      .then((response) => response.ok ? response.json() : { sections: [] })
      .then((data) => Array.isArray(data?.sections) ? data.sections : [])
      .catch(() => [])
      // An empty answer is not remembered, so Try again (or the next visit) asks once more.
      .then((sections) => { if (!sections.length) responses.delete(query); return sections; }));
  }
  return responses.get(query);
}

function ShelfItem({ item, owned, t, onOpenBook, filter }) {
  const book = owned || { title: item.title, author: item.author, cover_url: item.cover };
  // Every book opens its book page: your own copy, or a preview with Add to library (the same
  // shape as a Hot Topic, so Add to library opens Add Book filled in).
  const open = () => {
    if (owned) onOpenBook?.(owned);
    else onOpenBook?.({ external: true, title: item.title, author: item.author, cover_url: item.cover, publication_year: item.year ? String(item.year) : '', language: languageOf[filter] || '', publisher: '', isbn: '' });
  };
  return (
    <li className="discover-item">
      <button type="button" onClick={open} aria-label={owned ? `${item.title}, ${item.author} (${t('discoverInLibrary')})` : `${item.title}, ${item.author}`}>
        <span className="discover-cover"><Cover book={book} />{owned && <span className="discover-owned-mark" aria-hidden="true"><Library size={13} />{t('discoverOnShelf')}</span>}</span>
        <span className="discover-item-title">{item.title}</span>
        <span className="discover-item-sub">{owned ? t('discoverInLibrary') : item.author}</span>
      </button>
    </li>
  );
}

function ShelfRow({ id, title, items, ownedByTitle, t, onOpenBook, filter }) {
  const [all, setAll] = useState(false);
  const strip = useRef(null);
  const headingId = `discover-row-${id}`;
  const item = (entry) => <ShelfItem key={entry.key} item={entry} owned={ownedByTitle.get(foldSearchText(entry.title))} t={t} onOpenBook={onOpenBook} filter={filter} />;
  return (
    <section className="discover-row" aria-labelledby={headingId}>
      <div className="discover-row-head">
        <h2 id={headingId}>{title}</h2>
        {items.length > 3 && (
          <button type="button" className="discover-see-all" aria-haspopup="dialog" onClick={() => setAll(true)}>
            {t('discoverSeeAll')}<ChevronRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="strip-wrap"><StripArrows target={strip} t={t} /><ul ref={strip} className="discover-strip" aria-labelledby={headingId}>{items.map(item)}</ul></div>
      {all && <FullPage title={title} count={items.length} backLabel={t('back')} onClose={() => setAll(false)} className="discover-full">
        <ul className="full-page-grid">{items.map(item)}</ul>
      </FullPage>}
    </section>
  );
}

function SkeletonRow() {
  return (
    <div className="discover-row" aria-hidden="true">
      <div className="discover-row-head"><span className="skeleton-block discover-skeleton-heading" /></div>
      <div className="discover-strip">
        {[0, 1, 2, 3].map((index) => <span key={index} className="discover-item"><span className="skeleton-block discover-cover" /><span className="skeleton-block discover-skeleton-line" /></span>)}
      </div>
    </div>
  );
}

const pickIcons = { todaysPick: Flame, discoverUpNext: BookMarked, discoverReadAgain: BookCheck };

export function DiscoverPage({ t, books = [], dailyBook = null, onOpenBook, onMarkRead, onSearch }) {
  const [filter, setFilter] = useState(lastFilter);
  const seeds = useMemo(() => pickDiscoverSeeds(books), [books]);
  // Books already on the reader's shelf open their own page instead of Add Book.
  const ownedByTitle = useMemo(() => new Map(books.filter((book) => book?.title).map((book) => [foldSearchText(book.title), book])), [books]);
  // The query changes only with the chip or the picked author/series, so this fetches once per
  // mount and chip (and once more if the library finishes loading with different picks).
  const query = discoverQueryString({ filter, ...seeds });
  const [loaded, setLoaded] = useState({ query: '', sections: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadSections(query).then((sections) => { if (!cancelled) setLoaded({ query, sections }); });
    return () => { cancelled = true; };
  }, [query, attempt]);
  const loading = loaded.query !== query;
  const sections = loading ? [] : rowOrder.map((id) => loaded.sections.find((section) => section.id === id)).filter(Boolean);

  const pickStrip = useRef(null);
  const picks = useMemo(() => pickLine(books, dailyBook), [books, dailyBook]);

  function chooseFilter(next) {
    lastFilter = next;
    setFilter(next);
  }

  return (
    <div className="discover-page">
      <header className="discover-head"><h1>{t('discoverTitle')}</h1></header>
      {/* Computers: phones have this search in the top bar. */}
      {onSearch && <div className="discover-page-search"><DiscoverSearch t={t} onSearch={onSearch} /></div>}
      <div className="discover-chips" role="group" aria-label={t('discoverLanguages')}>
        {chips.map(([value, label]) => (
          <button key={value} type="button" className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => chooseFilter(value)}>{t(label)}</button>
        ))}
      </div>

      {picks.length > 0 && (
        <div className="strip-wrap discover-picks-wrap">
          <StripArrows target={pickStrip} t={t} />
          <ul className="discover-picks" ref={pickStrip}>
            {picks.map(({ book, label }, index) => { const Icon = pickIcons[label]; return (
              <li key={book.id || index} className="discover-pick" aria-label={`${t(label)}: ${book.title}`}>
                <button type="button" className="discover-pick-cover" onClick={() => onOpenBook?.(book)} tabIndex={-1} aria-hidden="true"><Cover book={book} large priority={index === 0} /></button>
                <div className="discover-pick-copy">
                  <p className="discover-eyebrow"><Icon size={15} aria-hidden="true" />{t(label)}</p>
                  <h2>{book.title}</h2>
                  {book.author && <p className="discover-pick-author">{book.author}</p>}
                  <div className="discover-pick-actions">
                    {onMarkRead && !book.is_read && <button type="button" className="discover-button primary" onClick={() => onMarkRead(book)}>{t('discoverMarkRead')}</button>}
                    <button type="button" className="discover-button" onClick={() => onOpenBook?.(book)}>{t('discoverOpen')}</button>
                  </div>
                </div>
              </li>
            ); })}
          </ul>
        </div>
      )}

      {!loading && !sections.length && (
        <div className="discover-empty" role="status">
          <p>{t('discoverUnavailable')}</p>
          <button type="button" className="discover-button" onClick={() => { setLoaded({ query: '', sections: [] }); setAttempt((value) => value + 1); }}>{t('discoverRetry')}</button>
        </div>
      )}
      {loading
        ? <div role="status" aria-label={t('discoverLoading')}><SkeletonRow /><SkeletonRow /><SkeletonRow /></div>
        : sections.map((section) => (
          <ShelfRow key={`${filter}-${section.id}`} id={section.id} items={section.items} ownedByTitle={ownedByTitle} t={t} onOpenBook={onOpenBook} filter={filter}
            title={t(rowLabels[section.id], { author: seeds.author })} />
        ))}
    </div>
  );
}

export default DiscoverPage;
