"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';

const modules = [['todaysPick','discoveryDailyCopy'],['discoveryReadAgain','discoveryAgainCopy'],['discoveryFromShelf','discoveryShelfCopy'],['discoveryAnotherPick','discoveryAnotherCopy']];

export default function LibraryHighlights(props) {
  return props.dailyBook ? <Discovery key={props.dailyBook.id} {...props} /> : null;
}

function Discovery({ dailyBook, books = [], cover, badges, renderCover, renderBadges, onOpen, t, discoveryDemo = false }) {
  const cards = useMemo(() => {
    const candidates = [dailyBook, ...books.filter(book => book?.id !== dailyBook.id && !book?.deleted_at && !book?.archived)];
    const unique = [...new Map(candidates.filter(Boolean).map(book => [book.id, book])).values()];
    const chosen = discoveryDemo && unique.length ? Array.from({ length: 4 }, (_, index) => unique[index % unique.length]) : unique.slice(0, 1);
    return chosen.map((book, index) => ({ book, label: t(modules[index][0]), copy: t(modules[index][1]), key: `${book.id}-${index}` }));
  }, [books, dailyBook, discoveryDemo, t]);
  const [active, setActive] = useState(0);
  const [moving, setMoving] = useState(false);
  const timer = useRef(null);
  const frame = useRef(null);
  const gesture = useRef(null);
  const suppressOpen = useRef(false);
  useEffect(() => () => { window.clearTimeout(timer.current); window.cancelAnimationFrame(frame.current); }, []);

  function positionFor(index) {
    if (index === active) return 'center';
    if (index === (active - 1 + cards.length) % cards.length) return 'previous';
    if (index === (active + 1) % cards.length) return 'next';
    return 'parked';
  }
  function move(next) {
    if (moving || cards.length < 2 || next === active) return;
    setMoving(true);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.clearTimeout(timer.current);
    window.cancelAnimationFrame(frame.current);
    frame.current = window.requestAnimationFrame(() => {
      frame.current = window.requestAnimationFrame(() => {
        setActive((next + cards.length) % cards.length);
        timer.current = window.setTimeout(() => setMoving(false), reduced ? 40 : 670);
      });
    });
  }
  function open(event, book) { event.preventDefault(); event.stopPropagation(); if (!suppressOpen.current) onOpen(book); }
  function startGesture(event) {
    if (window.innerWidth > 820) return;
    gesture.current = { id:event.pointerId, x:event.clientX, y:event.clientY };
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* Synthetic and older WebKit pointers may not be capturable. */ }
  }
  function finishGesture(event) {
    const start = gesture.current;
    gesture.current = null;
    try { if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* Safe cleanup for an already-ended pointer. */ }
    if (!start || start.id !== event.pointerId || moving) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 52 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
    suppressOpen.current = true;
    move(active + (dx < 0 ? 1 : -1));
    window.setTimeout(() => { suppressOpen.current = false; }, 120);
  }

  return <section className="library-highlights discovery-carousel" data-tour="discovery" aria-label={t('libraryHighlights')}>
    <div className="discovery-stage" aria-live="polite" onPointerDown={startGesture} onPointerUp={finishGesture} onPointerCancel={()=>{gesture.current=null}}>
      {cards.map((card, index) => {
        const position = positionFor(index);
        const center = position === 'center';
        const side = position === 'previous' || position === 'next';
        return <article key={card.key} className={`discovery-card discovery-card-${position}`} data-position={position} data-book-id={card.book.id} aria-hidden={position === 'parked' ? 'true' : undefined} onTransitionEnd={event => { if (event.target === event.currentTarget && moving) setMoving(false); }}>
          <button type="button" className="discovery-card-hit" disabled={position === 'parked' || moving} aria-label={center ? t('discoveryOpen',{title:card.book.title}) : position === 'previous' ? t('discoveryPrevious',{title:card.book.title}) : t('discoveryNext',{title:card.book.title})} onClick={() => { if (suppressOpen.current) return; if (center) onOpen(card.book); else move(index); }} />
          <span className="discovery-kicker"><BookOpen size={14}/>{card.label}</span>
          <button type="button" className="discovery-cover" tabIndex={center ? 0 : -1} aria-label={`Open ${card.book.title}`} onClick={event => open(event, card.book)}>{renderCover ? renderCover(card.book) : cover}</button>
          <div className="discovery-card-copy">
            <button type="button" className="discovery-title" tabIndex={center ? 0 : -1} onClick={event => open(event, card.book)}>{card.book.title}</button>
            <span className="discovery-author">{card.book.author}</span>
            <span className="discovery-status">{renderBadges ? renderBadges(card.book) : badges}</span>
            <p>{card.copy}</p>
          </div>
        </article>;
      })}
    </div>
    <nav className="discovery-dots" aria-label={t('discoveryCards')}>{cards.map((card, index) => <button key={card.key} type="button" className={index === active ? 'active' : ''} aria-label={t('discoveryShow',{label:card.label})} aria-current={index === active ? 'true' : undefined} disabled={moving} onClick={() => move(index)}><span /></button>)}</nav>
  </section>;
}
