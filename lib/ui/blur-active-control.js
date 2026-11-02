// Closing a menu should not leave a text field focused behind it (mobile keyboards).
export function blurActiveFormControl(container = null) {
  if (typeof document === 'undefined') return;
  const activeElement = document.activeElement;
  if (!activeElement || typeof activeElement.blur !== 'function') return;
  if (container && !container.contains(activeElement)) return;
  if (activeElement.matches?.('input, select, textarea, [contenteditable="true"]')) {
    activeElement.blur();
  }
}
