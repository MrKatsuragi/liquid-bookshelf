import { recordDismissDebug } from './dismiss-debug.js';
let locks = 0;
let snapshot = null;

// Background scroll lock for overlays. It only sets overflow: hidden on the root and body,
// which Safari honours for touch scrolling since iOS 16; the page keeps its scroll position,
// and scrollbar-gutter: stable on html prevents a layout shift.
//
// It used to pin the body with position: fixed and top: -scrollY. With a large library the
// body is tens of thousands of pixels tall, so every open and close turned the whole page
// into a fixed layer and back; opening and closing Book Detail and the book menu in quick
// succession ran iPhone Safari past its memory limit (JetsamEvent, 2026-11-04).
export function lockBodyScroll() {
  if (typeof window === 'undefined') return () => {};
  locks += 1;
  recordDismissDebug('scroll-acquire', { locks });
  if (locks === 1) {
    const body = document.body;
    const root = document.documentElement;
    snapshot = { bodyOverflow: body.style.overflow, rootOverflow: root.style.overflow };
    body.style.overflow = 'hidden';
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
    const saved = snapshot;
    snapshot = null;
    document.body.style.overflow = saved.bodyOverflow;
    document.documentElement.style.overflow = saved.rootOverflow;
    recordDismissDebug('scroll-restored', { locks });
  };
}
