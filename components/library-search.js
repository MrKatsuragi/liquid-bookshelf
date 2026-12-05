'use client';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Search, X } from 'lucide-react';
import { normalizeSearchText } from '@/lib/book-search/text';
import { bookTitleAuthorText } from '@/lib/library-search-text';

// The typed text lives here, not in the app: each keystroke then redraws only the search boxes
// and their suggestions instead of the whole library page. The computer and phone boxes are both
// on the page (CSS shows one), so they share this one text and stay in step when the window is
// resized. The page itself is only filtered on Enter, the magnifier or "Search for …".
let draftText = '';
const draftListeners = new Set();
function setDraftText(value) {
  if (value === draftText) return;
  draftText = value;
  for (const listener of draftListeners) listener();
}
function subscribeDraft(listener) {
  draftListeners.add(listener);
  return () => draftListeners.delete(listener);
}
const readDraft = () => draftText;
const readServerDraft = () => '';

// The library search. Typing shows up to six matching books under the box (like the Add Book
// search); Enter or the magnifier filters the whole page by the text, and picking a suggestion
// opens that book. Computers get a round bar with the magnifier as a button on its right;
// phones keep the toolbar's box with the icon on the left (the keyboard's Search key applies it).
export function LibrarySearch({ variant = 'mobile', books = [], onEmpty, onSubmit, onClear, onPick, renderCover, placeholder, t, tour = 'search' }) {
  const value = useSyncExternalStore(subscribeDraft, readDraft, readServerDraft);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef(null);
  const input = useRef(null);
  const listId = useId();
  const shown = open && value.trim().length > 0;
  // Up to six of your books whose title or author holds the typed text. Only the open box
  // looks (the hidden one on the other screen size skips the work).
  const suggestions = useMemo(() => {
    const needle = shown ? normalizeSearchText(value) : '';
    if (!needle) return [];
    const found = [];
    for (const book of books) {
      if (bookTitleAuthorText(book).includes(needle)) found.push(book);
      if (found.length === 6) break;
    }
    return found;
  }, [books, shown, value]);
  useEffect(() => { setActive(-1); }, [value]);
  // Computers: "/" anywhere (outside a text box) jumps to the sidebar search, as the key hint says.
  useEffect(() => {
    if (variant !== 'desktop') return undefined;
    const onKey = (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (!input.current?.offsetParent) return;
      event.preventDefault();
      input.current.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [variant]);
  useEffect(() => {
    if (!shown) return undefined;
    const close = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [shown]);
  function submit() {
    setOpen(false);
    onSubmit(value);
    input.current?.blur();
  }
  function pick(book) {
    setOpen(false);
    input.current?.blur();
    onPick(book);
  }
  function keyDown(event) {
    if (event.key === 'ArrowDown' && suggestions.length) { event.preventDefault(); setOpen(true); setActive((index) => (index + 1) % suggestions.length); return; }
    if (event.key === 'ArrowUp' && suggestions.length) { event.preventDefault(); setActive((index) => (index <= 0 ? suggestions.length - 1 : index - 1)); return; }
    if (event.key === 'Escape') { setOpen(false); return; }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (shown && active >= 0 && suggestions[active]) pick(suggestions[active]);
      else submit();
    }
  }
  const clear = (
    value && <button type="button" className="search-clear" aria-label={t('clearSearch')} title={t('clearSearch')}
      onClick={() => { setDraftText(''); onClear(); setOpen(false); input.current?.focus(); }}><X size={16} /></button>
  );
  const field = (
    <input
      ref={input}
      value={value}
      onChange={(event) => { const next = event.target.value; setDraftText(next); if (!next.trim()) onEmpty?.(); setOpen(true); }}
      onFocus={() => setOpen(true)}
      onKeyDown={keyDown}
      placeholder={placeholder}
      enterKeyHint="search"
      role="combobox"
      aria-expanded={shown && suggestions.length > 0}
      aria-controls={listId}
      aria-autocomplete="list"
      aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
    />
  );
  return (
    <div className={`library-search library-search-${variant}`} ref={root} data-tour={tour}>
      {variant === 'desktop' ? (
        <div className="search-filter library-search-box"><Search size={17} aria-hidden="true" />{field}{value ? clear : <kbd className="library-search-key" aria-hidden="true">/</kbd>}</div>
      ) : (
        <div className="search-filter library-search-box"><Search size={18} />{field}{clear}</div>
      )}
      {shown && suggestions.length > 0 && (
        <ul className="library-search-suggestions" id={listId} role="listbox" aria-label={t('searchBooks')}>
          {suggestions.map((book, index) => (
            <li key={book.id} id={`${listId}-${index}`} role="option" aria-selected={index === active}>
              <button type="button" className={index === active ? 'active' : ''} onPointerDown={(event) => event.preventDefault()} onClick={() => pick(book)}>
                <span className="library-search-cover">{renderCover?.(book)}</span>
                <span className="library-search-text"><strong>{book.title}</strong>{book.author && <small>{book.author}</small>}</span>
              </button>
            </li>
          ))}
          <li role="presentation">
            <button type="button" className="library-search-all" onPointerDown={(event) => event.preventDefault()} onClick={submit}><Search size={16} />{t('searchAllFor', { query: value.trim() })}</button>
          </li>
        </ul>
      )}
    </div>
  );
}
