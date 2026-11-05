// A very light tap of haptic feedback for main-page actions (opening a book, Friends).
// Android and others: the Vibration API. iPhone Safari has no Vibration API, but since iOS 18
// toggling a native switch control plays the system's selection tap. A fresh hidden switch
// is created, clicked through its label and removed each time (a long-lived off-screen one
// did not tap). Must run inside a user gesture; elsewhere it does nothing.
export function lightHaptic() {
  if (typeof window === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') { navigator.vibrate(8); return; }
    const label = document.createElement('label');
    label.ariaHidden = 'true';
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.head.appendChild(label);
    label.click();
    document.head.removeChild(label);
  } catch { /* Haptics are a nicety; never let them break the action. */ }
}
