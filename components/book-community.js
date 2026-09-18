'use client';
import { demoCommunity, demoRatingSummary } from '@/lib/community/demo';
import { memo, useEffect, useRef, useState } from 'react';
import { BookOpen, Star, Send } from 'lucide-react';
export default function BookCommunity({ entity, renderAvatar, viewerProfile }) {
  const key = entity?.canonical_key || '';
  const [data, setData] = useState(null); const [rating, setRating] = useState(null);
  const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const lock = useRef(false); const list = useRef(null); const composer = useRef(null);
  const baseline = useRef(null);
  const currentKey = useRef(key);
  currentKey.current = key;
  useEffect(() => {
    const controller = new AbortController(); setData(null); setMessage(''); setBody(''); setRating(null); setBusy(false); lock.current = false;
    if (!key) return;
    fetch(`/api/community?key=${encodeURIComponent(key)}`, { signal: controller.signal }).then(async response => {
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Community is unavailable.');
      if (!controller.signal.aborted) { const loaded = result.demo ? demoCommunity(key) : result; baseline.current = loaded.summary; setData(loaded); setRating(result.myRating || null); }
    }).catch(error => { if (error.name !== 'AbortError') setMessage(error.message); });
    return () => controller.abort();
  }, [key]);
  async function write(action, value) {
    if (lock.current) return;
    if (data?.demo) {
      if (action === 'rating') { setRating(value.rating); setData(current => ({ ...current, summary: demoRatingSummary(baseline.current, value.rating) })); }
      else if (value.body.trim()) { setData(current => ({ ...current, comments: [...current.comments, { id: `local-${current.comments.length}`, isOwn: true, body: value.body.trim(), created_at: new Date().toISOString(), profile: viewerProfile || { username: 'You' } }] })); setBody(''); }
      setMessage(''); return;
    }
    if (!data?.available) return;
    const writingKey = key;
    lock.current = true; setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/community', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, entity, ...value }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not save. Try again.');
      if (currentKey.current !== writingKey) return;
      if (action === 'rating') { setRating(result.rating); setData(current => ({ ...current, summary: result.summary || current.summary })); }
      else { const comment = { ...result.comment, isOwn: true, profile: { ...result.comment.profile, avatarUrl: viewerProfile?.avatarUrl || '' } }; setData(current => ({ ...current, comments: [...current.comments, comment] })); setBody(''); }
    } catch (error) { if (currentKey.current === writingKey) setMessage(action === 'rating' ? "Couldn't save your rating. Please try again." : "Couldn't send your comment. Please try again."); } finally { if (currentKey.current === writingKey) { lock.current = false; setBusy(false); } }
  }
  async function older() {
    if (lock.current || !data?.hasOlder || !data.comments[0]) return;
    const readingKey = key;
    lock.current = true; setBusy(true);
    const oldHeight = list.current?.scrollHeight || 0;
    try {
      const cursor = data.comments[0];
      const response = await fetch(`/api/community?key=${encodeURIComponent(key)}&before=${encodeURIComponent(cursor.created_at)}&beforeId=${cursor.id}`);
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      if (currentKey.current !== readingKey) return;
      setData(current => ({ ...current, comments: [...result.comments, ...current.comments], hasOlder: result.hasOlder }));
      requestAnimationFrame(() => { if (list.current) list.current.scrollTop += list.current.scrollHeight - oldHeight; });
    } catch { if (currentKey.current === readingKey) setMessage('Could not load older comments.'); } finally { if (currentKey.current === readingKey) { lock.current = false; setBusy(false); } }
  }
  useEffect(() => {
    const input = composer.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 172)}px`;
    input.style.overflowY = input.scrollHeight > 172 ? 'auto' : 'hidden';
  }, [body, data?.available, data?.demo]);
  const selectRating = value => {
    write('rating', { rating: value });
  };
  return <aside className="book-community">
    <span className="community-eyebrow">Community</span>
    {!key ? <div className="community-unmatched"><BookOpen size={32} aria-hidden="true" /><h3>Community ratings aren’t available for this book yet.</h3><p>This book was added manually or doesn’t have a recognized ISBN, so Liquid Bookshelf can’t match it to a public book page yet.</p></div> : <>
      {data?.demo && <p className="community-demo">Preview demo · synthetic examples · nothing is saved</p>}
      {entity.approximate && <small className="muted">Matched by edition metadata; identifiers are more reliable.</small>}
      <h3>Rating</h3>
      <p className="rating-summary">{data?.summary?.count ? `${data.summary.average.toFixed(1)} ★ · ${data.summary.count} ratings${data.demo ? ' (demo)' : ''}` : 'No ratings yet'}</p>
      <RatingControl rating={rating} disabled={busy || !data?.available && !data?.demo} onSelect={selectRating} />
      <small>{rating ? `${rating.toFixed(1)} / 5${data?.demo ? ' · demo selection' : ' · your rating'}` : 'Choose a half or whole star'}</small>
      <hr /><h3>Comments</h3><p className="muted">Comments are public to signed-in readers.</p>
      <div className="community-conversation" ref={list}>
        {data?.hasOlder && <button type="button" className="soft-button" disabled={busy} onClick={older}>Load older</button>}
        {data?.comments?.map(comment => <article className={comment.isOwn ? 'community-message is-own' : 'community-message'} key={comment.id}>
          <header className="message-byline"><span className="message-identity">{renderAvatar?.(comment.profile) || <span className="avatar fallback">{comment.profile.username[0]}</span>}<strong>{comment.profile.username}</strong></span><time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></header><p>{comment.body}</p>
        </article>)}
        {data && !data.comments.length && <p className="community-empty">Start the conversation.</p>}
      </div>
      <div className="community-composer">
        {renderAvatar?.(viewerProfile || { username: 'You' })}
        <textarea ref={composer} aria-label="Write a public comment" placeholder={data?.demo ? 'Try a demo comment…' : 'Write a comment…'} value={body} maxLength={1000} rows={1} onChange={event => setBody(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { event.preventDefault(); if (body.trim()) write('comment', { body }); } }} />
        <button type="button" className="icon-button soft" aria-label="Send comment" disabled={busy || !body.trim() || !data?.available && !data?.demo} onClick={() => write('comment', { body })}><Send size={18} /></button>
      </div><small className="muted">{body.length}/1000</small>
      {data && !data.available && !data.demo && <p>Community is awaiting database setup.</p>}
    </>}
    {message && <p role="status" className="community-status">{message}</p>}
  </aside>;
}

const RatingControl = memo(function RatingControl({ rating, disabled, onSelect }) {
  const [hover, setHover] = useState(null);
  const selected = hover ?? rating ?? 0;
  return (
      <div className="rating-stars" role="group" aria-label="Your rating" onPointerLeave={() => setHover(null)}>
        {[0, 1, 2, 3, 4].map(index => <span className="rating-star" key={index}>
          <Star className="star-outline" /><span className="star-fill" style={{ width: `${Math.max(0, Math.min(1, selected - index)) * 100}%` }}><Star /></span>
          {[0.5, 1].map(half => <button type="button" key={half} aria-label={`Rate ${index + half} stars`} aria-pressed={rating === index + half}
            disabled={disabled} onPointerEnter={() => setHover(index + half)}
            onFocus={() => setHover(index + half)} onBlur={() => setHover(null)} onClick={() => onSelect(index + half)} />)}
        </span>)}
      </div>
  );
});
