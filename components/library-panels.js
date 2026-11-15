'use client';
// Smaller library overlays: the What's New splash, the selection bar, the phone filter sheet, the pinned toolbar and the tap-debug panel.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Circle,
  Eraser,
  ListChecks,
  MoreVertical,
  Share2,
  Trash2,
  UserRound,
  WandSparkles,
  X,
} from 'lucide-react';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { RELEASE_NOTES_URL } from '@/lib/release';

const releaseNotesUrl = RELEASE_NOTES_URL;

export function InteractionDebugPanel({ events, menuOpen, onClear }) {
  return (
    <aside className="interaction-debug-panel" aria-live="polite">
      <div className="interaction-debug-header">
        <strong>Interaction debug</strong>
        <button type="button" onClick={onClear}>Clear Log</button>
      </div>
      <div className="interaction-debug-state">Menu: {menuOpen ? 'open' : 'closed'}</div>
      <ol>
        {events.map((event, index) => (
          <li key={`${event.timeStamp}-${index}`}>
            <span>{index + 1}. {event.type}</span>
            <span>{event.target}</span>
            <span>{event.pointerType} p:{event.pointerId}</span>
            <span>{event.menuOpen ? 'open' : 'closed'}</span>
            <span>{event.editOpen ? `edit:${event.activeEditBookId || 'open'}` : `modal:${event.modal || 'none'}`}</span>
            <span>{event.currentTarget} @{event.timeStamp}</span>
            {event.rect && <span>{event.rect}</span>}
          </li>
        ))}
      </ol>
    </aside>
  );
}

