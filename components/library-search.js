'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

// The library search. Typing shows up to six matching books under the box (like the Add Book
// search); Enter or the magnifier filters the whole page by the text, and picking a suggestion
// opens that book. Computers get a round bar with the magnifier as a button on its right;
// phones keep the toolbar's box with the icon on the left (the keyboard's Search key applies it).
export function LibrarySearch({ variant = 'mobile', value, onChange, onSubmit, onClear, suggestions = [], onPick, renderCover, placeholder, t, tour = 'search' }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef(null);
  const input = useRef(null);
  const listId = useId();
  const shown = open && value.trim().length > 0;
  useEffect(() => { setActive(-1); }, [value]);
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
      onClick={() => { onClear(); setOpen(false); input.current?.focus(); }}><X size={16} /></button>
  );
  const field = (
    <input
      ref={input}
      value={value}
      onChange={(event) => { onChange(event.target.value); setOpen(true); }}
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
        <>
          <div className="search-filter library-search-box">{field}{clear}</div>
          <button type="button" className="library-search-submit" aria-label={t('searchSubmit')} title={t('searchSubmit')} onClick={submit}><Search size={20} /></button>
        </>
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
