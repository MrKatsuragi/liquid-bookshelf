// Sharing your own profile link from the Friends page: the phone's share sheet, or the link is
// copied where there is none. Resolves 'copied' when it copied, otherwise ''.
export async function shareProfileLink(path) {
  const url = new URL(path, window.location.origin).href;
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ title: document.title, url }); } catch { /* Cancelled. */ }
    return '';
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
