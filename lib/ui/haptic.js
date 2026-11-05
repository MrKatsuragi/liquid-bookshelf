// A very light tap of haptic feedback for main-page actions (opening a book, Friends).
// Android and others: the Vibration API. iPhone Safari has no Vibration API, but since iOS 18
// toggling a native switch control plays the system's selection tap, so a hidden switch is
// toggled through its label. Must run inside a user gesture; elsewhere it does nothing.
let iosSwitch = null;

function ensureIosSwitch() {
  if (iosSwitch?.isConnected) return iosSwitch;
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  Object.assign(label.style, { position: 'fixed', width: '1px', height: '1px', overflow: 'hidden', opacity: '0', pointerEvents: 'none', left: '-10px', top: '-10px' });
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.append(input);
  document.body.append(label);
  iosSwitch = label;
  return label;
}

export function lightHaptic() {
  if (typeof window === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') { navigator.vibrate(8); return; }
    ensureIosSwitch().click();
  } catch { /* Haptics are a nicety; never let them break the action. */ }
}
