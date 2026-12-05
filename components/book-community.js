'use client';

import { demoCommunity, demoRatingSummary } from '@/lib/community/demo';
import ConfirmDialog from '@/components/confirm-dialog';
import { ratingFromPointer } from '@/lib/community/rating-pointer';
import { summaryAfterRating } from '@/lib/community/model';
import { memo, useCallback, useEffect, useId, useRef, useState } from 'react';
import { BookOpen, ChevronRight, EyeOff, Heart, Star, Send, Trash2 } from 'lucide-react';

export default function BookCommunity({
  metadata,
  ratingExtra = null,
  notes = null,
  entity,
  renderAvatar,
  viewerProfile,
  communityMode = 'live',
  t = key => key
}) {
  const key = entity?.canonical_key || '';
  const [data, setData] = useState(null);
  const [rating, setRating] = useState(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  // Comments show a preview of two until "See all" opens the whole list.
  const [expanded, setExpanded] = useState(false);
  // Composer "Contains spoilers", and the spoiler comments this reader has tapped open.
  const [spoiler, setSpoiler] = useState(false);
  const [revealed, setRevealed] = useState(() => new Set());
  const likesPending = useRef(new Set());
  const lock = useRef(false);
  const list = useRef(null);
  const composer = useRef(null);
  const baseline = useRef(null);
  const currentKey = useRef(key);
  currentKey.current = key;
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setMessage('');
    setBody('');
    setRating(null);
    setBusy(false);
    setPendingDelete(null);
    setExpanded(false);
    setSpoiler(false);
    setRevealed(new Set());
    likesPending.current.clear();
    lock.current = false;
    if (!key) return () => controller.abort();
    if (communityMode === 'demo') {
      const loaded = demoCommunity(key);
      baseline.current = loaded.summary;
      setData(loaded);
      return () => controller.abort();
    }
    fetch(`/api/community?key=${encodeURIComponent(key)}`, {
      signal: controller.signal
    }).then(async response => {
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) throw new Error('load');
      const result = await response.json();
      if (!controller.signal.aborted) {
        baseline.current = result.summary;
        setData({
          ...result,
          mode: 'live'
        });
        setRating(result.myRating || null);
      }
    }).catch(error => {
      if (error.name !== 'AbortError') setMessage(t('communityLoadFailed'));
    });
    return () => controller.abort();
  }, [key, communityMode]);
  async function write(action, value) {
    if (lock.current) return;
    if (communityMode === 'demo') {
      if (action === 'rating') {
        const previous = rating;
        setRating(value.rating || null);
        setData(current => ({
          ...current,
          summary: demoRatingSummary(current.summary, value.rating, previous)
        }));
      } else if (value.body.trim()) {
        setData(current => ({
          ...current,
          comments: [...current.comments, {
            id: `local-${current.comments.length}`,
            isOwn: true,
            body: value.body.trim(),
            spoiler: value.spoiler === true,
            likes: 0,
            likedByMe: false,
            rating,
            created_at: new Date().toISOString(),
            profile: viewerProfile || {
              username: t('communityYou')
            }
          }]
        }));
        setBody('');
        setSpoiler(false);
        setExpanded(true);
      }
      setMessage('');
      return;
    }
    if (!data?.available) return;
    const writingKey = key;
    lock.current = true;
    setBusy(true);
    setMessage('');
    // Show the new rating now; the server reply corrects it, a failure restores the old one.
    const previousRating = rating;
    const previousSummary = data.summary;
    if (action === 'rating') {
      setRating(value.rating || null);
      setData(current => ({
        ...current,
        summary: summaryAfterRating(current.summary, value.rating, previousRating)
      }));
    }
    try {
      const response = await fetch('/api/community', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          action,
          entity,
          ...value
        })
      });
      if (!response.ok || !(response.headers.get('content-type') || '').includes('application/json')) throw new Error('save');
      const result = await response.json();
      if (currentKey.current !== writingKey) return;
      if (action === 'rating') {
        setRating(result.rating || null);
        setData(current => ({
          ...current,
          summary: result.summary || current.summary
        }));
      } else {
        setData(current => ({
          ...current,
          comments: [...current.comments, {
            ...result.comment,
            rating,
            isOwn: true,
            profile: {
              ...result.comment.profile,
              avatarUrl: viewerProfile?.avatarUrl || ''
            }
          }]
        }));
        setBody('');
        setSpoiler(false);
        setExpanded(true);
      }
    } catch {
      if (currentKey.current !== writingKey) return;
      if (action === 'rating') {
        setRating(previousRating);
        setData(current => ({
          ...current,
          summary: previousSummary
        }));
      }
      setMessage(action === 'rating' ? t('communityRatingFailed') : t('communityCommentFailed'));
    } finally {
      if (currentKey.current === writingKey) {
        lock.current = false;
        setBusy(false);
      }
    }
  }

  // Helpful: flips at once; the server reply sets the real count, a failure flips it back.
  async function toggleHelpful(comment) {
    if (communityMode === 'demo' || !data?.available || likesPending.current.has(comment.id)) return;
    const liked = !comment.likedByMe;
    const patch = values => setData(current => current && ({
      ...current,
      comments: current.comments.map(item => item.id === comment.id ? { ...item, ...values } : item)
    }));
    likesPending.current.add(comment.id);
    patch({ likedByMe: liked, likes: Math.max(0, (comment.likes || 0) + (liked ? 1 : -1)) });
    setMessage('');
    const likingKey = key;
    try {
      const response = await fetch('/api/community', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'like', commentId: comment.id, liked })
      });
      if (!response.ok || !(response.headers.get('content-type') || '').includes('application/json')) throw new Error('like');
      const result = await response.json();
      if (currentKey.current === likingKey) patch({ likes: Number(result.likes) || 0, likedByMe: Boolean(result.likedByMe) });
    } catch {
      if (currentKey.current !== likingKey) return;
      patch({ likedByMe: comment.likedByMe, likes: comment.likes || 0 });
      setMessage(t('communityHelpfulFailed'));
    } finally {
      likesPending.current.delete(comment.id);
    }
  }

  // Own comments only. Removed optimistically, restored in place if the server refuses.
  async function removeComment(id) {
    setPendingDelete(null);
    const comments = data?.comments || [];
    const index = comments.findIndex(comment => comment.id === id);
    if (index < 0 || !comments[index].isOwn) return;
    const removed = comments[index];
    setData(current => ({
      ...current,
      comments: current.comments.filter(comment => comment.id !== id)
    }));
    setMessage('');
    if (communityMode === 'demo') return;
    const deletingKey = key;
    try {
      const response = await fetch('/api/community', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          commentId: id
        })
      });
      if (!response.ok) throw new Error('delete');
    } catch {
      if (currentKey.current !== deletingKey) return;
      setData(current => current && !current.comments.some(comment => comment.id === id) ? {
        ...current,
        comments: [...current.comments.slice(0, index), removed, ...current.comments.slice(index)]
      } : current);
      setMessage(t('communityDeleteFailed'));
    }
  }
  useEffect(() => {
    const input = composer.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 172)}px`;
    input.style.overflowY = input.scrollHeight > 172 ? 'auto' : 'hidden';
  }, [body, data]);
  const onSelectRating = useCallback(value => write('rating', {
    rating: value
  }), [communityMode, data?.available, rating, key]);
  const summary = data?.summary;
  const comments = data?.comments || [];
  // The API sends the newest 30; more exist when hasOlder is set.
  const commentCount = data?.hasOlder ? `${comments.length}+` : comments.length;
  const hasMore = comments.length > 2;
  // Preview: the best two, friends' comments first, then the most helpful (ties keep the usual order).
  const shownComments = expanded || !hasMore ? comments : [...comments].sort((a, b) => Number(Boolean(b.isFriend)) - Number(Boolean(a.isFriend)) || (b.likes || 0) - (a.likes || 0)).slice(0, 2);
  return <>
    <div className="book-details-column">
      {metadata}
      <section className="book-rating" data-tour="detail-rating" aria-label={t('communityRatingAria')} data-community-mode={communityMode}>
        {!key ? <div className="community-unmatched">
          <BookOpen size={32} />
          <h3>{t('communityUnavailableTitle')}</h3>
          <p>{t('communityUnavailableBody')}</p>
        </div> : <>
          {communityMode === 'demo' && <p className="community-demo">{t('communityDemoNote')}</p>}
          <div className="rating-row">
            <h3>{t('communityRatingTitle')}</h3>
            <div className="rating-average" aria-live="polite">
              {summary?.count ? <strong className="rating-average-value">{summary.average.toFixed(1)}</strong> : null}
              <span className="rating-average-count">{summary?.count ? t('communityRatingCount', {
                  count: summary.count
                }) : t('communityNoRatings')}</span>
            </div>
            <div className="rating-controls">
              <RatingControl rating={rating} disabled={busy || !data?.available} onSelect={onSelectRating} t={t} />
              {rating ? <p className="rating-own">{t('communityYourRating', {
                  rating: rating.toFixed(1)
                })} · <button type="button" className="rating-clear" disabled={busy || !data?.available} onClick={() => onSelectRating(0)}>{t('communityClearRating')}</button></p> : null}
            </div>
          </div>
        </>}
        {ratingExtra}
      </section>
    </div>
    <aside className="book-community" data-tour="detail-community" aria-label={t('communityLabel')} data-community-mode={communityMode}>
      <div className="community-heading">
        <h3>{t('communityCommentsTitle')}{comments.length > 0 && ` · ${commentCount}`}</h3>
        {hasMore && <button type="button" className="community-see-all" aria-expanded={expanded} onClick={() => setExpanded(open => !open)}>{expanded ? t('communityShowFewer') : t('communitySeeAll')} <ChevronRight size={15} /></button>}
      </div>
      <p className="muted">{t('communityCommentsPublic')}</p>
      <div className="community-conversation" ref={list}>
        {shownComments.map(comment => <article className={`community-message${comment.isOwn ? ' is-own' : comment.isFriend ? ' is-friend' : ''}`} key={comment.id}>
          {renderAvatar?.(comment.profile) || <span className="avatar fallback">{comment.profile.username[0]}</span>}
          <div className="message-body">
          <header className="message-byline">
            <span className="message-identity">
              <strong>{comment.profile.username}</strong>
              {comment.isFriend && <span className="friend-badge">{t('socialFriend')}</span>}
              {comment.rating != null && <CommentStars value={comment.rating} t={t} />}
            </span>
            <span className="message-meta">
              <time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}</time>
              {comment.isOwn && <button type="button" className="comment-delete" aria-label={t('communityDeleteComment')} title={t('communityDeleteComment')} onClick={() => setPendingDelete(comment.id)}><Trash2 size={15} /></button>}
            </span>
          </header>
          {comment.spoiler && !revealed.has(comment.id) ? <button type="button" className="comment-spoiler" onClick={() => setRevealed(current => new Set(current).add(comment.id))}>
            <span className="comment-spoiler-text" aria-hidden="true">{comment.body}</span>
            <span className="comment-spoiler-label"><EyeOff size={15} /> {t('communitySpoilerShow')}</span>
          </button> : <p>{comment.body}</p>}
          <button type="button" className="comment-helpful" aria-pressed={Boolean(comment.likedByMe)} disabled={communityMode === 'demo' || !data?.available} onClick={() => toggleHelpful(comment)}><Heart size={14} fill={comment.likedByMe ? 'currentColor' : 'none'} /> {t('communityHelpfulCount', { count: comment.likes || 0 })}</button>
          </div>
        </article>)}
        {data && !comments.length && <p className="community-empty">{t('communityStartConversation')}</p>}
      </div>
      {hasMore && !expanded && <button type="button" className="community-see-all-button" onClick={() => setExpanded(true)}>{t('communitySeeAllCount', { count: commentCount })}</button>}
      <div className="community-composer">
        {renderAvatar?.(viewerProfile || {
          username: t('communityYou')
        })}
        <div className="community-composer-field">
          <textarea ref={composer} aria-label={t('communityComposerAria')} placeholder={communityMode === 'demo' ? t('communityComposerPlaceholderDemo') : t('communityComposerPlaceholder')} value={body} maxLength={1000} rows={1} onChange={event => setBody(event.target.value)} />
          <button type="button" className="icon-button soft community-send" aria-label={t('communitySendComment')} disabled={busy || !body.trim() || !data?.available} onClick={() => write('comment', {
            body,
            spoiler
          })}><Send size={16} /></button>
        </div>
      </div>
      <div className="community-composer-foot">
        <label className="community-spoiler-toggle"><input type="checkbox" checked={spoiler} onChange={event => setSpoiler(event.target.checked)} /> {t('communityContainsSpoilers')}</label>
        <small className="muted">{body.length}/1000</small>
      </div>
      {message && <p role="status" className="community-status">{message}</p>}
      {notes}
    </aside>
    {pendingDelete && <ConfirmDialog topLayer t={t} onClose={() => setPendingDelete(null)} request={{
      title: t('communityDeleteTitle'),
      message: t('communityDeleteBody'),
      danger: true,
      confirmLabel: t('communityDeleteConfirm'),
      onConfirm: () => removeComment(pendingDelete)
    }} />}
  </>;
}

// A commenter's own rating for the book: five stars, filled to the value (half stars included).
function CommentStars({
  value,
  t
}) {
  return <span className="comment-stars" role="img" aria-label={t('communityStarsAria', {
    rating: value
  })}><span className="comment-stars-fill" style={{
      width: `${Math.max(0, Math.min(5, value)) / 5 * 100}%`
    }}>★★★★★</span>★★★★★</span>;
}

// Stars are painted straight onto the DOM while hovering/dragging, so pointer movement never re-renders React.
// Drag left of the first star (after actually moving) to select 0, which clears the rating.
const RatingControl = memo(function RatingControl({
  rating,
  disabled,
  onSelect,
  t
}) {
  const group = useRef(null);
  const drag = useRef(null);
  const shown = useRef(rating ?? 0);
  const hintId = useId();
  const current = rating ?? 0;
  const paint = useCallback(value => {
    if (shown.current === value) return;
    shown.current = value;
    group.current?.querySelectorAll('.star-fill').forEach((fill, index) => {
      fill.style.width = `${Math.max(0, Math.min(1, value - index)) * 100}%`;
    });
  }, []);
  useEffect(() => {
    shown.current = -1;
    paint(current);
  }, [current, paint]);
  function valueAt(clientX, allowZero) {
    return ratingFromPointer(clientX, group.current.getBoundingClientRect(), 6, allowZero);
  }
  function finish(event, commit) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    drag.current = null;
    try {
      group.current.releasePointerCapture(event.pointerId);
    } catch {}
    const value = commit ? valueAt(event.clientX, active.moved) : current;
    if (commit && value !== current) onSelect(value);else paint(current);
  }
  return <div className="rating-stars" ref={group} role="group" aria-label={t('communityYourRatingAria')} aria-describedby={hintId} title={t('communityChooseStar')} onPointerDown={event => {
    if (disabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
    drag.current = {
      id: event.pointerId,
      startX: event.clientX,
      moved: false
    };
    try {
      group.current.setPointerCapture(event.pointerId);
    } catch {}
    paint(valueAt(event.clientX, false));
  }} onPointerMove={event => {
    if (disabled) return;
    const active = drag.current;
    if (active) {
      if (active.id !== event.pointerId) return;
      if (!active.moved && Math.abs(event.clientX - active.startX) > 3) active.moved = true;
      paint(valueAt(event.clientX, active.moved));
    } else if (event.pointerType === 'mouse') paint(valueAt(event.clientX, false));
  }} onPointerUp={event => finish(event, true)} onPointerCancel={event => finish(event, false)} onPointerLeave={() => {
    if (!drag.current) paint(current);
  }}>
    <span id={hintId} hidden>{t('communityChooseStar')}</span>
    {[0, 1, 2, 3, 4].map(index => <span className="rating-star" key={index}>
      <Star className="star-outline" />
      <span className="star-fill" style={{
        width: `${Math.max(0, Math.min(1, current - index)) * 100}%`
      }}><Star /></span>
      {[.5, 1].map(half => <button type="button" key={half} aria-label={t('communityRateStars', {
        count: index + half
      })} aria-pressed={rating === index + half} disabled={disabled} onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) paint(index + half);
      }} onBlur={() => paint(current)} onClick={event => {
        if (event.detail === 0) onSelect(index + half);
      }} />)}
    </span>)}
  </div>;
});
