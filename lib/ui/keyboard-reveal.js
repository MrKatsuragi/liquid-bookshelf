// Keep a field's suggestion list visible above the on-screen keyboard.
// Rects are layout-viewport coordinates; the visible band comes from
// window.visualViewport, which shrinks while the keyboard is open.

// How far to scroll so the list's bottom clears the visible band, without
// pushing the input above `visibleTop` (e.g. below a sticky header).
export function keyboardRevealDelta({ inputTop, listBottom, visibleTop, visibleBottom, gap = 8 }) {
  const overflow = listBottom + gap - visibleBottom;
  if (!(overflow > 0)) return 0;
  return Math.max(0, Math.min(overflow, inputTop - visibleTop - gap));
}

function scrollParent(node) {
  for (let parent = node?.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return null;
}

export function revealAboveKeyboard(input, list) {
  const viewport = window.visualViewport;
  if (!input || !list || !viewport) return;
  const scroller = scrollParent(list);
  const header = scroller?.querySelector(':scope > .modal-header');
  const visibleTop = Math.max(viewport.offsetTop, header?.getBoundingClientRect().bottom ?? 0);
  const visibleBottom = viewport.offsetTop + viewport.height;
  const delta = keyboardRevealDelta({
    inputTop: input.getBoundingClientRect().top,
    listBottom: list.getBoundingClientRect().bottom,
    visibleTop,
    visibleBottom,
  });
  if (delta && scroller) scroller.scrollTop += delta;
  // Whatever still does not fit scrolls inside the list itself.
  const room = visibleBottom - list.getBoundingClientRect().top - 8;
  list.style.maxHeight = room < list.scrollHeight ? `${Math.max(132, Math.floor(room))}px` : '';
}
