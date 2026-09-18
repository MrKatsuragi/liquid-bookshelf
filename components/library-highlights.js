"use client";
import { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';

export default function LibraryHighlights(props) {
  return props.dailyBook ? <Discovery key={props.dailyBook.id} {...props} /> : null;
}
function Discovery({ dailyBook, books = [], cover, badges, renderCover, renderBadges, onOpen, t, discoveryDemo = false }) {
  const cards = useMemo(() => {
    if (!discoveryDemo || !books.length) return [dailyBook];
    const eligible = books.filter(book => !book.deleted_at && !book.archived);
    const first = eligible.slice(0, 4);
    return first.some(book => book.id === dailyBook.id) ? first : [...first.slice(0, 3), dailyBook];
  }, [dailyBook, books, discoveryDemo]);
  const [selectedId, setSelectedId] = useState(dailyBook.id);
  const active = Math.max(0, cards.findIndex(book => book.id === selectedId));
  return <section className="library-highlights" aria-label={t('libraryHighlights')}>
    <div className="discovery-stack" data-active-book={cards[active].id}>
      {cards.map((book, index) => {
        const offset = (index - active + cards.length) % cards.length;
        const face = offset === 0 ? 'active' : offset === 1 ? 'right' : offset === cards.length - 1 ? 'left' : 'hidden';
        const current = face === 'active';
        return <article key={book.id} className={`discovery-card ${current ? 'daily-book-highlight glass discovery-active' : `discovery-demo discovery-demo-${face}`}`} aria-hidden={face === 'hidden'} inert={face === 'hidden' ? true : undefined}>
          <div className="daily-book-panel"><button type="button" className="daily-book-feature" aria-label={current ? `Open ${book.title}` : `Show ${book.title}`} onClick={() => current ? onOpen(book) : setSelectedId(book.id)}>
            <span className="daily-book-cover">{renderCover ? renderCover(book) : cover}</span>
            <span className="daily-book-copy"><span className="daily-book-label"><Sparkles size={14} />{book.id === dailyBook.id ? t('todaysPick') : book.is_read ? 'Read Again' : index % 2 ? 'From Your Shelf' : 'Another Pick'}</span><strong>{book.title}</strong><span className="daily-book-author">{book.author}</span>{renderBadges ? renderBadges(book) : badges}<span className="daily-book-nudge">{t('shelfNominatedThisOne')}</span></span>
          </button></div>
        </article>;
      })}
    </div>
  </section>;
}
