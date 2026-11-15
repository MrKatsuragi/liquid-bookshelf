'use client';

import { BookOpen } from 'lucide-react';
import { selectedBookMetadata } from '@/lib/book-search/field-adapters';
import { useEffect, useRef, useState } from 'react';
import { authorSuggestions, titleSuggestions } from '@/lib/book-search/field-adapters';
import { normalizeSearchText } from '@/lib/book-search/text';
import { enrichSuggestionCovers, withEnrichedCover } from '@/lib/book-search/cover-enrichment';
import { revealAboveKeyboard } from '@/lib/ui/keyboard-reveal';
const cache = new Map();
const pending = new Map();

async function searchField(field, query, locale, language, country) {
  const key = `${field}:${normalizeSearchText(query)}:${locale}:${language}:${country || 'none'}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < 20 * 60 * 1000) return cached.rows;
  if (pending.has(key)) return pending.get(key);
  const promise = (async () => {
    const params = new URLSearchParams({
      q: query,
      locale,
      mode: 'fast',
      field,
      language,
      country
    });
    const response = await fetch(`/api/book-search?${params}`);
    if (!response.ok) throw new Error('Search is unavailable. You can still type manually.');
    const data = await response.json();
    const rows = field === 'title' ? titleSuggestions(data.results || [], query) : authorSuggestions(data.results || [], query);
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(key, {
      rows,
      at: Date.now()
    });
    return rows;
  })();
  pending.set(key, promise);
  try {
    return await promise;
  } finally {
    pending.delete(key);
  }
}

export default function BookFieldSearch({
  field,
  value,
  onChange,
  onSelect,
  locale = 'en',
  language = 'all',
  country = '',
  label,
  placeholder = '',
  inputAction = null,
  searchingText = 'Searching…',
  noMatchesText = 'No matches yet. Keep typing to add it manually.',
  requiredText = '',
  listLabel = '',
  unavailableText = 'Search is unavailable. You can still type manually.',
  error: fieldError = ''
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  useEffect(() => {
    const version = ++generation.current;
    if (!open || query.trim().length < 3) {
      setRows([]);
      setLoading(false);
      return;
    }
    setRows([]);
    setLoading(true);
    setError('');
    const timer = setTimeout(async () => {
      try {
        const next = await searchField(field, query.trim(), locale, language, country);
        if (generation.current !== version) return;
        setRows(next);
        enrichSuggestionCovers(next, {
          isCurrent: () => generation.current === version,
          onCover: (book, cover) => setRows(current => current.map(row => row === book ? withEnrichedCover(row, cover) : row))
        });
      } catch {
        if (generation.current === version) setError(unavailableText);
      } finally {
        if (generation.current === version) setLoading(false);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      generation.current++;
    };
  }, [query, field, locale, language, country, open]);
  const listVisible = open && query.trim().length >= 3;
  useEffect(() => {
    if (!listVisible || !window.matchMedia?.('(pointer: coarse)').matches) return undefined;
    const reveal = () => revealAboveKeyboard(rootRef.current?.querySelector('input'), listRef.current);
    const frame = requestAnimationFrame(reveal);
    window.visualViewport?.addEventListener('resize', reveal);
    return () => {
      cancelAnimationFrame(frame);
      window.visualViewport?.removeEventListener('resize', reveal);
    };
  }, [listVisible, rows.length, loading, error]);
  // iOS blurs the input with no relatedTarget when a suggestion is tapped, and
  // closing then unmounts the row before its click. Close on a press outside
  // instead; blur only closes for focus that moves somewhere else (Tab).
  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);
  const closeOnBlur = event => {
    if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget)) setOpen(false);
  };
  const choose = row => {
    onSelect(row);
    setOpen(false);
  };
  return <div className="book-field-search" ref={rootRef}>
    <div className="editor-field">
      <span>
        {label}
        {requiredText && <small className="field-required">{requiredText}</small>}
      </span>
      {inputAction ? <div className="isbn-control">
        <input aria-label={label} value={value} autoComplete="off" placeholder={placeholder} aria-required={Boolean(requiredText) || undefined} aria-invalid={Boolean(fieldError) || undefined} aria-describedby={fieldError ? `book-${field}-error` : undefined} aria-expanded={open} aria-controls={`book-${field}-suggestions`} onChange={event => {
          onChange(event.target.value);
          setQuery(event.target.value);
          setOpen(true);
        }} onKeyDown={event => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            setOpen(false);
          }
          if (event.key === 'Enter' && open) {
            event.preventDefault();
            if (rows[0]) choose(rows[0]);
          }
        }} onBlur={closeOnBlur} />
        <div className="isbn-actions">{inputAction}</div>
      </div> : <input aria-label={label} value={value} autoComplete="off" placeholder={placeholder} aria-required={Boolean(requiredText) || undefined} aria-invalid={Boolean(fieldError) || undefined} aria-describedby={fieldError ? `book-${field}-error` : undefined} aria-expanded={open} aria-controls={`book-${field}-suggestions`} onChange={event => {
        onChange(event.target.value);
        setQuery(event.target.value);
        setOpen(true);
      }} onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          setOpen(false);
        }
        if (event.key === 'Enter' && open) {
          event.preventDefault();
          if (rows[0]) choose(rows[0]);
        }
      }} onBlur={closeOnBlur} />}
      {fieldError && <p id={`book-${field}-error`} className="field-error" role="alert">{fieldError}</p>}
    </div>
    {listVisible && <div id={`book-${field}-suggestions`} ref={listRef} className="field-suggestions" aria-label={listLabel || `${label} suggestions`}>
      {loading ? <p>{searchingText}</p> : error ? <p role="status">{error}</p> : rows.length === 0 ? <p>{noMatchesText}</p> : rows.map((row, index) => <button type="button" key={row.id || index}
      // Keep focus in the input. Not on pointerdown: WebKit drops the tap's click when a touch pointerdown is cancelled.
      onMouseDown={event => event.preventDefault()} onClick={() => choose(row)}>
        <ResultCover key={selectedBookMetadata(row).cover_url} url={selectedBookMetadata(row).cover_url} />
        <span className="search-result-copy">
          <strong>{row.displayTitle || row.title}</strong>
          <small>{[row.editionAuthor || row.displayAuthor || row.author || row.authors?.join(', '), row.publisher, row.language, row.year, row.isbn].filter(Boolean).join(' · ')}</small>
        </span>
      </button>)}
    </div>}
  </div>;
}

function ResultCover({
  url
}) {
  const [failed, setFailed] = useState(false);
  return <span className="search-result-cover book-cover placeholder">{url && !failed ? <img src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <BookOpen size={20} aria-label="No cover available" />}</span>;
}