export function ReleaseSplash({ onContinue, t }) {
  return createPortal(
    <div className="modal-backdrop update-splash-backdrop" role="presentation">
      <section className="glass update-splash" role="dialog" aria-modal="true" aria-labelledby="update-splash-title">
        <span>{t('whatsNewEyebrow')}</span>
        <h2 id="update-splash-title">{t('whatsNewTitle')}</h2>
        <p>{t('whatsNewIntro')}</p>
        <ul>
          {/* A release lists only the highlights it has; untranslated keys fall back to their name and are skipped. */}
          {['whatsNewHighlightExperience', 'whatsNewHighlightLanguages', 'whatsNewHighlightDiscovery', 'whatsNewHighlightCovers', 'whatsNewHighlightProfiles', 'whatsNewHighlightExport', 'whatsNewHighlightEditing']
            .filter((key) => t(key) !== key)
            .map((key) => <li key={key}>{t(key)}</li>)}
        </ul>
        <div className="confirm-actions">
          <button
            type="button"
            className="ghost-button"
            onClick={() => window.open(releaseNotesUrl, '_blank', 'noopener,noreferrer')}
          >
            {t('viewFullUpdateNotes')}
          </button>
          <button type="button" className="primary-button" onClick={onContinue}>
            {t('gotIt')}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

export function BulkActionBar({
  selectedCount,
  totalVisible,
  progress,
  onSelectAll,
  onClear,
  onMarkRead,
  onMarkUnread,
  onShare,
  onFindCovers,
  onMarkLent,
  onDelete,
  t,
}) {
  const disabled = selectedCount === 0;
  // Phones show one row; the action groups move into a small menu behind ⋯.
  const [moreOpen, setMoreOpen] = useState(false);
  const barRef = useRef(null);
  useEffect(() => {
    if (!moreOpen) return undefined;
    const closeOutside = (event) => { if (!barRef.current?.contains(event.target)) setMoreOpen(false); };
    const closeOnEscape = (event) => { if (event.key === 'Escape') setMoreOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [moreOpen]);

  return (
    <section className="bulk-bar glass" data-tour="bulk-bar" aria-label={t('bulkActions')} ref={barRef}>
      {progress && <span className="bulk-progress">{progress}</span>}
      <div className="bulk-actions">
        <div className="bulk-action-group bulk-selection-group"><span className="bulk-section-label">{t('bulkSelection')}</span><strong>{selectedCount} {t('selected')}</strong><div><button type="button" onClick={onSelectAll} disabled={totalVisible === 0}><ListChecks size={15} /> <span className="bulk-button-label">{t('selectAllVisible')}</span></button><button type="button" className="clear-selection" onClick={onClear} aria-label={t('clearSelection')}><Eraser size={15} /> <span className="bulk-button-label">{t('clearSelection')}</span></button></div></div>
        <button type="button" className="bulk-more-button" aria-label={t('bulkActions')} aria-expanded={moreOpen} aria-controls="bulk-more-panel" onClick={() => setMoreOpen((open) => !open)}><MoreVertical size={18} /></button>
        <div id="bulk-more-panel" data-tour="bulk-more" className={`bulk-more-panel ${moreOpen ? 'open' : ''}`} onClick={(event) => { if (event.target.closest('button')) setMoreOpen(false); }}>
          <div className="bulk-action-group"><span className="bulk-section-label">{t('bulkReadingStatus')}</span><div><button type="button" onClick={onMarkRead} disabled={disabled}><CheckCircle2 size={15} /> {t('markRead')}</button><button type="button" onClick={onMarkUnread} disabled={disabled}><Circle size={15} /> {t('markUnread')}</button></div></div>
          <div className="bulk-action-group"><span className="bulk-section-label">{t('bulkActionsGroup')}</span><div><button type="button" onClick={onShare} disabled={disabled}><Share2 size={15} /> {t('socialShare')}</button><button type="button" onClick={onFindCovers} disabled={disabled}><WandSparkles size={15} /> {t('autoFindCovers')}</button><button type="button" onClick={onMarkLent} disabled={disabled}><UserRound size={15} /> {t('markLent')}</button></div></div>
          <div className="bulk-action-group bulk-danger-group"><div><button type="button" className="danger" onClick={onDelete} disabled={disabled}><Trash2 size={16} /> {t('delete')}</button></div></div>
        </div>
      </div>
    </section>
  );
}

export function PinnedToolbar({ children }) {
  const dock = useRef(null);
  useLayoutEffect(() => {
    const node = dock.current;
    const toolbar = node?.firstElementChild;
    if (!toolbar) return undefined;
    // Set on the root: the dock and the sticky selection bar both size from it.
    const measure = () => document.documentElement.style.setProperty('--toolbar-height', `${toolbar.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);
  return <div ref={dock} className="toolbar-dock">{children}</div>;
}

// Phones: sort, Read / Unread, ownership, kind and view as chips in a sheet from the bottom.
// Groups combine (Read and Lent at once); tapping a chosen chip turns it off, except Sort and View
// which always have one choice. The page updates as you tap; Show books closes the sheet.
export function FilterSheet({ groups, count, canReset, onReset, onClose, t }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const release = lockBodyScroll();
    const escape = (event) => { if (event.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', escape);
    return () => { release(); document.removeEventListener('keydown', escape); };
  }, []);
  return (
    <div className="filter-sheet-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section id="library-arrange-menu" className="filter-sheet" role="dialog" aria-modal="true" aria-labelledby="filter-sheet-title" data-tour="arrange-menu">
        <header className="filter-sheet-header">
          <h2 id="filter-sheet-title">{t('filtersTitle')}</h2>
          {canReset && <button type="button" className="filter-sheet-reset" onClick={onReset}>{t('filtersReset')}</button>}
          <button type="button" className="icon-button soft" aria-label={t('close')} title={t('close')} onClick={onClose}><X size={19} /></button>
        </header>
        <div className="filter-sheet-body">
          {groups.map((group) => (
            <div key={group.id} className="filter-sheet-group" role="group" aria-labelledby={`filter-sheet-${group.id}`}>
              <h3 id={`filter-sheet-${group.id}`}>{group.label}</h3>
              <div className="filter-sheet-chips">
                {group.options.map((option) => (
                  <button key={option.value} type="button" className={option.active ? 'filter-chip active' : 'filter-chip'} aria-pressed={option.active} onClick={() => group.onChoose(option.value)}>
                    {option.icon}{option.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <footer className="filter-sheet-footer">
          <button type="button" className="primary-button" onClick={onClose}>{t(count === 1 ? 'filtersShowOne' : 'filtersShow', { count })}</button>
        </footer>
      </section>
    </div>
  );
}
