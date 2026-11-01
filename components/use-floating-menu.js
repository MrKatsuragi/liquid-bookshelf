'use client';
import {useLayoutEffect} from 'react';
// Only an open popup subscribes to scrolling; coalesce placement into one frame.
export function useFloatingMenu(open, anchorRef, popupRef) {
  useLayoutEffect(() => {
    if (!open) return undefined;
    let frame = 0;
    function position() {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const popup = popupRef.current;
      if (!anchor || !popup) return;
      const width = popup.offsetWidth, height = popup.offsetHeight;
      const edge = Math.max(12, Math.min(window.innerWidth * .02, 32));
      const viewportWidth = Math.min(window.innerWidth, document.documentElement.clientWidth);
      const left = Math.max(edge, Math.min(anchor.left, viewportWidth - width - edge));
      const below = anchor.bottom + 8;
      const top = Math.max(edge, Math.min(below + height <= window.innerHeight - edge ? below : anchor.top - height - 8, window.innerHeight - height - edge));
      popup.style.setProperty('--app-menu-left', `${left}px`);
      popup.style.setProperty('--app-menu-top', `${top}px`);
      popup.style.setProperty('--app-menu-height', `${height}px`);
    }
    function schedule(event) {
      if (frame || (event.target instanceof Node && popupRef.current?.contains(event.target))) return;
      frame = requestAnimationFrame(() => { frame = 0; position(); });
    }
    position();
    if (document.activeElement === anchorRef.current) popupRef.current?.querySelector('button')?.focus();
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule, true); };
  }, [open, anchorRef, popupRef]);
}