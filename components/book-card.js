'use client';
// One book on the shelf (grid, list or spine), its quick menu, and the status chips.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { createPortal } from 'react-dom';
import { observeTitleVisibility } from '@/lib/ui/viewport-observer';
import { useFloatingMenu } from './use-floating-menu';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CheckSquare,
  Circle,
  Gift,
  Library,
  Pencil,
  Share2,
  Square,
  Trash2,
} from 'lucide-react';
import { lightHaptic } from '@/lib/ui/haptic';
import { inferEditionLanguage } from '@/lib/book-search/text';
import { Cover } from '@/components/book-cover';
import { isMetadataTag } from '@/lib/library-helpers';

function MarqueeBookTitle({ title }) {
  const frameRef = useRef(null);
  const textRef = useRef(null);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const text = textRef.current;
    if (!frame || !text) return undefined;
    let visible = false, pendingFrame = 0, measuredWidth = 0;
    const measure = () => {
      pendingFrame = 0;
      if (!visible || !frame.isConnected || !frame.clientWidth || measuredWidth === frame.clientWidth) return;
      measuredWidth = frame.clientWidth;
      const computed = getComputedStyle(text);
      const probe = document.createElement('span');
      probe.textContent = title;
      Object.assign(probe.style, { position:'fixed', visibility:'hidden', pointerEvents:'none', left:'-10000px', top:'0', width:`${frame.clientWidth}px`, height:'auto', whiteSpace:'normal', display:'block', font:computed.font, lineHeight:computed.lineHeight });
      document.body.append(probe);
      const lineHeight = Number.parseFloat(computed.lineHeight) || 18;
      const exceedsTwoLines = probe.getBoundingClientRect().height > lineHeight * 2 + 1;
      Object.assign(probe.style, { width:'max-content', whiteSpace:'nowrap' });
      const overflow = Math.ceil(probe.getBoundingClientRect().width - frame.clientWidth);
      probe.remove();
      frame.classList.toggle('is-overflowing', exceedsTwoLines && overflow > 2);
      frame.style.setProperty('--title-travel', `${Math.max(0, overflow)}px`);
      frame.style.setProperty('--title-duration', `${Math.max(7, overflow / 40 + 3)}s`);
    };
    const schedule = () => {
      if (!visible || pendingFrame) return;
      pendingFrame = requestAnimationFrame(measure);
    };
    const stopVisibility = observeTitleVisibility(frame, next => {
      visible = next;
      frame.classList.toggle('is-title-visible', next);
      if (next) schedule();
    });
    const observer = new ResizeObserver(schedule);
    observer.observe(frame);
    return () => { observer.disconnect(); stopVisibility(); cancelAnimationFrame(pendingFrame); };
  }, [title]);
  return <h2 ref={frameRef} className="cover-title-marquee"><span ref={textRef}>{title}</span></h2>;
}

