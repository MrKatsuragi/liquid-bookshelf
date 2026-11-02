"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, BookCheck, Hourglass, Shuffle } from 'lucide-react';
import { discoveryModules, shelfFillers } from '@/lib/discovery-modules';
import { localDateKey } from '@/lib/daily-book';

const moduleCopy = {
  today: { label: 'todaysPick', copy: 'discoveryDailyCopy', Icon: Sparkles },
  again: { label: 'discoveryReadAgain', copy: 'discoveryAgainCopy', Icon: BookCheck },
  shelf: { label: 'discoveryFromShelf', copy: 'discoveryShelfCopy', Icon: Hourglass },
  another: { label: 'discoveryAnotherPick', copy: 'discoveryAnotherCopy', Icon: Shuffle },
};
// Muted cloth colours for the closed spines; a book keeps its colour every day.
const spineColors = ['#365a5c', '#6d4c3b', '#46566e', '#5a6847', '#76555b', '#3e5148', '#6b5f45', '#4d4766'];
const idSum = (id) => [...String(id)].reduce((sum, character) => sum + character.codePointAt(0), 0);
const spineColor = (id) => spineColors[idSum(id) % spineColors.length];

// A neighbouring book from the reader's own shelf: decoration only, never interactive.
function FillerSpine({ book, depth }) {
  const seed = idSum(book.id);
  return <span className="shelf-filler" data-depth={depth} aria-hidden="true"
    style={{ '--spine-color': spineColor(book.id), '--filler-width': `${26 + (seed % 4) * 4}px`, '--filler-ratio': 0.86 + (seed % 5) * 0.03 }}>
    <span>{book.title}</span>
  </span>;
}

export default function LibraryHighlights(props) {
  return props.dailyBook ? <Discovery key={props.dailyBook.id} {...props} /> : null;
}

function Discovery({ dailyBook, books = [], renderCover, renderBadges, onOpen, t }) {
  const dateKey = useMemo(() => localDateKey(), []);
  const cards = useMemo(() => discoveryModules({ dailyBook, books, dateKey }).map(({ id, book }) => ({ id, book, ...moduleCopy[id] })), [books, dailyBook, dateKey]);
  const fillers = useMemo(() => shelfFillers({ books, exclude: cards.map((card) => card.book.id), dateKey }), [books, cards, dateKey]);
  const [active, setActive] = useState(0);
  const gesture = useRef(null);
  const suppressOpen = useRef(false);
  const current = cards[Math.min(active, cards.length - 1)];
  useEffect(() => { if (active >= cards.length) setActive(0); }, [active, cards.length]);
  if (!current) return null;

  const go = (index) => setActive((index + cards.length) % cards.length);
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
    go(active + (dx < 0 ? 1 : -1));
    window.setTimeout(() => { suppressOpen.current = false; }, 120);
  }
  function onKeyDown(event) {
    if (event.key === 'ArrowRight') { event.preventDefault(); go(active + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); go(active - 1); }
  }
  const open = (book) => { if (!suppressOpen.current) onOpen(book); };
  const { Icon } = current;

  return <section className="library-highlights shelf-feed" data-tour="discovery" aria-label={t('libraryHighlights')} onKeyDown={onKeyDown}
    onPointerDown={startGesture} onPointerUp={finishGesture} onPointerCancel={() => { gesture.current = null; }}>
    <div className="shelf-feed-shelf">
    {fillers.left.map(({ book, depth }) => <FillerSpine key={book.id} book={book} depth={depth} />)}
    <div className="shelf-feed-books" style={{ '--count': cards.length }}>
      {cards.map((card, index) => {
        const isOpen = index === active;
        return <button key={`${card.id}-${card.book.id}`} type="button" className="shelf-book" data-state={isOpen ? 'open' : 'closed'}
          style={{ '--i': index, '--after': index > active ? 1 : 0, '--spine-color': spineColor(card.book.id) }}
          aria-label={isOpen ? t('discoveryOpen', { title: card.book.title }) : t('discoveryShow', { label: t(card.label) })}
          aria-current={isOpen ? 'true' : undefined}
          onClick={() => (isOpen ? open(card.book) : go(index))}>
          <span className="shelf-book-spine" aria-hidden="true"><span>{card.book.title}</span></span>
          <span className="shelf-book-cover" aria-hidden="true">{renderCover?.(card.book)}</span>
        </button>;
      })}
    </div>
    {fillers.right.map(({ book, depth }) => <FillerSpine key={book.id} book={book} depth={depth} />)}
    </div>
    <div className="shelf-feed-details" key={`${current.id}-${current.book.id}`} aria-live="polite">
      <p className="shelf-feed-label"><Icon size={15} aria-hidden="true" />{t(current.label)}</p>
      <button type="button" className="shelf-feed-title" onClick={() => open(current.book)}>{current.book.title}</button>
      <p className="shelf-feed-author">{current.book.author}</p>
      <div className="shelf-feed-status">{renderBadges?.(current.book)}</div>
      <p className="shelf-feed-copy">{t(current.copy)}</p>
      {cards.length > 1 && <nav className="shelf-feed-nav" aria-label={t('discoveryCards')}>
        <button type="button" className="icon-button soft" aria-label={t('discoveryPrevious', { title: cards[(active - 1 + cards.length) % cards.length].book.title })} onClick={() => go(active - 1)}><ChevronLeft size={18} /></button>
        <span>{active + 1} / {cards.length}</span>
        <button type="button" className="icon-button soft" aria-label={t('discoveryNext', { title: cards[(active + 1) % cards.length].book.title })} onClick={() => go(active + 1)}><ChevronRight size={18} /></button>
      </nav>}
    </div>
  </section>;
}
