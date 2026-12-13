'use client';
// Phones: the top of Home — big "Library" title, filter chips, then the "Recently added" and
// "Suggested by friends" shelf rows above the full cover grid. Computers keep their own header.
// Each row shows at most 12 books and folds away from its heading; the choice is remembered.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { lightHaptic } from '@/lib/ui/haptic';
import { StripArrows } from '@/components/strip-arrows';

import { DESK_ROW_SIZE, HOME_CHIPS, ROW_SIZE, activeHomeChip, homeRows } from '@/lib/home-rows';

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
        {/* The heading folds the row: the count sits by the title, the arrow says fold / unfold. */}
        <button type="button" className="home-row-head home-row-toggle" aria-expanded={!folded} aria-controls={listId} onClick={toggle} title={folded ? t('homeRowShow') : t('homeRowHide')}>
          <h2>{title}<span className="home-row-count">{books.length}</span></h2>
          <ChevronDown className="home-row-chevron" size={18} aria-hidden="true" />
        </button>
      </div>
      {!folded && <div className="strip-wrap">
      <StripArrows target={strip} t={t} />
      <ul ref={strip} id={listId} className="home-strip">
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
      </div>}
    </section>
  );
}

// tools: computers only, Sort and View beside the chips (phones have them in the filter sheet).
export function HomeTop({ t, books, count, readFilter, activeTab, onChip, renderCover, onOpen, showRows, recentInGrid = false, tools = null }) {
  const current = activeHomeChip(readFilter, activeTab);
  // Computers have room for longer rows (scrolled with the ‹ › on the covers).
  const [rowLimit, setRowLimit] = useState(ROW_SIZE);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 801px)');
    const update = () => setRowLimit(media.matches ? DESK_ROW_SIZE : ROW_SIZE);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const { recent, suggested } = homeRows(books, rowLimit);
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
          {/* The grid's default order is already newest first, so the row would repeat it. */}
          {!recentInGrid && <Row id="recent" title={t('homeRecentlyAdded')} books={recent} renderCover={renderCover} onOpen={onOpen} t={t} />}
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
