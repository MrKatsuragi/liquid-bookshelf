'use client';
// Phones: the top of Home — big "Library" title, filter chips, then the "Recently added" and
// "Suggested by friends" shelf rows above the full cover grid. Computers keep their own header.
import { ChevronRight } from 'lucide-react';
import { lightHaptic } from '@/lib/ui/haptic';

import { HOME_CHIPS, activeHomeChip, homeRows } from '@/lib/home-rows';

function Row({ title, books, renderCover, onOpen, onSeeAll, t }) {
  if (!books.length) return null;
  return (
    <section className="home-row" aria-label={title}>
      <div className="home-row-head">
        <h2>{title}</h2>
        {onSeeAll && <button type="button" className="home-see-all" onClick={onSeeAll}>{t('discoverSeeAll')}<ChevronRight size={15} aria-hidden="true" /></button>}
      </div>
      <ul className="home-strip">
        {books.map((book) => (
          <li key={book.id}>
            <button type="button" className="home-item" onClick={() => { lightHaptic(); onOpen(book); }}>
              <span className="home-item-cover">{renderCover(book)}</span>
              <span className="home-item-title">{book.title}</span>
              {book.author && <span className="home-item-sub">{book.author}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomeTop({ t, books, count, readFilter, activeTab, onChip, onSeeAllRecent, onSeeAllSuggested, renderCover, onOpen, showRows }) {
  const current = activeHomeChip(readFilter, activeTab);
  const { recent, suggested } = homeRows(books);
  return (
    <div className="home-top">
      <h1 className="home-title">{t('homeTitle')}</h1>
      <div className="home-chips" role="group" aria-label={t('filtersTitle')}>
        {HOME_CHIPS.map(([id, key]) => (
          <button key={id} type="button" className={current === id ? 'active' : ''} aria-pressed={current === id} onClick={() => onChip(id)}>{t(key)}</button>
        ))}
      </div>
      {showRows && (
        <>
          <Row title={t('homeRecentlyAdded')} books={recent} renderCover={renderCover} onOpen={onOpen} onSeeAll={onSeeAllRecent} t={t} />
          <Row title={t('homeSuggested')} books={suggested} renderCover={renderCover} onOpen={onOpen} onSeeAll={onSeeAllSuggested} t={t} />
        </>
      )}
      {/* A chip already says what the grid shows, so the "All books" heading is only for All. */}
      {current === 'all' && <div className="home-row-head home-all-head">
        <h2>{t('homeAllBooks')}</h2>
        <span className="home-count">{t('homeBookCount', { count })}</span>
      </div>}
    </div>
  );
}
