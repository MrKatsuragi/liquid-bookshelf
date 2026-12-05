'use client';
// A page of its own over the app, for every "See all": a back button, the title and a count in
// a bar that sits under the phone's status bar once (env(safe-area-inset-top)), then the content.
// It locks the page behind it, Escape goes back, and on phones the bottom bar hides under it.
// A book opened from it shows above it (the book window is one layer higher).
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft } from 'lucide-react';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';

const windowsAbove = '.modal-backdrop:not(.social-backdrop), .confirm-backdrop, .social-confirm-backdrop, .notes-page';

export function FullPage({ title, count, backLabel, onClose, className = '', children }) {
  const root = useRef(null);
  const back = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  // Once per opening, so a new onClose on each render doesn't unlock and lock the page again.
  useEffect(() => {
    const unlock = lockBodyScroll();
    back.current?.focus({ preventScroll: true });
    // Escape goes back from this page only: not while a window opened above it (a book, a
    // dialog, Notes) is open, and not also closing a panel underneath (captured, then stopped).
    const onKey = (event) => {
      if (event.key !== 'Escape' || document.querySelector(windowsAbove)) return;
      event.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); unlock(); };
  }, []);
  return createPortal(
    <div ref={root} className={`full-page ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="full-page-bar">
        <button ref={back} type="button" className="full-page-back" aria-label={backLabel} title={backLabel} onClick={onClose}><ChevronLeft size={22} /></button>
        <h2 id={titleId}>{title}</h2>
        <span className="full-page-count">{count ?? ''}</span>
      </div>
      {children}
    </div>,
    document.body,
  );
}
