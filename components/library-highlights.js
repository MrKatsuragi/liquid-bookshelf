"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';

const modules = [
  ['Today’s Pick', 'Your shelf picked this one for today.'],
  ['Read Again', 'One you’ve already finished, ready for another visit.'],
  ['From Your Shelf', 'A little nudge from somewhere in your library.'],
  ['Another Pick', 'One more possibility from the books you already keep.'],
];

export default function LibraryHighlights(props) {
  return props.dailyBook ? <Discovery key={props.dailyBook.id} {...props} /> : null;
}

function Discovery({ dailyBook, books = [], cover, badges, renderCover, renderBadges, onOpen, t, discoveryDemo = false }) {
  const spreads = useMemo(() => {
    const candidates = [dailyBook, ...books.filter(book => book?.id !== dailyBook.id && !book?.deleted_at && !book?.archived)];
    const unique = [...new Map(candidates.filter(Boolean).map(book => [book.id, book])).values()];
    const chosen = discoveryDemo && unique.length
      ? Array.from({ length: 4 }, (_, index) => unique[index % unique.length])
      : unique.slice(0, 1);
    return chosen.map((book, index) => ({ book, label: modules[index]?.[0] || 'From Your Shelf', copy: modules[index]?.[1] || modules[2][1] }));
  }, [books, dailyBook, discoveryDemo]);
  const [active, setActive] = useState(0);
  const [motion, setMotion] = useState('');
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  const current = spreads[active] || spreads[0];
  function turn(next, direction) {
    if (!spreads.length || motion || next === active) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const target = (next + spreads.length) % spreads.length;
    setMotion(`${direction}-out`);
    timers.current.forEach(window.clearTimeout);
    if (reduced) {
      setActive(target);
      timers.current = [window.setTimeout(() => setMotion(''), 20)];
      return;
    }
    timers.current = [
      window.setTimeout(() => { setActive(target); setMotion(`${direction}-in`); }, 155),
      window.setTimeout(() => setMotion(''), 340),
    ];
  }
  function open(event) { event.preventDefault(); event.stopPropagation(); onOpen(current.book); }
  return <section className="library-highlights discovery-book" aria-label={t('libraryHighlights')}>
    <article className={`open-book-spread${motion ? ` is-turning-${motion}` : ''}`} data-active-book={current.book.id} data-spread-index={active} aria-busy={motion ? 'true' : undefined}>
      <div className="open-book-page open-book-left" role="button" tabIndex="0" aria-label="Previous discovery spread" aria-disabled={Boolean(motion)} onClick={() => turn(active - 1, 'previous')} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') turn(active - 1, 'previous'); }}>
        <button type="button" className="open-book-book-content" aria-label={`Open ${current.book.title}`} onClick={open} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') open(event); }}>
          <span className="open-book-cover">{renderCover ? renderCover(current.book) : cover}</span>
        </button>
      </div>
      <div className="open-book-page open-book-right" role="button" tabIndex="0" aria-label="Next discovery spread" aria-disabled={Boolean(motion)} onClick={() => turn(active + 1, 'next')} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') turn(active + 1, 'next'); }}>
        <span className="open-book-editorial"><span className="open-book-kicker"><BookOpen size={14}/>{current.label}</span><button type="button" className="open-book-title" onClick={open}>{current.book.title}</button><span className="open-book-author">{current.book.author}</span><span className="open-book-copy">{current.copy}</span>{renderBadges ? renderBadges(current.book) : badges}<small>{active + 1} of {spreads.length}</small></span>
      </div>
      <span className="open-book-gutter" aria-hidden="true" />
    </article>
    <nav className="open-book-dots" aria-label="Discovery spreads">{spreads.map((spread, index) => <button key={`${spread.book.id}-${index}`} type="button" className={index === active ? 'active' : ''} aria-label={`Show ${spread.label}`} aria-current={index === active ? 'true' : undefined} onClick={() => turn(index, index > active ? 'next' : 'previous')} disabled={Boolean(motion)}><span /></button>)}</nav>
  </section>;
}
