let locks = 0;
let snapshot = null;

export function lockBodyScroll() {
  if (typeof window === 'undefined') return () => {};
  locks += 1;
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
      },
      rootOverflow: root.style.overflow,
    };
    Object.assign(body.style, {
      position: 'fixed',
      top: `-${scrollY}px`,
      left: `-${scrollX}px`,
      right: '0',
      width: '100%',
      overflow: 'hidden',
    });
    root.style.overflow = 'hidden';
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    if (locks || !snapshot) return;
    const body = document.body;
    const root = document.documentElement;
    const saved = snapshot;
    snapshot = null;
    Object.assign(body.style, saved.body);
    root.style.overflow = saved.rootOverflow;
    window.scrollTo(saved.scrollX, saved.scrollY);
  };
}
