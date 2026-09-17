"use client";

import { Sparkles } from "lucide-react";

export default function LibraryHighlights({ dailyBook, cover, badges, onOpen, t, discoveryDemo = false }) {
  if (!dailyBook) return null;

  return (
    <section className="library-highlights" aria-label={t("libraryHighlights")}>
      <div className="discovery-stack">
      {discoveryDemo && ['left', 'right'].map(side => <div key={side} className={`discovery-demo discovery-demo-${side}`} aria-hidden="true" inert>
        <span className="daily-book-cover">{cover}</span><strong>{dailyBook.title}</strong><small>Discovery layout demo</small>
      </div>)}
      <article className="daily-book-highlight glass discovery-active">
          <div id="daily-book-panel" className="daily-book-panel">
            <button type="button" className="daily-book-feature" onClick={onOpen}>
              <span className="daily-book-cover">{cover}</span>
              <span className="daily-book-copy">
                <span className="daily-book-label"><Sparkles size={14} /> {t("todaysPick")}</span>
                <strong>{dailyBook.title}</strong>
                <span className="daily-book-author">{dailyBook.author}</span>
                {badges}
                <span className="daily-book-nudge">{t("shelfNominatedThisOne")}</span>
              </span>
            </button>
          </div>
      </article>
      </div>
    </section>
  );
}
