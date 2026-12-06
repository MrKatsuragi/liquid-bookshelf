"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, BookCheck, Flame } from 'lucide-react';
import { discoveryModules, shelfFillers } from '@/lib/discovery-modules';
import { localDateKey } from '@/lib/daily-book';
import { coverTone } from '@/lib/ui/cover-tone';
import { recordDismissDebug } from '@/lib/ui/dismiss-debug';

const moduleCopy = {
  today: { label: 'todaysPick', copy: 'discoveryDailyCopy', Icon: CalendarDays },
  again: { label: 'discoveryReadAgain', copy: 'discoveryAgainCopy', Icon: BookCheck },
  hot: { label: 'hotTopicLabel', copy: 'hotTopicCopy', Icon: Flame },
};
// Cloth colours used until (or instead of, when a cover can't be read) the cover's own colour.
const spineColors = ['#365a5c', '#6d4c3b', '#46566e', '#5a6847', '#76555b', '#3e5148', '#6b5f45', '#4d4766'];
const idSum = (id) => [...String(id)].reduce((sum, character) => sum + character.codePointAt(0), 0);
const spineColor = (id) => spineColors[idSum(id) % spineColors.length];
// Bindings (gilt rules, leather bands, raised bands, gilt lattice); see [data-spine] in social-preview.css.
const spineStyles = 4;
// The page-turn sequence: the open book turns to its spine, the chosen book slides into
// its place and is pulled out, then turns to show its cover. Only those two books move.
const timings = { close: 380, move: 460, open: 480 };
const reducedTimings = { close: 160, move: 180, open: 200 };
// Covers are only read for the bookends nearest the featured books; farther ones keep cloth
// colours. Touch devices read fewer: each read is a full-size image decode.
const tonedDepth = () => (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 2 : 4);
const fillerStep = 34; // average bookend width plus gap, in px
const maxPerSide = 14;

