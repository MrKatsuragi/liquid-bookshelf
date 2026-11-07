'use client';
import { useLayoutEffect, useRef } from 'react';

// When a list is re-sorted, each item glides from where it was to where it is now (a quick
// "shuffle"); items that are new to the list fade in. With reduced motion the moved items only
// flash in place, so the change is still visible. Items are found by [data-flip-id] inside
// the container, and only those near the screen animate, so long libraries stay light.
//
// Positions are read during the render that changes orderKey, while the DOM still shows the
// old order, and compared after React commits the new one.
export function useReorderAnimation(containerRef, orderKey) {
  const lastKey = useRef(orderKey);
  const before = useRef(null);
  if (orderKey !== lastKey.current && typeof window !== 'undefined' && containerRef.current) {
    before.current = measure(containerRef.current);
  }
  useLayoutEffect(() => {
    if (orderKey === lastKey.current) return;
    lastKey.current = orderKey;
    const root = containerRef.current, old = before.current;
    before.current = null;
    if (!root || !old) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const height = window.innerHeight;
    let index = 0;
    for (const element of root.querySelectorAll('[data-flip-id]')) {
      const rect = element.getBoundingClientRect();
      if (rect.bottom < -200 || rect.top > height + 200 || typeof element.animate !== 'function') continue;
      const delay = Math.min(index++, 24) * 12;
      if (reduce) {
        element.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 240, delay, easing: 'ease-out' });
        continue;
      }
      const from = old.get(element.dataset.flipId);
      if (!from) {
        element.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay, easing: 'ease-out', fill: 'backwards' });
        continue;
      }
      const dx = from.left - rect.left, dy = from.top - rect.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      element.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 460, delay, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    }
  }, [orderKey, containerRef]);
}

function measure(root) {
  const positions = new Map();
  for (const element of root.querySelectorAll('[data-flip-id]')) {
    const rect = element.getBoundingClientRect();
    positions.set(element.dataset.flipId, { left: rect.left, top: rect.top });
  }
  return positions;
}
