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

// Keyboard height from the visual viewport; small differences are browser chrome.
export function keyboardInset({ innerHeight, viewportHeight }) {
  const inset = innerHeight - viewportHeight;
  return inset > 80 ? Math.round(inset) : 0;
}

// Page-level forms (sign-in): expose the keyboard height as --keyboard-inset on
// `root` so it can pad the page, and scroll the focused field above the keyboard.
export function keepFocusedFieldVisible(root, fieldSelector) {
  const viewport = window.visualViewport;
  if (!root || !viewport) return () => {};
  let frame = 0;
  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      root.style.setProperty('--keyboard-inset', `${keyboardInset({ innerHeight: window.innerHeight, viewportHeight: viewport.height })}px`);
      const input = document.activeElement;
      if (!input || !root.contains(input) || !input.matches('input, textarea')) return;
      const field = (fieldSelector && input.closest(fieldSelector)) || input;
      const rect = field.getBoundingClientRect();
      const delta = keyboardRevealDelta({
        inputTop: rect.top,
        listBottom: rect.bottom,
        visibleTop: viewport.offsetTop,
        visibleBottom: viewport.offsetTop + viewport.height,
      });
      if (delta) window.scrollBy(0, delta);
    });
  };
  root.addEventListener('focusin', update);
  viewport.addEventListener('resize', update);
  return () => {
    cancelAnimationFrame(frame);
    root.removeEventListener('focusin', update);
    viewport.removeEventListener('resize', update);
    root.style.removeProperty('--keyboard-inset');
  };
}
