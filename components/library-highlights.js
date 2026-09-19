"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
export default function LibraryHighlights(props) { return props.dailyBook ? <Discovery key={props.dailyBook.id} {...props}/> : null; }
function Discovery({ dailyBook, books=[], cover, badges, renderCover, renderBadges, onOpen, t, discoveryDemo=false }) {
  const cards=useMemo(()=>{ if(!discoveryDemo||!books.length)return[dailyBook]; const unique=[dailyBook,...books.filter(book=>book.id!==dailyBook.id&&!book.deleted_at&&!book.archived)]; return unique.slice(0,4); },[dailyBook,books,discoveryDemo]);
  const [active,setActive]=useState(0);
  const [motion,setMotion]=useState(null),motionTimer=useRef(null);
  useEffect(()=>()=>window.clearTimeout(motionTimer.current),[]);
  function showCard(index,face){
    if(motion||index===active)return;
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setMotion({from:active,to:index,direction:face==='right'?'next':'previous'});
    setActive(index);
    window.clearTimeout(motionTimer.current);
    motionTimer.current=window.setTimeout(()=>setMotion(null),reduced?30:360);
  }
  return <section className="library-highlights" aria-label={t('libraryHighlights')}><div className="discovery-stack" data-active-book={cards[active].id} data-direction={motion?.direction||''} data-transitioning={motion?'true':'false'} aria-busy={motion?'true':undefined}>
    {cards.map((book,index)=>{ const offset=(index-active+cards.length)%cards.length; const face=offset===0?'active':offset===1?'right':offset===cards.length-1?'left':'hidden'; const current=face==='active'; const movement=motion?(index===motion.to?` discovery-enter-${motion.direction}`:index===motion.from?` discovery-exit-${motion.direction}`:''):''; return <article key={book.id} className={`discovery-card ${current?'daily-book-highlight glass discovery-active':`discovery-demo discovery-demo-${face}`}${movement}`} data-book-id={book.id} aria-hidden={face==='hidden'} inert={face==='hidden'?true:undefined}><div className="daily-book-panel"><button type="button" className="daily-book-feature" aria-label={current?`Open ${book.title}`:`Show ${book.title}`} disabled={Boolean(motion)} onClick={()=>current?onOpen(book):showCard(index,face)}><span className="daily-book-cover">{renderCover?renderCover(book):cover}</span><span className="daily-book-copy"><span className="daily-book-label"><Sparkles size={14}/>{book.id===dailyBook.id?t('todaysPick'):book.is_read?'Read Again':'Another Pick'}</span><strong>{book.title}</strong><span className="daily-book-author">{book.author}</span>{renderBadges?renderBadges(book):badges}<span className="daily-book-nudge">{t('shelfNominatedThisOne')}</span></span></button></div></article>;})}
  </div></section>;
}
