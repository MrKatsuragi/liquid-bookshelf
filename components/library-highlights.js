"use client";

import { BookOpen, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { useState } from "react";

export default function LibraryHighlights({ dailyBook, cover, badges, onOpen, t }) {
  const [expanded, setExpanded] = useState(false);
  if (!dailyBook) return null;

  return (
    <section className="library-highlights" aria-label={t("libraryHighlights")}>
      <article className={`daily-book-highlight glass ${expanded ? "expanded" : "collapsed"}`}>
        <button
          type="button"
          className="daily-book-toggle"
          aria-expanded={expanded}
          aria-controls="daily-book-panel"
          onClick={() => setExpanded((current) => !current)}
        >
          <span className="daily-book-kicker-icon" aria-hidden="true"><Sparkles size={17} /></span>
          <span className="daily-book-teaser">
            <strong>{t("todaysPick")}</strong>
            <span>{t("shelfPickedForYou")}</span>
          </span>
          {expanded
            ? <ChevronUp size={19} aria-hidden="true" />
            : <ChevronDown size={19} aria-hidden="true" />}
        </button>

        {expanded && (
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
            <button type="button" className="primary-button daily-book-open" onClick={onOpen}>
              <BookOpen size={17} /> {t("openBook")}
            </button>
          </div>
        )}
      </article>
    </section>
  );
}
