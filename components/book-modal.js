'use client';
// The Book Detail and Add/Edit Book window, with its notes, rating, tags and lending dialog.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { revokeLocalObjectUrl } from '@/lib/ui/local-object-urls';
import {
  BookPlus,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  Circle,
  Library,
  Pencil,
  Share2,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  UserRound,
  WandSparkles,
  X,
} from 'lucide-react';
import BookCommunity from '@/components/book-community';
import BookFieldSearch from '@/components/book-field-search';
import BarcodeScanner from '@/components/barcode-scanner';
import Dropdown from '@/components/dropdown';
import { detectIdentifier, isExactIdentifier } from '@/lib/book-search/identifier';
import { BusyLabel } from '@/components/busy-dots';
import { recordDismissDebug } from '@/lib/ui/dismiss-debug';
import { coverPickerCandidates, createLocalImagePreview, isBookLookupReady, localizeBookLanguageLabel, preloadCoverUrl } from '@/lib/library-helpers';
import { Avatar, Cover } from '@/components/book-cover';
import { Badges } from '@/components/book-card';
import { foldSearchText as normalizeSearchText } from '@/lib/search-fold';

const searchLanguageOptions = [
  ['all', 'All Languages', 'All'],
  ['tr', 'Turkish', 'TR'],
  ['en', 'English', 'EN'],
  ['de', 'German', 'DE'],
];

const bookLanguageOptions = [
  ['', ''],
  ['tr', 'Turkish'],
  ['en', 'English'],
  ['de', 'German'],
  ['other', 'Other'],
];

const bookMediaTypeOptions = [
  ['book', 'mediaBook'],
  ['comic', 'mediaComic'],
  ['graphic_novel', 'mediaGraphicNovel'],
  ['manga', 'mediaManga'],
];

