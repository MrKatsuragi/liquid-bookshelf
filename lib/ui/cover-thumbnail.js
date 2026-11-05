// Small copies of cached covers for cards, spines and menus. A stored cover can be up to
// 900x1400 (about 5 MB once decoded); hundreds of those on a scrolling grid exhaust iPhone
// Safari's memory and it kills the page. A 320px-wide copy decodes to about 0.6 MB.

export const THUMBNAIL_WIDTH = 320;

// Pure: the thumbnail size for an image, or null when it is already small enough to use as is.
export function thumbnailSize(width, height, maxWidth = THUMBNAIL_WIDTH) {
  if (!(width > 0 && height > 0) || width <= maxWidth * 1.1) return null;
  return { width: maxWidth, height: Math.max(1, Math.round(height * maxWidth / width)) };
}

// One thumbnail at a time: each one briefly decodes the full image, so making them in
// parallel during a fast scroll would bring back the memory spike they exist to avoid.
let queue = Promise.resolve();

async function draw(blob) {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  let bitmap = null;
  const canvas = document.createElement('canvas');
  try {
    bitmap = await createImageBitmap(blob);
    const size = thumbnailSize(bitmap.width, bitmap.height);
    if (!size) return blob;
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    // JPEG has no transparency: a light page colour behind any transparent cover.
    context.fillStyle = '#f4f1ea';
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.84));
  } catch {
    return null;
  } finally {
    bitmap?.close?.();
    // iOS Safari caps total canvas memory; release the backing store immediately.
    canvas.width = 0;
    canvas.height = 0;
  }
}

// Resolves to a smaller JPEG, the original blob when it is already small, or null on failure.
export function makeCoverThumbnail(blob) {
  const job = queue.then(() => draw(blob));
  queue = job.catch(() => null);
  return job;
}
