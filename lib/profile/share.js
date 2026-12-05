// Friends → Invite: an invite link (whoever opens it becomes your friend), sent through the
// phone's share sheet, or copied where there is none. Falls back to the profile link when the
// server can't make one. Resolves 'copied', 'shared' or '' (cancelled or failed).
export async function shareInviteLink(fallbackPath, text) {
  let url = '';
  try {
    const response = await fetch('/api/invite', { cache: 'no-store' });
    if (response.ok) url = (await response.json())?.url || '';
  } catch { /* offline */ }
  if (!url && fallbackPath) url = new URL(fallbackPath, window.location.origin).href;
  if (!url) return '';
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ title: 'Liquid Bookshelf', text, url }); return 'shared'; } catch { return ''; }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return ''; }
}

// The profile link as a QR code (SVG markup), the same code the profile's Share menu shows.
export async function profileQrSvg(path, label) {
  const { BrowserQRCodeSvgWriter } = await import('@zxing/browser');
  const svg = new BrowserQRCodeSvgWriter().write(new URL(path, window.location.origin).href, 240, 240);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  return svg.outerHTML;
}