export function BookCard({
  readOnly = false,
  index = 0,
  book,
  viewMode,
  menuOpen,
  onToggleMenu,
  onOpen,
  onEdit,
  onDelete,
  onStatus,
  onReadStatus,
  onShare,
  onFindCover,
  selectionMode,
  selected,
  onSelect,
  onEnterSelection,
  t,
}) {
  const cardRef = useRef(null);
  const pressTimer = useRef(null);
  const pressStart = useRef(null);
  const longPressRef = useRef(false);

  // Press-and-hold on touch (and right-click or the context-menu key elsewhere) opens
  // the quick menu; there is no visible menu button on the card.
  function startPress(event) {
    if (readOnly || event.pointerType === 'mouse') return;
    longPressRef.current = false;
    pressStart.current = { x: event.clientX, y: event.clientY };
    window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => {
      longPressRef.current = true;
      navigator.vibrate?.(12);
      if (!menuOpen) onToggleMenu();
    }, 480);
  }

  function movePress(event) {
    const start = pressStart.current;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) endPress();
  }

  function endPress() {
    window.clearTimeout(pressTimer.current);
    pressStart.current = null;
  }

  return (
    <article
      ref={cardRef}
      className={`book-card glass ${viewMode} ${selected ? 'selected' : ''}${menuOpen ? ' menu-open' : ''}`}
      data-book-id={readOnly || selectionMode ? undefined : book.id}
      data-flip-id={book.id}
      data-tour={index === 0 ? 'book-card' : undefined}
      data-interaction-debug="book-card"
      role="button"
      tabIndex={selectionMode ? -1 : 0}
      onClick={() => {
        if (selectionMode) {
          onSelect();
          return;
        }
        if (longPressRef.current) return;
        lightHaptic();
        onOpen?.();
      }}
      onKeyDown={(event) => {
        if (selectionMode || event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen?.();
        }
      }}
      onContextMenu={(event) => {
        if (readOnly || selectionMode) return;
        event.preventDefault();
        endPress();
        if (!menuOpen) onToggleMenu();
      }}
      onPointerDown={selectionMode ? undefined : startPress}
      onPointerMove={movePress}
      onPointerUp={endPress}
      onPointerCancel={endPress}
      onPointerLeave={endPress}
    >
      {selectionMode && (
        <button
          type="button"
          className="select-book-button"
          onClick={(event) => {
            event.stopPropagation();
            onSelect();
          }}
          title={selected ? t('cancel') : t('select')}
        >
          {selected ? <CheckSquare size={19} /> : <Square size={19} />}
        </button>
      )}
      {!readOnly && menuOpen && <BookMenu
        anchorRef={cardRef}
        book={book}
        open={menuOpen}
        onToggle={onToggleMenu}
        onDelete={onDelete}
        onStatus={onStatus}
        onReadStatus={onReadStatus}
        onShare={onShare}
        onEdit={onEdit}
        onFindCover={onFindCover}
        onSelect={onEnterSelection}
        disabled={selectionMode}
        t={t}
      />}
      {/* Phones: the List view shows the cover as a thin spine on the left. */}
      {viewMode === 'list' && <span className="list-spine" aria-hidden="true"><Cover book={book} /></span>}
      {viewMode !== 'list' && (
        <div className="book-cover-wrap">
          <Cover book={book} large priority={index < 6} />
          {viewMode === 'cover' && <CoverMarks book={book} t={t} />}
        </div>
      )}
      <div className="book-info" data-interaction-debug="book-card-edit-trigger">
        {viewMode === 'list' ? (
          <>
            <div className="list-title-line">
              <h2 lang={inferEditionLanguage(book) || undefined}>{book.title}</h2>
              <span className="list-author"><span className="list-dash">- </span>{book.author}</span>
            </div>
            <Badges book={book} compact t={t} />
            {book.is_read
              ? <span className="list-read-tick" role="img" aria-label={t('read')}><Check size={13} strokeWidth={3} /></span>
              : <span className="list-unread-dot" role="img" aria-label={t('unread')} />}
          </>
        ) : (
          <>
            {viewMode === 'cover' ? <MarqueeBookTitle title={book.title} /> : <h2 lang={inferEditionLanguage(book) || undefined}>{book.title}</h2>}
            <p>{book.author}</p>
            {viewMode === 'medium' && <StatusLine book={book} t={t} />}
            <Badges book={book} t={t} />
          </>
        )}
      </div>
    </article>
  );
}

// The quick menu for one book, anchored to its card (opened by press-and-hold or right-click).
function BookMenu({ anchorRef, book, open, onToggle, onDelete, onStatus, onReadStatus, onShare, onEdit, onSelect, t }) {
  const popup = useRef(null);
  useFloatingMenu(open, anchorRef, popup);
  // The page behind stays still while the menu is open.
  useEffect(() => (open ? lockBodyScroll() : undefined), [open]);
  function navigateMenu(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onToggle();
      anchorRef.current?.focus();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const items = [...popup.current.querySelectorAll('button:not([disabled])')];
    const current = items.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }
  function runMenuAction(event, action) {
    event.preventDefault();
    event.stopPropagation();
    action();
  }
  // Phones: the sheet follows a finger dragged down and closes past 80px (or a quick flick).
  // A drag that started on a row does not also press it.
  const drag = useRef(null);
  function dragStart(event) {
    if (event.pointerType === 'mouse' || !window.matchMedia('(max-width: 800px)').matches) return;
    if (popup.current) delete popup.current.dataset.dragged;
    drag.current = { y: event.clientY, time: event.timeStamp, dy: 0, moved: false };
  }
  function dragMove(event) {
    const state = drag.current;
    if (!state) return;
    state.dy = Math.max(0, event.clientY - state.y);
    if (state.dy > 8) state.moved = true;
    if (state.moved && popup.current) { popup.current.style.transition = 'none'; popup.current.style.transform = `translateY(${state.dy}px)`; }
  }
  function dragEnd(event) {
    const state = drag.current;
    drag.current = null;
    if (!state?.moved || !popup.current) return;
    const fast = state.dy / Math.max(1, event.timeStamp - state.time) > 0.6;
    popup.current.style.transition = '';
    if (event.type !== 'pointercancel' && (state.dy > 80 || fast)) { onToggle(); return; }
    popup.current.style.transform = '';
    popup.current.dataset.dragged = '1';
  }
  function swallowDraggedClick(event) {
    if (popup.current?.dataset.dragged !== '1') return;
    delete popup.current.dataset.dragged;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <>
      {open && createPortal(
        <div ref={popup} className="menu-popover" role="menu" onKeyDown={navigateMenu} onPointerDown={(event) => { event.stopPropagation(); dragStart(event); }} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd} onClickCapture={swallowDraggedClick} onClick={(event) => event.stopPropagation()} aria-label={t("bookActions")} data-book-menu-id={book.id} data-interaction-debug="menu">
          {/* On phones the menu is a bottom sheet, away from the card: name the book it acts on. */}
          <div className="menu-popover-book" aria-hidden="true"><Cover book={book} /><span><strong>{book.title}</strong><small>{book.author}</small></span></div>
          {onShare && <button role="menuitem" onClick={(event) => runMenuAction(event, onShare)} type="button"><Share2 size={15} /> {t('socialShare')}</button>}
          <button role="menuitem" onClick={(event) => runMenuAction(event, () => onReadStatus(!book.is_read))} type="button">{book.is_read ? <Circle size={15} /> : <CheckCircle2 size={15} />}{book.is_read ? t('markUnread') : t('markRead')}</button>
          {(book.status === 'suggested' || book.preview_suggested) && <button role="menuitem" onClick={(event) => runMenuAction(event, () => onStatus('owned'))} type="button"><Library size={15} /> {t('socialMarkOwned')}</button>}
          <button role="menuitem" onClick={(event) => runMenuAction(event, onEdit)} type="button"><Pencil size={15} /> {t('edit')}</button>
          <button role="menuitem" onClick={(event) => runMenuAction(event, onSelect)} type="button"><CheckSquare size={15} /> {t('select')}</button>
          {onDelete && <button role="menuitem" onClick={(event) => runMenuAction(event, onDelete)} className="danger menu-delete" type="button"><Trash2 size={15} /> {t('delete')}</button>}
        </div>, document.body
      )}
    </>
  );
}

