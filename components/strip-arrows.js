'use client';
// ‹ › buttons for a row that scrolls sideways (Recently added, Discover rows, favourites). Phones
// swipe; a mouse can't scroll sideways, so computers get these (CSS hides them on touch screens).
// Each press moves about a screenful of the row; a button greys out at its end.
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function StripArrows({ target, t }) {
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const node = target.current;
    if (!node) return undefined;
    const update = () => setEdges({ start: node.scrollLeft <= 4, end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 4 });
    update();
    node.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => { node.removeEventListener('scroll', update); observer.disconnect(); };
  }, [target]);
  if (edges.start && edges.end) return null;
  const move = (direction) => {
    const node = target.current;
    if (node) node.scrollBy({ left: direction * Math.max(240, node.clientWidth * 0.85), behavior: 'smooth' });
  };
  return (
    <span className="strip-arrows">
      <button type="button" aria-label={t('chipsBack')} title={t('chipsBack')} disabled={edges.start} onClick={() => move(-1)}><ChevronLeft size={18} /></button>
      <button type="button" aria-label={t('chipsForward')} title={t('chipsForward')} disabled={edges.end} onClick={() => move(1)}><ChevronRight size={18} /></button>
    </span>
  );
}
