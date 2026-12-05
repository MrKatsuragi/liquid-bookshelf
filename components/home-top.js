'use client';
// Phones: the top of Home — big "Library" title, filter chips, then the "Recently added" and
// "Suggested by friends" shelf rows above the full cover grid. Computers keep their own header.
// Each row shows at most 12 books and folds away from its heading; the choice is remembered.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { lightHaptic } from '@/lib/ui/haptic';
import { StripArrows } from '@/components/strip-arrows';

import { HOME_CHIPS, activeHomeChip, homeRows } from '@/lib/home-rows';

const foldedKey = 'liquid-bookshelf:home-rows-folded';

function readFolded() {
  try { return JSON.parse(localStorage.getItem(foldedKey) || '{}') || {}; } catch { return {}; }
}

function Row({ id, title, books, renderCover, onOpen, t }) {
  const [folded, setFolded] = useState(false);
  const strip = useRef(null);
  useEffect(() => { setFolded(Boolean(readFolded()[id])); }, [id]);
  function toggle() {
    const next = !folded;
    setFolded(next);
    try { localStorage.setItem(foldedKey, JSON.stringify({ ...readFolded(), [id]: next })); } catch { /* private mode */ }
  }
  if (!books.length) return null;
  const listId = `home-row-${id}`;
  return (
    <section className={`home-row${folded ? ' is-folded' : ''}`} aria-label={title}>
      <div className="home-row-bar">
        <button type="button" className="home-row-head home-row-toggle" aria-expanded={!folded} aria-controls={listId} onClick={toggle}>
          <h2>{title}</h2>
          <span className="home-row-count">{books.length}<ChevronDown size={17} aria-hidden="true" /></span>
        </button>
        {!folded && <StripArrows target={strip} t={t} />}
      </div>
      {!folded && <ul ref={strip} id={listId} className="home-strip">
        {books.map((book) => (
          <li key={book.id}>
            <button type="button" className="home-item" onClick={() => { lightHaptic(); onOpen(book); }}>
              <span className="home-item-cover">{renderCover(book)}</span>
              <span className="home-item-title">{book.title}</span>
              {book.author && <span className="home-item-sub">{book.author}</span>}
            </button>
          </li>
        ))}
      </ul>}
    </section>
  );
}

// tools: computers only, Sort and View beside the chips (phones have them in the filter sheet).
export function HomeTop({ t, books, count, readFilter, activeTab, onChip, renderCover, onOpen, showRows, tools = null }) {
  const current = activeHomeChip(readFilter, activeTab);
  const { recent, suggested } = homeRows(books);
  return (
    <div className="home-top">
      <h1 className="home-title">{t('homeTitle')}</h1>
      <div className="home-chips-bar" data-tour="filters-menu">
        <div className="home-chips" role="group" aria-label={t('filtersTitle')}>
          {HOME_CHIPS.map(([id, key]) => (
            <button key={id} type="button" className={current === id ? 'active' : ''} aria-pressed={current === id} onClick={() => onChip(id)}>{t(key)}</button>
          ))}
        </div>
        {tools && <div className="home-tools">{tools}</div>}
      </div>
      {showRows && (
        <>
          <Row id="recent" title={t('homeRecentlyAdded')} books={recent} renderCover={renderCover} onOpen={onOpen} t={t} />
          <Row id="suggested" title={t('homeSuggested')} books={suggested} renderCover={renderCover} onOpen={onOpen} t={t} />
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