// Phones, Grid view: one coloured line instead of the chips: Read or Unread, then lent,
// borrowed or suggested after a dot.
function StatusLine({ book, t }) {
  const extra = book.status === 'lent' ? `${t('lentTo')} ${book.lent_to || ''}`.trim()
    : book.status === 'borrowed' ? t('borrowed')
      : (book.preview_suggested || book.status === 'suggested') ? t('socialSuggested') : '';
  return (
    <span className={`card-status ${book.is_read ? 'is-read' : 'is-unread'}`}>
      <i aria-hidden="true" />{book.is_read ? t('read') : t('unread')}
      {extra && <span className="card-status-extra"> · {extra}</span>}
    </span>
  );
}

const mediaTypeLabelKeys = { comic: 'mediaComic', graphic_novel: 'mediaGraphicNovel', manga: 'mediaManga' };

// Cover view: read, lent and borrowed as small marks on the cover itself (phones hide the chips).
function CoverMarks({ book, t }) {
  return (
    <>
      {book.is_read && <span className="cover-mark-read" role="img" aria-label={t('read')}><Check size={14} strokeWidth={3} /></span>}
      {book.status === 'lent' && <span className="cover-mark-tag lent"><ArrowRight size={12} strokeWidth={2.5} aria-hidden="true" />{book.lent_to || t('lent')}</span>}
      {book.status === 'borrowed' && <span className="cover-mark-tag borrowed">{t('borrowed')}</span>}
    </>
  );
}

export function Badges({ book, compact = false, detail = false, readOnly = false, t }) {
  const visibleTags = (Array.isArray(book.tags) ? book.tags : []).map(tag => typeof tag === 'string' ? { name: tag } : tag).filter((tag) => tag?.name && !isMetadataTag(tag.name));
  const shownTags = compact ? [] : visibleTags.slice(0, 3);
  const extraTagCount = compact ? 0 : visibleTags.length - shownTags.length;
  const mediaLabelKey = mediaTypeLabelKeys[book.media_type];
  // Only Read gets a coloured chip; Unread is the normal state and carries none. Ownership and
  // type are quiet grey text with an icon, so the covers stay the colourful part of a card.
  return (
    <div className="badges">
      {book.is_read && <span className="badge read">{t('read')}</span>}
      {readOnly ? null : <>
      {mediaLabelKey && <span className="badge quiet media">{t(mediaLabelKey)}</span>}
      {(book.preview_suggested || book.status === 'suggested') && <span className="badge quiet suggested"><Gift size={12} aria-hidden="true" />{t('socialSuggested')}</span>}
      {book.status === 'borrowed' && <span className="badge quiet borrowed"><ArrowLeft size={12} aria-hidden="true" />{t('borrowed')}</span>}
      {book.status === 'lent' && <span className="badge quiet lent"><ArrowRight size={12} aria-hidden="true" />{detail ? t('lent') : t('lentTo')} {!detail && book.lent_to}</span>}
      {shownTags.map((tag) => (
        <span className="badge tag" key={tag.id}>
          {tag.name}
        </span>
      ))}
      {extraTagCount > 0 && <span className="badge tag">+{extraTagCount}</span>}
      </>}
    </div>
  );
}