// Reads the cover the probe renders and returns its average colour for the spine.
function useSpineTone(probe) {
  const [tone, setTone] = useState(null);
  useEffect(() => {
    const element = probe.current;
    if (!element) return undefined;
    let active = true, lastSrc = '';
    const check = () => {
      const src = element.querySelector('img')?.currentSrc || element.querySelector('img')?.src || '';
      if (!src || src === lastSrc) return;
      lastSrc = src;
      coverTone(src).then((result) => { if (active && result) setTone(result); });
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(element, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    return () => { active = false; observer.disconnect(); };
  }, [probe]);
  return tone;
}

function toneStyle(tone, id) {
  return { '--spine-color': tone?.color || spineColor(id), '--spine-text': tone?.text || '#f4efe4' };
}

// New releases for the feed, fetched once per day per tab (the server caches them too).
function useHotTopics(dateKey) {
  const [books, setBooks] = useState([]);
  useEffect(() => {
    const key = 'liquid-bookshelf:hot-topics';
    try { const cached = JSON.parse(sessionStorage.getItem(key) || 'null'); if (cached?.dateKey === dateKey) { setBooks(cached.books || []); return undefined; } } catch { /* Storage may be unavailable. */ }
    const controller = new AbortController();
    fetch('/api/hot-topics', { signal: controller.signal }).then((response) => response.ok ? response.json() : null).then((data) => {
      const next = Array.isArray(data?.books) ? data.books : [];
      setBooks(next);
      try { sessionStorage.setItem(key, JSON.stringify({ dateKey, books: next })); } catch { /* Storage may be unavailable. */ }
    }).catch(() => {});
    return () => controller.abort();
  }, [dateKey]);
  return books;
}

// A neighbouring book from the reader's own shelf: decoration only, never interactive.
function FillerSpine({ book, depth, renderCover }) {
  const probe = useRef(null);
  const tone = useSpineTone(probe);
  const toned = depth <= tonedDepth();
  const seed = idSum(book.id);
  return <span className="shelf-filler" data-depth={depth} data-spine={seed % spineStyles} aria-hidden="true"
    style={{ ...toneStyle(tone, book.id), '--filler-width': `${26 + (seed % 4) * 4}px`, '--filler-ratio': 0.86 + (seed % 5) * 0.03 }}>
    {toned && <span className="shelf-tone-probe" ref={probe}>{renderCover?.(book)}</span>}
    <span className="shelf-spine-title"><span>{book.title}</span></span>
  </span>;
}

function FeaturedBook({ card, index, state, onSelect, label }) {
  const probe = useRef(null);
  const tone = useSpineTone(probe);
  return <button type="button" className="shelf-book" data-state={state.open === index ? 'open' : 'closed'} data-pulled={state.pulled === index || undefined}
    style={{ ...toneStyle(tone, card.book.id), '--i': index, '--after': state.gap !== null && index > state.gap ? 1 : 0 }}
    aria-label={label} aria-current={state.open === index ? 'true' : undefined} onClick={onSelect}>
    <span className="shelf-book-spine" data-spine={idSum(card.book.id) % spineStyles} aria-hidden="true"><span className="shelf-spine-title"><span>{card.book.title}</span></span></span>
    <span className="shelf-book-cover" aria-hidden="true" ref={probe}>{card.cover}</span>
  </button>;
}

export default function LibraryHighlights(props) {
  return props.dailyBook ? <Discovery key={props.dailyBook.id} {...props} /> : null;
}

function Discovery({ dailyBook, books = [], renderCover, renderBadges, onOpen, languageLabel, searching = false, t }) {
  const dateKey = useMemo(() => localDateKey(), []);
  const hotBooks = useHotTopics(dateKey);
  const cards = useMemo(() => discoveryModules({ dailyBook, books, dateKey, hotBooks }).map(({ id, book }) => ({ id, book, cover: renderCover?.(book, { full: true }), ...moduleCopy[id],
    params: id === 'hot' ? { language: languageLabel?.(book.hotLanguage) || book.hotLanguage } : undefined })), [books, dailyBook, dateKey, hotBooks, renderCover, languageLabel]);
  // Only as many bookends as reach the shelf's edges: phones get a handful, wide screens more.
  const shelf = useRef(null);
  const group = useRef(null);
  const [perSide, setPerSide] = useState(2);
  useEffect(() => {
    const element = shelf.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const free = (element.clientWidth - (group.current?.offsetWidth || 0)) / 2;
      setPerSide(Math.max(0, Math.min(maxPerSide, Math.ceil(free / fillerStep) + 1)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const fillers = useMemo(() => shelfFillers({ books, exclude: cards.map((card) => card.book.id), dateKey, perSide }), [books, cards, dateKey, perSide]);
  // gap: where the row makes room for an open cover; pulled: the book drawn forward
  // before it opens; open: the book showing its cover.
  const [state, setState] = useState({ active: 0, gap: 0, pulled: null, open: 0 });
  const busy = useRef(false);
  const timers = useRef([]);
  const gesture = useRef(null);
  const suppressOpen = useRef(false);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  useEffect(() => { if (state.active >= cards.length) setState({ active: 0, gap: 0, pulled: null, open: 0 }); }, [state.active, cards.length]);
  const current = cards[Math.min(state.active, cards.length - 1)];
  if (!current) return null;

  function go(target) {
    const next = (target + cards.length) % cards.length;
    if (busy.current || next === state.active) return;
    // Reduced motion keeps the same story as short fades (the CSS drops the 3D turn).
    const steps = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? reducedTimings : timings;
    busy.current = true;
    const at = (delay, update) => timers.current.push(window.setTimeout(() => { recordDismissDebug('feed-step', { ...update, from: state.active, to: next, bookends: fillers.left.length + fillers.right.length }); setState((previous) => ({ ...previous, ...update })); }, delay));
    let elapsed = 0;
    at(elapsed, { open: null });
    elapsed += steps.close;
    at(elapsed, { gap: next, pulled: next });
    elapsed += steps.move;
    at(elapsed, { open: next, pulled: null, active: next });
    elapsed += steps.open;
    timers.current.push(window.setTimeout(() => { busy.current = false; }, elapsed));
  }
  function startGesture(event) {
    if (event.pointerType === 'mouse') return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function finishGesture(event) {
    const start = gesture.current;
    gesture.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(event.clientY - start.y) * 1.2) return;
    suppressOpen.current = true;
    go(state.active + (dx < 0 ? 1 : -1));
    window.setTimeout(() => { suppressOpen.current = false; }, 120);
  }
  function onKeyDown(event) {
    if (event.key === 'ArrowRight') { event.preventDefault(); go(state.active + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); go(state.active - 1); }
  }
  const open = (book) => { if (!suppressOpen.current && !busy.current) onOpen(book); };
  const { Icon } = current;

  return <section className="library-highlights shelf-feed" data-searching={searching || undefined} data-tour="discovery" aria-label={t('libraryHighlights')} onKeyDown={onKeyDown}
    onPointerDown={startGesture} onPointerUp={finishGesture} onPointerCancel={() => { gesture.current = null; }}>
    <div className="shelf-feed-shelf" ref={shelf}>
      <div className="shelf-feed-row">
        {fillers.left.map(({ book, depth }) => <FillerSpine key={book.id} book={book} depth={depth} renderCover={renderCover} />)}
        <div className="shelf-feed-books" ref={group} style={{ '--count': cards.length }}>
          {cards.map((card, index) => <FeaturedBook key={`${card.id}-${card.book.id}`} card={card} index={index} state={state}
            label={state.open === index ? t('discoveryOpen', { title: card.book.title }) : t('discoveryShow', { label: t(card.label, card.params) })}
            onSelect={() => (state.open === index ? open(card.book) : go(index))} />)}
        </div>
        {fillers.right.map(({ book, depth }) => <FillerSpine key={book.id} book={book} depth={depth} renderCover={renderCover} />)}
      </div>
    </div>
    <div className="shelf-feed-details" key={`${current.id}-${current.book.id}`} aria-live="polite">
      {/* The Read/Unread chip sits beside the label, so every card has the same rows. */}
      <div className="shelf-feed-head">
        <p className="shelf-feed-label"><Icon size={15} aria-hidden="true" />{t(current.label, current.params)}</p>
        {!current.book.external && <div className="shelf-feed-status">{renderBadges?.(current.book)}</div>}
      </div>
      {/* Title and author stay together; spare room (a one-line title) goes below them. */}
      <div className="shelf-feed-heading">
        <button type="button" className="shelf-feed-title" onClick={() => open(current.book)}>{current.book.title}</button>
        <p className="shelf-feed-author">{current.book.author}</p>
      </div>
      <p className="shelf-feed-copy">{t(current.copy, current.params)}</p>
      {cards.length > 1 && <nav className="shelf-feed-nav" aria-label={t('discoveryCards')}>
        <button type="button" className="icon-button soft" aria-label={t('discoveryPrevious', { title: cards[(state.active - 1 + cards.length) % cards.length].book.title })} onClick={() => go(state.active - 1)}><ChevronLeft size={18} /></button>
        <span>{state.active + 1} / {cards.length}</span>
        <button type="button" className="icon-button soft" aria-label={t('discoveryNext', { title: cards[(state.active + 1) % cards.length].book.title })} onClick={() => go(state.active + 1)}><ChevronRight size={18} /></button>
      </nav>}
    </div>
  </section>;
}
