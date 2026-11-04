// Average colour of a cover image, for tinting book spines. Covers from our own
// cache are same-origin blobs; provider covers are tried with CORS and simply fall
// back to the caller's colour when the provider does not allow reading pixels.

const memory = new Map();
const storageKey = 'liquid-bookshelf:cover-tones-v2';

function readStored() {
  try { return JSON.parse(window.sessionStorage.getItem(storageKey) || '{}'); } catch { return {}; }
}

function store(src, tone) {
  try {
    const all = readStored();
    all[src] = tone;
    const keys = Object.keys(all);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((key) => delete all[key]);
    window.sessionStorage.setItem(storageKey, JSON.stringify(all));
  } catch { /* Session storage can be unavailable; the memory cache still works. */ }
}

// Pure: RGBA bytes → spine colour and a readable text colour.
export function toneFromPixels(data) {
  let red = 0, green = 0, blue = 0, count = 0;
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 128) continue;
    red += data[index]; green += data[index + 1]; blue += data[index + 2]; count += 1;
  }
  if (!count) return null;
  const channels = [red, green, blue].map((sum) => Math.round(sum / count));
  const [r, g, b] = channels.map((value) => {
    const linear = value / 255;
    return linear <= 0.03928 ? linear / 12.92 : ((linear + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Whichever text colour has the higher contrast ratio (they tie near luminance 0.2), so
  // mid greys and pale colours get dark text instead of faint white.
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return {
    color: `rgb(${channels.join(',')})`,
    text: contrast(luminance, 0.008) >= contrast(luminance, 0.9) ? '#161616' : '#f7f3ea',
  };
}

function sample(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 24;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  try {
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return toneFromPixels(context.getImageData(0, 0, canvas.width, canvas.height).data);
  } finally {
    // iOS Safari caps total canvas memory; release the backing store immediately.
    canvas.width = 0;
    canvas.height = 0;
  }
}

function load(src, crossOrigin) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (crossOrigin) image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

export function coverTone(src) {
  if (!src || typeof window === 'undefined') return Promise.resolve(null);
  if (memory.has(src)) return memory.get(src);
  const stored = readStored()[src];
  if (stored) {
    const ready = Promise.resolve(stored);
    memory.set(src, ready);
    return ready;
  }
  const sameOrigin = src.startsWith('blob:') || src.startsWith('data:') || new URL(src, window.location.href).origin === window.location.origin;
  const pending = load(src, !sameOrigin)
    .then((image) => {
      try {
        const tone = sample(image);
        if (tone) store(src, tone);
        return tone;
      } finally {
        image.src = '';
      }
    })
    .catch(() => null);
  memory.set(src, pending);
  return pending;
}
