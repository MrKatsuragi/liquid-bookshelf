import { recordDismissDebug } from './dismiss-debug.js';
let locks = 0;
let snapshot = null;

export function lockBodyScroll() {
  if (typeof window === 'undefined') return () => {};
  locks += 1;
  recordDismissDebug('scroll-acquire', { locks });
  if (locks === 1) {
    const body = document.body;
    const root = document.documentElement;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    snapshot = {
      scrollX,
      scrollY,
      body: {
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        right: body.style.right,
        width: body.style.width,
        overflow: body.style.overflow,
        paddingInlineEnd: body.style.paddingInlineEnd,
      },
      rootOverflow: root.style.overflow,
    };
    const stableGutter = window.CSS?.supports?.('scrollbar-gutter', 'stable');
    const scrollbarWidth = stableGutter ? 0 : Math.max(0, window.innerWidth - root.clientWidth);
    const currentPadding = Number.parseFloat(window.getComputedStyle(body).paddingInlineEnd) || 0;
    Object.assign(body.style, {
      position: 'fixed',
      top: `-${scrollY}px`,
      left: `-${scrollX}px`,
      right: '0',
      width: '100%',
      overflow: 'hidden',
      paddingInlineEnd: scrollbarWidth ? `${currentPadding + scrollbarWidth}px` : body.style.paddingInlineEnd,
    });
    root.style.overflow = 'hidden';
  }
  let released = false;
  return () => {
    recordDismissDebug('scroll-release-request', { locks, released });
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    recordDismissDebug('scroll-release', { locks });
    if (locks || !snapshot) return;
    const body = document.body;
    const root = document.documentElement;
    const saved = snapshot;
    snapshot = null;
    Object.assign(body.style, saved.body);
    root.style.overflow = saved.rootOverflow;
    window.scrollTo(saved.scrollX, saved.scrollY);
    recordDismissDebug('scroll-restored', { locks });
  };
}
