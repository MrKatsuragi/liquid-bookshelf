'use client';
import { demoCommunity, demoRatingSummary } from '@/lib/community/demo';
import { memo, useEffect, useRef, useState } from 'react';
import { BookOpen, Star, Send } from 'lucide-react';

export default function BookCommunity({ metadata, entity, renderAvatar, viewerProfile, communityMode = 'live', t }) {
  const key = entity?.canonical_key || '';
  const [data, setData] = useState(null), [rating, setRating] = useState(null);
  const [body, setBody] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const lock = useRef(false), list = useRef(null), composer = useRef(null), baseline = useRef(null), currentKey = useRef(key);
  currentKey.current = key;
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setMessage(''); setBody(''); setRating(null); setBusy(false); lock.current = false;
    if (!key) return () => controller.abort();
    if (communityMode === 'demo') {
      const loaded = demoCommunity(key); baseline.current = loaded.summary; setData(loaded); return () => controller.abort();
    }
    fetch(`/api/community?key=${encodeURIComponent(key)}`, { signal: controller.signal }).then(async response => {
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) throw new Error('load');
      const result = await response.json();
      if (!controller.signal.aborted) { baseline.current = result.summary; setData({ ...result, mode: 'live' }); setRating(result.myRating || null); }
    }).catch(error => { if (error.name !== 'AbortError') setMessage("Couldn't load community activity."); });
    return () => controller.abort();
  }, [key, communityMode]);

  async function write(action, value) {
    if (lock.current) return;
    if (communityMode === 'demo') {
      if (action === 'rating') {
        const previous = rating; setRating(value.rating);
        setData(current => ({ ...current, summary: demoRatingSummary(current.summary, value.rating, previous) }));
      } else if (value.body.trim()) {
        setData(current => ({ ...current, comments: [...current.comments, { id: `local-${current.comments.length}`, isOwn: true, body: value.body.trim(), created_at: new Date().toISOString(), profile: viewerProfile || { username: 'You' } }] })); setBody('');
      }
      setMessage(''); return;
    }
    if (!data?.available) return;
    const writingKey = key; lock.current = true; setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/community', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, entity, ...value }) });
      if (!response.ok || !(response.headers.get('content-type') || '').includes('application/json')) throw new Error('save');
      const result = await response.json(); if (currentKey.current !== writingKey) return;
      if (action === 'rating') { setRating(result.rating); setData(current => ({ ...current, summary: result.summary || current.summary })); }
      else { setData(current => ({ ...current, comments: [...current.comments, { ...result.comment, isOwn: true, profile: { ...result.comment.profile, avatarUrl: viewerProfile?.avatarUrl || '' } }] })); setBody(''); }
    } catch { setMessage(action === 'rating' ? "Couldn't save your rating." : "Couldn't send your comment."); }
    finally { if (currentKey.current === writingKey) { lock.current = false; setBusy(false); } }
  }

  useEffect(() => { const input = composer.current; if (!input) return; input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 172)}px`; input.style.overflowY = input.scrollHeight > 172 ? 'auto' : 'hidden'; }, [body, data]);
  return <><div className="book-details-column">{metadata}<section className="book-rating" aria-label="Community rating" data-community-mode={communityMode}>
    <span className="community-eyebrow">Community</span>
    {!key ? <div className="community-unmatched"><BookOpen size={32} /><h3>Community ratings aren’t available for this book yet.</h3><p>Add an ISBN or edition metadata in Edit Book to match it.</p></div> : <>
      {communityMode === 'demo' && <p className="community-demo">Preview demo · local examples · nothing is saved</p>}
      <h3>Rating</h3><p className="rating-summary">{data?.summary?.count ? `${data.summary.average.toFixed(1)} ★ · ${data.summary.count} ratings${communityMode === 'demo' ? ' (demo)' : ''}` : 'No ratings yet'}</p>
      <RatingControl rating={rating} disabled={busy || !data?.available} onSelect={value => write('rating', { rating: value })} />
      <small>{rating ? `Your rating: ${rating.toFixed(1)} / 5` : 'Choose a half or whole star'}</small>
    </>}</section></div><aside className="book-community" data-community-mode={communityMode}>
      <span className="community-eyebrow">Community</span><h3>Comments</h3><p className="muted">Comments are public to signed-in readers.</p>
      <div className="community-conversation" ref={list}>{data?.comments?.map(comment => <article className={`community-message${comment.isOwn ? ' is-own' : comment.isFriend ? ' is-friend' : ''}`} key={comment.id}>
        <header className="message-byline"><span className="message-identity">{renderAvatar?.(comment.profile) || <span className="avatar fallback">{comment.profile.username[0]}</span>}<strong>{comment.profile.username}</strong>{comment.isFriend && <span className="friend-badge">{t ? t('socialFriend') : 'Friend'}</span>}</span><time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString([], { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' })}</time></header><p>{comment.body}</p>
      </article>)}{data && !data.comments.length && <p className="community-empty">Start the conversation.</p>}</div>
      <div className="community-composer">{renderAvatar?.(viewerProfile || { username:'You' })}<textarea ref={composer} aria-label="Write a public comment" placeholder={communityMode === 'demo' ? 'Try a demo comment…' : 'Write a comment…'} value={body} maxLength={1000} rows={1} onChange={event => setBody(event.target.value)} /><button type="button" className="icon-button soft" aria-label="Send comment" disabled={busy || !body.trim() || !data?.available} onClick={() => write('comment',{body})}><Send size={18}/></button></div><small className="muted">{body.length}/1000</small>
    {message && <p role="status" className="community-status">{message}</p>}
  </aside></>;
}

const RatingControl = memo(function RatingControl({ rating, disabled, onSelect }) { const [hover,setHover]=useState(null); const selected=hover??rating??0; return <div className="rating-stars" role="group" aria-label="Your rating" onPointerLeave={()=>setHover(null)}>{[0,1,2,3,4].map(index=><span className="rating-star" key={index}><Star className="star-outline"/><span className="star-fill" style={{width:`${Math.max(0,Math.min(1,selected-index))*100}%`}}><Star/></span>{[.5,1].map(half=><button type="button" key={half} aria-label={`Rate ${index+half} stars`} aria-pressed={rating===index+half} disabled={disabled} onPointerEnter={()=>setHover(index+half)} onFocus={()=>setHover(index+half)} onBlur={()=>setHover(null)} onClick={()=>onSelect(index+half)}/>)}</span>)}</div>; });