export function BookModal({
  readOnly = false,
  onShare,
  onToggleRead,
  onDelete,
  onAddToLibrary,
  notesStore,
  mode,
  communityEntity,
  communityMode = 'live',
  locale,
  viewerProfile,
  onEditMode,
  onCancelEdit,
  onBack,
  draft,
  setDraft,
  setBookLookup,
  searchLanguage,
  countryCode,
  onSearchLanguageChange,
  setSuggestionsOpen,
  suggestions,
  coverCandidates,
  lookupLoading,
  onLookupIdentifier,
  onSelectSuggestion,
  dismissGuard,
  onOutsideDismiss,
  onClose,
  onSubmit,
  t,
}) {
  const [coverUploadError, setCoverUploadError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  // Title and author are required: after a save attempt, empty ones show a themed message.
  const [triedSave, setTriedSave] = useState(false);
  const titleMissing = triedSave && !draft.title?.trim();
  const authorMissing = triedSave && !draft.author?.trim();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [identifierMessage, setIdentifierMessage] = useState('');
  const identifierLookupAbortRef = useRef(null);
  const lastScannedIdentifierRef = useRef('');
  const orderedCoverCandidates = useMemo(() => coverPickerCandidates(coverCandidates), [coverCandidates]);
  const searchLanguageDropdownOptions = searchLanguageOptions.map(([value, label, shortLabel]) => ({
    value,
    label: value === 'all' ? t('allEditions') : localizeBookLanguageLabel(value, t) || label,
    shortLabel: value === 'all' ? t('allShort') : shortLabel,
  }));
  const bookLanguageDropdownOptions = bookLanguageOptions.map(([value]) => ({
    value,
    label: value ? localizeBookLanguageLabel(value, t) : t('languageUnknown'),
  }));
  const mediaTypeDropdownOptions = bookMediaTypeOptions.map(([value, labelKey]) => ({
    value,
    label: t(labelKey),
  }));
  useEffect(() => {
    suggestions.slice(0, 5).forEach((book) => preloadCoverUrl(book.displayCover || book.cover_url));
  }, [suggestions]);
  useEffect(() => { recordDismissDebug('book-mount'); return () => { recordDismissDebug('book-cleanup'); identifierLookupAbortRef.current?.abort(); }; }, []);
  // The drawn cover's colour comes from the title; it waits until typing pauses so it doesn't flicker per letter.
  const [clothTitle, setClothTitle] = useState(draft.title);
  useEffect(() => {
    const timer = setTimeout(() => setClothTitle(draft.title), 1000);
    return () => clearTimeout(timer);
  }, [draft.title]);
  const coverPreviewBook = {
    ...draft,
    cover_url: draft.coverPreviewUrl || (draft.removeCover ? '' : (draft.cover_display_url || draft.cover_url)),
  };

  function dismissOnce(event) {
    recordDismissDebug('book-dismiss-request', { mode, inFlight:dismissGuard.isDismissing(), bookSelected:Boolean(draft.id) });
    dismissGuard.request(event, onClose);
  }

  function handleBackdropInteraction(event) {
    if (event.target !== event.currentTarget) return;
    const dismiss = (clickEvent) => {
      onOutsideDismiss?.();
      dismissOnce(clickEvent || event);
    };
    if (event.type === 'pointerdown') dismissGuard?.mark(event, dismiss);
    event.stopPropagation();
    if (event.type === 'click') {
      event.preventDefault();
      dismiss();
    }
  }

  function clearBackdropInteraction(event) {
    dismissGuard?.clear();
    event.stopPropagation();
  }

  async function selectCoverFile(file) {
    setCoverUploadError('');
    if (!file) return;
    if (!file.type?.startsWith('image/')) {
      setCoverUploadError(t('chooseImageFile'));
      return;
    }
    try {
      const previewUrl = await createLocalImagePreview(file);
      revokeLocalObjectUrl(draft.coverPreviewUrl);
      setDraft((currentDraft) => ({
        ...currentDraft,
        coverFile: file,
        coverPreviewUrl: previewUrl,
        cover_url: '',
        cover_path: '',
        cover_display_url: '',
        removeCover: false,
      }));
    } catch {
      setCoverUploadError(t('chooseImageFile'));
      setDraft((currentDraft) => ({
        ...currentDraft,
        coverFile: file,
        coverPreviewUrl: '',
        cover_url: '',
        cover_path: '',
        cover_display_url: '',
        removeCover: false,
      }));
    }
  }

  async function submitIdentifier(detected) {
    if (!isExactIdentifier(detected) || !isBookLookupReady(detected)) {
      setIdentifierMessage(t('invalidIdentifier'));
      return;
    }

    identifierLookupAbortRef.current?.abort();
    const controller = new AbortController();
    identifierLookupAbortRef.current = controller;
    setIdentifierMessage(t(detected.lookup === 'isbn' ? 'lookingUpEdition' : 'lookingUpIdentifier'));
    try {
      const result = await onLookupIdentifier(detected, controller.signal);
      setIdentifierMessage(result.found
        ? ''
        : t(detected.lookup === 'isbn' ? 'isbnMetadataNotFound' : 'barcodeMetadataNotFound'));
    } catch (error) {
      if (error.name !== 'AbortError') setIdentifierMessage(error.message || t('bookSearchFailed'));
    }
  }

  async function handleScannedIdentifier(detected) {
    const scanKey = `${detected.type}:${detected.value}`;
    if (lastScannedIdentifierRef.current === scanKey) return;
    lastScannedIdentifierRef.current = scanKey;
    setScannerOpen(false);
    setBookLookup(detected.value);
    setSuggestionsOpen(false);
    setDraft((current) => ({
      ...current,
      isbn: detected.lookup === 'isbn' ? detected.value : current.isbn,
      barcode: detected.lookup === 'isbn' ? current.barcode : detected.value,
      media_type: detected.lookup === 'comic' ? 'comic' : current.media_type,
    }));
    await submitIdentifier(detected);
  }

  const hasVisibleCover = Boolean(coverPreviewBook.cover_url || draft.cover_path) && !draft.removeCover;
  // Find Cover: the button is busy while the search runs, then says what it found. A book
  // without a cover takes the first one found; the others stay below to choose from.
  // waiting → loading → done → picked | found | none. A cached search never shows loading,
  // so "waiting" settles on its own.
  const [coverSearch, setCoverSearch] = useState('');
  useEffect(() => {
    if (coverSearch === 'waiting' && lookupLoading) setCoverSearch('loading');
    else if (coverSearch === 'loading' && !lookupLoading) setCoverSearch('done');
  }, [coverSearch, lookupLoading]);
  useEffect(() => {
    if (coverSearch !== 'waiting') return undefined;
    const timer = window.setTimeout(() => setCoverSearch((value) => (value === 'waiting' ? 'done' : value)), 700);
    return () => window.clearTimeout(timer);
  }, [coverSearch]);
  useEffect(() => {
    if (coverSearch !== 'done') return;
    const first = orderedCoverCandidates[0];
    const firstUrl = first?.displayCover || first?.cover_url;
    if (!firstUrl) { setCoverSearch('none'); return; }
    if (hasVisibleCover) { setCoverSearch('found'); return; }
    preloadCoverUrl(firstUrl);
    setDraft({ ...draft, cover_url: firstUrl, cover_path: '', cover_display_url: '', coverFile: null, coverPreviewUrl: '', removeCover: false });
    setCoverSearch('picked');
  }, [coverSearch, orderedCoverCandidates, hasVisibleCover, draft, setDraft]);
  const coverSearching = coverSearch === 'waiting' || coverSearch === 'loading' || coverSearch === 'done';
  function findCover() {
    if (coverSearching) return;
    const query = (draft.isbn || draft.title || '').trim();
    if (!isBookLookupReady(detectIdentifier(query))) { setCoverSearch('needTitle'); return; }
    setCoverSearch('waiting');
    setBookLookup(query);
    setSuggestionsOpen(true);
  }
  const coverSearchMessage = { picked: t('coverFoundApplied'), found: t('coverFoundPick'), none: t('coverNotFound'), needTitle: t('coverNeedsTitle') }[coverSearch] || '';

  // Other covers: under the cover on phones, a left-to-right row under the details on wider screens.
  const coverPicker = (place) => orderedCoverCandidates.length > 0 && (
                <div className={`cover-picker picker-${place}`}>
                  <span>{t('otherCovers')}</span>
                  <div className="cover-strip" aria-label={t('chooseAnotherCover')}>
                    {orderedCoverCandidates
                      .map((book) => {
                        const coverUrl = book.displayCover || book.cover_url;
                        return (
                          <button
                            type="button"
                            key={`${book.id}-cover`}
                            className={draft.cover_url === coverUrl ? 'selected' : ''}
                            onClick={() => {
                              preloadCoverUrl(coverUrl);
                              revokeLocalObjectUrl(draft.coverPreviewUrl);
                              setDraft({ ...draft, cover_url: coverUrl, cover_path: '', cover_display_url: '', coverFile: null, coverPreviewUrl: '', removeCover: false });
                            }}
                            title={t('useCoverFrom', { title: book.displayTitle || book.title })}
                          >
                            <Cover book={{ ...book, cover_url: coverUrl }} />
                          </button>
                        );
                      })}
                  </div>
                </div>
  );
  const externalRating = mode === 'view' ? <ExternalRating isbn={draft.isbn} t={t} /> : null;
  // Title and author live in the header; the body shows the cover, facts and one row of actions.
  const detailValues = [[t('publisher'), draft.publisher], [t('language'), draft.language ? localizeBookLanguageLabel(draft.language, t) : ''], [t('year'), draft.publication_year],
    [t('series'), draft.series ? [draft.series, draft.issue_number && `#${draft.issue_number}`].filter(Boolean).join(' ') : ''], ['ISBN', draft.isbn]].filter(([, value]) => value);
  const detailMetadata = <div className="book-detail-metadata">
        <div className="book-detail-cover"><Cover book={coverPreviewBook} clothTitle={clothTitle} large priority full /></div>
        <Badges detail book={{ ...draft, tags: draft.tags.map(name => ({ id: name, name })) }} t={t} />
        <dl className="detail-values">{detailValues.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="detail-actions" data-tour="detail-actions">{onAddToLibrary && <button type="button" className="soft-button detail-edit detail-add" onClick={onAddToLibrary}><BookPlus size={16} /> {t('addToLibrary')}</button>}{!readOnly && <button type="button" className="soft-button detail-edit" onClick={onEditMode}><Pencil size={16} /> {t('edit')}</button>}{onShare && <button type="button" className="soft-button detail-share" onClick={onShare}><Share2 size={16} /> {t('socialShare')}</button>}{onToggleRead && <button type="button" className="soft-button detail-read" aria-pressed={Boolean(draft.is_read)} onClick={onToggleRead}>{draft.is_read ? <Circle size={16} /> : <CheckCircle2 size={16} />} {draft.is_read ? t('markUnread') : t('markRead')}</button>}{onDelete && <button type="button" className="soft-button detail-delete danger" onClick={onDelete}><Trash2 size={16} /> {t('delete')}</button>}</div>
      </div>;

  if (mode === 'view') return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={draft.title}
    onPointerDown={handleBackdropInteraction} onPointerUp={event => { if (event.target === event.currentTarget) event.stopPropagation(); }} onPointerCancel={clearBackdropInteraction} onClick={handleBackdropInteraction}>
    <section className="book-modal glass book-detail" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
      <div className="modal-header detail-featured-header"><SlidingTitle title={draft.title} author={draft.author} /><button type="button" className="icon-button soft" onClick={dismissOnce} aria-label={t('close')}><X size={18} /></button></div>
      <div className="modal-layout book-experience-layout">{readOnly ? <><div className="book-details-column">{detailMetadata}{externalRating}</div>{onAddToLibrary ? <aside className="preview-recommendation-note detail-about"><h3>{t('aboutThisBook')}</h3><p>{draft.description || t('noDescription')}</p></aside> : <aside className="preview-recommendation-note"><h3>{t('socialSuggestionTitle')}</h3><p>{t('socialSuggestionBody')}</p><p>{t('socialSuggestionFooter')}</p></aside>}</> : <BookCommunity metadata={detailMetadata} ratingExtra={externalRating} notes={notesStore && draft.id ? <BookNotes key={draft.id} bookId={draft.id} store={notesStore} t={t} /> : null} t={t} communityMode={communityMode} entity={communityEntity} viewerProfile={viewerProfile} renderAvatar={profile => <Avatar username={profile.username} avatarId={profile.avatarId} src={profile.avatarUrl} />} />}</div>
    </section>
  </div>;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-interaction-debug={mode === 'edit' ? 'edit-backdrop' : 'add-backdrop'}
      onPointerDown={handleBackdropInteraction}
      onPointerUp={(event) => {
        if (event.target === event.currentTarget) event.stopPropagation();
      }}
      onPointerCancel={clearBackdropInteraction}
      onClick={handleBackdropInteraction}
    >
      <form
        className="book-modal glass book-editor"
        data-interaction-debug={mode === 'edit' ? 'edit-dialog' : 'add-dialog'}
        onClick={(event) => event.stopPropagation()}
        onSubmit={async event => {
          event.preventDefault();
          if (savingRef.current) return;
          setTriedSave(true);
          if (!draft.title?.trim() || !draft.author?.trim()) return;
          savingRef.current = true; setSaving(true);
          try { await onSubmit(event); } finally { savingRef.current = false; setSaving(false); }
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header editor-header">
          {onBack && <button type="button" className="icon-button soft editor-back" onClick={onBack} aria-label={t('back')} title={t('back')}><ChevronLeft size={18} /></button>}
          <h2>{mode === 'add' ? t('addBook') : t('editBook')}</h2>
          <button type="button" className="icon-button soft" onClick={dismissOnce} title={t('close')}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-layout book-experience-layout metadata-only-layout">
          <div className="edit-panel">
            <div className="selected-book-editor">
              {/* The cover, its buttons, and Find Cover's result right under them. */}
              <div className="editor-cover-column">
              <div className="editable-cover" data-tour="add-cover">
                <Cover book={coverPreviewBook} clothTitle={clothTitle} large priority full />
                <div className="cover-overlay-actions">
                  <button type="button" className="cover-overlay-button" title={t('findCover')} aria-label={t('findCover')} aria-busy={coverSearching} disabled={coverSearching} onClick={findCover}><WandSparkles size={16} /><span className="cover-action-label"><BusyLabel busy={coverSearching} label={t('findCover')} busyLabel={t('coverSearching')} /></span></button>
                  <label className="cover-overlay-button" title={t('uploadCover')} aria-label={t('uploadCover')}>
                    <Upload size={16} />
                    <span className="cover-action-label">{t('uploadCover')}</span>
                    <input type="file" accept="image/*" onChange={(event) => selectCoverFile(event.target.files?.[0])} />
                  </label>
                  {mode === 'edit' && hasVisibleCover && (
                    <button
                      type="button"
                      className="cover-overlay-button danger"
                      onClick={() => {
                        revokeLocalObjectUrl(draft.coverPreviewUrl);
                        setDraft({ ...draft, cover_url: '', cover_path: '', cover_display_url: '', coverFile: null, coverPreviewUrl: '', removeCover: true });
                      }}
                      title={t('removeCover')}
                      aria-label={t('removeCover')}
                    >
                      <Trash2 size={16} />
                      <span className="cover-action-label">{t('removeCover')}</span>
                    </button>
                  )}
                </div>
              </div>
              {coverSearchMessage && <p className={coverSearch === 'none' || coverSearch === 'needTitle' ? 'cover-search-message warning' : 'cover-search-message'} role="status">{coverSearchMessage}</p>}
              {coverPicker('phone')}
              </div>
              <div className="selected-book-fields" data-tour="add-fields">
                <BookFieldSearch field="title" label={t('title')} listLabel={t('fieldSuggestionsLabel', { label: t('title') })} value={draft.title} locale={locale} language={searchLanguage} country={countryCode}
                  placeholder={t('titleSearchPlaceholder')} searchingText={t('fieldSearching')} noMatchesText={t('fieldNoMatches')} unavailableText={t('fieldSearchUnavailable')}
                  requiredText={t('fieldRequired')} error={titleMissing ? t('titleRequiredError') : ''}
                  inputAction={onSearchLanguageChange && (
                    <Dropdown
                      className="search-language-control"
                      value={searchLanguage}
                      options={searchLanguageDropdownOptions}
                      onChange={onSearchLanguageChange}
                      label={t('bookSearchLanguage')}
                      dismissGuard={dismissGuard}
                      compact
                    />
                  )}
                  onChange={title => { setSuggestionsOpen(false); setDraft(current => ({ ...current, title })); }} onSelect={onSelectSuggestion} />
                <BookFieldSearch field="author" label={t('author')} listLabel={t('fieldSuggestionsLabel', { label: t('author') })} value={draft.author} locale={locale} language={searchLanguage} country={countryCode}
                  placeholder={t('authorSearchPlaceholder')} searchingText={t('fieldSearching')} noMatchesText={t('fieldNoMatches')} unavailableText={t('fieldSearchUnavailable')}
                  requiredText={t('fieldRequired')} error={authorMissing ? t('authorRequiredError') : ''}
                  onChange={author => setDraft(current => ({ ...current, author }))} onSelect={onSelectSuggestion} />

            <div className="metadata-grid">
              <div className="editor-field field-half">
                {t('publisher')}
                <input aria-label={t('publisher')} placeholder={t('publisherPlaceholder')} value={draft.publisher || ''} onChange={(event) => setDraft({ ...draft, publisher: event.target.value })} />
              </div>
              <div className="editor-field field-half">
                {t('isbn')}
                <div className="isbn-control"><input aria-label={t('isbn')} placeholder={t('isbnPlaceholder')} value={draft.isbn || ''} onChange={(event) => setDraft({ ...draft, isbn: event.target.value })} inputMode="numeric" /><div className="isbn-actions"><button type="button" className="icon-button soft" aria-label={t('scanBarcode')} onClick={() => { lastScannedIdentifierRef.current = ''; setScannerOpen(!scannerOpen); }}><Camera size={18} /></button></div></div>
              </div>
              <div className="editor-field field-third">
                {t('language')}
                <Dropdown
                  value={draft.language || ''}
                  options={bookLanguageDropdownOptions}
                  onChange={(nextValue) => setDraft({ ...draft, language: nextValue })}
                  label={t('language')}
                  dismissGuard={dismissGuard}
                />
              </div>
              {/* Language, media type and year share one row on wider screens. */}
              <div className="editor-field field-third">
                {t('mediaType')}
                <Dropdown
                  value={draft.media_type || 'book'}
                  options={mediaTypeDropdownOptions}
                  onChange={(nextValue) => setDraft({ ...draft, media_type: nextValue })}
                  label={t('mediaType')}
                  dismissGuard={dismissGuard}
                />
              </div>
              <div className="editor-field field-third">{t('year')}<input aria-label={t('year')} placeholder={t('yearPlaceholder')} inputMode="numeric" value={draft.publication_year || ''} onChange={event => setDraft({ ...draft, publication_year: event.target.value })} /></div>
              {/* Series and issue only matter for comics and manga; they ease in when chosen. */}
              {['comic', 'graphic_novel', 'manga'].includes(draft.media_type) && <><div className="editor-field field-half editor-reveal">{t('series')}<input aria-label={t('series')} placeholder={t('seriesPlaceholder')} value={draft.series || ''} onChange={event => setDraft({ ...draft, series: event.target.value })} /></div><div className="editor-field field-half editor-reveal">{t('issueNumber')}<input aria-label={t('issueNumber')} placeholder={t('issuePlaceholder')} value={draft.issue_number || ''} onChange={event => setDraft({ ...draft, issue_number: event.target.value })} /></div></>}
            </div>

              </div>
              {coverPicker('wide')}
            </div>

            {identifierMessage && <p role="status">{identifierMessage}</p>}
            {scannerOpen && <BarcodeScanner onDetected={handleScannedIdentifier} onClose={() => setScannerOpen(false)} t={t} />}

            {coverUploadError && <p className="profile-error">{coverUploadError}</p>}

            {/* "Your copy": where the book is and whether it's read, as two labelled questions. */}
            <section className="editor-status-section" aria-labelledby="editor-status-title">
              <h3 id="editor-status-title">{t('statusSectionTitle')}</h3>
              <fieldset className="shelf-status-field editor-status-group"><legend>{t('statusWhereLabel')}</legend><div className="status-row">
              <StatusChoice draft={draft} setDraft={setDraft} value="owned" icon={<Library size={17} />} label={t('owned')} />
              <StatusChoice draft={draft} setDraft={setDraft} value="borrowed" icon={<BookOpen size={17} />} label={t('borrowed')} />
              <StatusChoice draft={draft} setDraft={setDraft} value="lent" icon={<UserRound size={17} />} label={t('lent')} />
              <StatusChoice draft={draft} setDraft={setDraft} value="suggested" icon={<Sparkles size={17} />} label={t('socialSuggested')} />
            </div><small className="editor-status-hint">{t({ owned: 'statusHintOwned', borrowed: 'statusHintBorrowed', lent: 'statusHintLent', suggested: 'statusHintSuggested' }[draft.status] || 'statusHintOwned')}</small>
            {draft.status === 'lent' && (
              <input
                className="full-input"
                value={draft.lent_to}
                onChange={(event) => setDraft({ ...draft, lent_to: event.target.value })}
                placeholder={t('lentToQuestionOne')}
              />
            )}</fieldset>

            <fieldset className="editor-status-group"><legend>{t('statusReadingLabel')}</legend>
            <div className="read-row">
              <button
                type="button"
                className={!draft.is_read ? 'selected unread-choice' : 'unread-choice'}
                onClick={() => setDraft({ ...draft, is_read: false })}
              >
                <Circle size={16} />
                {t('unread')}
              </button>
              <button
                type="button"
                className={draft.is_read ? 'selected read-choice' : 'read-choice'}
                onClick={() => setDraft({ ...draft, is_read: true })}
              >
                <CheckCircle2 size={16} />
                {t('read')}
              </button>
            </div></fieldset>
            </section>

            <div className="editor-field">
              <span className="label-with-icon">
                <Tag size={14} /> {t('tags')}
              </span>
              <TagEditor
                tags={draft.tags}
                inputValue={draft.tagInput}
                onChange={(nextTags, nextInput = draft.tagInput) =>
                  setDraft({ ...draft, tags: nextTags, tagInput: nextInput })
                }
                t={t}
              />
            </div>

            <div className="editor-actions"><button type="button" className="soft-button" onClick={mode === 'edit' ? onCancelEdit : dismissOnce} disabled={saving}>{t('cancel')}</button><button type="submit" className="primary-button" disabled={saving}>
              <BusyLabel busy={saving} busyLabel={t('saving')}><Check size={18} /> {mode === 'add' ? t('saveBook') : t('saveChanges')}</BusyLabel>
            </button></div>
          </div>
        </div>
      </form>
    </div>
  );
}

// One-line "Title – Author" header. When it doesn't fit, it slides slowly to the end and back,
// pausing at both ends (CSS keyframes in book-experience.css); reduced motion shows an ellipsis.
function SlidingTitle({ title, author }) {
  const frameRef = useRef(null);
  const textRef = useRef(null);
  useEffect(() => {
    const frame = frameRef.current, text = textRef.current;
    if (!frame || !text || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      // scrollWidth includes the span's 22px end padding (see .sliding-title in CSS): a title
      // that only reaches into the padding still fits and doesn't slide.
      const travel = Math.ceil(text.scrollWidth - frame.clientWidth);
      frame.classList.toggle('is-sliding', travel > 22);
      frame.style.setProperty('--slide-travel', `${Math.max(0, travel)}px`);
      // About 28px per second each way, plus the pauses at both ends.
      frame.style.setProperty('--slide-duration', `${(2 * Math.max(0, travel)) / 28 + 4}s`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [title, author]);
  return <h2 ref={frameRef} className="sliding-title" title={author ? `${title} – ${author}` : title}>
    <span ref={textRef}>{title}{author && <span className="sliding-title-author"> – {author}</span>}</span>
  </h2>;
}

// Private notes for one of the reader's own books, loaded only when the book is opened and
// saved shortly after typing stops (an empty note deletes its row). Capped at 2,000 characters.
const notesLimit = 2000;

function BookNotes({ bookId, store, t }) {
  const [body, setBody] = useState(''), [state, setState] = useState('loading');
  const saved = useRef(''), timer = useRef(null), latest = useRef('');
  useEffect(() => {
    let active = true;
    store.load(bookId).then((text) => { if (!active) return; saved.current = text; latest.current = text; setBody(text); setState('idle'); })
      .catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [bookId, store]);
  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    const text = latest.current.trim();
    if (text === saved.current.trim()) return;
    setState('saving');
    try { await store.save(bookId, text); saved.current = text; setState('saved'); }
    catch { setState('error'); }
  }, [bookId, store]);
  useEffect(() => () => { window.clearTimeout(timer.current); void save(); }, [save]);
  return <section className="book-notes" aria-label={t('personalNotes')}>
    <div className="book-notes-head"><h3>{t('personalNotes')}</h3><small aria-live="polite">{state === 'saving' ? t('notesSaving') : state === 'saved' ? t('notesSaved') : state === 'error' ? t('notesError') : t('notesPrivate')}</small></div>
    <textarea value={body} maxLength={notesLimit} disabled={state === 'loading'} placeholder={t('notesPlaceholder')}
      onChange={(event) => { setBody(event.target.value); latest.current = event.target.value; window.clearTimeout(timer.current); timer.current = window.setTimeout(save, 900); }}
      onBlur={save} />
  </section>;
}

// Google Books' public rating for the edition (by ISBN), shown beside the community rating.
function ExternalRating({ isbn, t }) {
  const [rating, setRating] = useState(null);
  useEffect(() => {
    setRating(null);
    if (!isbn) return undefined;
    const controller = new AbortController();
    fetch(`/api/book-rating?isbn=${encodeURIComponent(isbn)}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (data?.count > 0) setRating(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [isbn]);
  if (!rating) return null;
  return <p className="external-rating"><Star size={14} /> <strong>{rating.average.toFixed(1)}</strong> {t('googleRating', { count: rating.count.toLocaleString() })}</p>;
}

function TagEditor({ tags, inputValue, onChange, t = (key) => key }) {
  const inputRef = useRef(null);

  function addTag(value) {
    const clean = value.trim();
    if (!clean) return;
    const exists = tags.some((tag) => normalizeSearchText(tag) === normalizeSearchText(clean));
    if (exists) {
      onChange(tags, '');
      return;
    }
    onChange([...tags, clean], '');
  }

  function removeTag(tagToRemove) {
    onChange(tags.filter((tag) => tag !== tagToRemove), inputValue);
  }

  function handleInput(event) {
    const value = event.target.value;
    if (value.includes(',')) {
      const parts = value.split(',');
      const completed = parts.slice(0, -1);
      const nextTags = [...tags];
      completed.forEach((part) => {
        const clean = part.trim();
        if (clean && !nextTags.some((tag) => normalizeSearchText(tag) === normalizeSearchText(clean))) {
          nextTags.push(clean);
        }
      });
      onChange(nextTags, parts.at(-1));
      return;
    }
    onChange(tags, value);
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      addTag(inputValue);
    }
    if (event.key === 'Backspace' && !inputValue && tags.length > 0) {
      onChange(tags.slice(0, -1), '');
    }
  }

  return (
    <div className="tag-editor" onClick={() => inputRef.current?.focus()}>
      {tags.map((tag) => (
        <span className="tag-chip" key={tag}>
          {tag}
          <button type="button" onClick={() => removeTag(tag)} title={t('removeTagTitle', { tag })}>
            <X size={13} />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        aria-label={t('tags')}
        value={inputValue}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        onBlur={() => addTag(inputValue)}
        placeholder={tags.length ? t('addTag') : t('tagPlaceholder')}
      />
    </div>
  );
}

function StatusChoice({ draft, setDraft, value, icon, label }) {
  return (
    <button
      type="button"
      className={draft.status === value ? 'selected' : ''}
      aria-pressed={draft.status === value}
      onClick={() => setDraft({ ...draft, status: value, lent_to: value === 'lent' ? draft.lent_to : '' })}
    >
      {icon}
      {label}
    </button>
  );
}

export function LendingDialog({ request, onClose, onConfirm, t }) {
  const [lentTo, setLentTo] = useState(request.defaultName || '');
  const inputRef = useRef(null);
  const count = request.books.length;

  useEffect(() => {
    inputRef.current?.focus();
    function closeOnEscape(event) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  function submit(event) {
    event.preventDefault();
    if (!lentTo.trim()) return;
    onConfirm(lentTo);
  }

  return (
    <div className="confirm-backdrop lending-backdrop" onPointerDown={onClose}>
      <form className="confirm-dialog lending-dialog glass" onPointerDown={(event) => event.stopPropagation()} onSubmit={submit}>
        <h3>{count === 1 ? t('lentToQuestionOne') : t('lentToQuestionMany')}</h3>
        <label className="auth-field" htmlFor="lent-to-name">
          {t('name')}
          <input
            ref={inputRef}
            id="lent-to-name"
            value={lentTo}
            onChange={(event) => setLentTo(event.target.value)}
            placeholder={t('personName')}
          />
        </label>
        <div className="confirm-actions">
          <button type="submit" className="primary-button" disabled={!lentTo.trim()}>
            {t('markLent')}
          </button>
          <button type="button" className="ghost-button" onClick={onClose}>
            {t('cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
