'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, X } from 'lucide-react';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';

// Photos of any size (a phone's 48-megapixel picture included) are scaled down and compressed in
// the browser before upload, so the upload stays small and is never rejected for its size.
// canvas → a WebP (or JPEG where WebP can't be made) under maxBytes, lowering quality as needed.
export async function encodeCanvas(canvas, maxBytes = 900 * 1024) {
  for (const type of ['image/webp', 'image/jpeg']) {
    for (const quality of [0.88, 0.8, 0.7, 0.6, 0.5]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
      if (blob && blob.type === type && (blob.size <= maxBytes || quality === 0.5)) return blob;
    }
  }
  throw new Error('encode failed');
}

// Decodes an image file into something a canvas can draw (with EXIF rotation applied).
export async function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* Fall back to <img>. */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const sizeOf = (image) => ({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });

// Position and zoom a new profile picture (round) or banner (wide) before it is used: drag to
// move it, the slider (or the mouse wheel, or two fingers) to zoom. The frame shows exactly what
// will be kept. Done hands back the cropped, compressed picture.
export function ImageAdjuster({ file, shape = 'circle', aspect = 1, outputWidth = 512, title, onDone, onCancel, t }) {
  const [image, setImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const frame = useRef(null);
  const drag = useRef(null);
  const pinch = useRef(null);
  const pointers = useRef(new Map());

  useEffect(() => {
    let cancelled = false;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    decodeImage(file).then((decoded) => { if (!cancelled) setImage(decoded); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; URL.revokeObjectURL(url); };
  }, [file]);
  useEffect(() => {
    const release = lockBodyScroll();
    const escape = (event) => { if (event.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', escape);
    return () => { release(); document.removeEventListener('keydown', escape); };
  }, [onCancel]);

  // The picture covers the frame at zoom 1; offsets are in frame pixels and kept so no empty
  // edge ever shows.
  const geometry = () => {
    const box = frame.current?.getBoundingClientRect();
    if (!box || !image) return null;
    const { width, height } = sizeOf(image);
    const cover = Math.max(box.width / width, box.height / height) * zoom;
    return { box, width: width * cover, height: height * cover, scale: cover };
  };
  const clamp = (next, g = geometry()) => {
    if (!g) return next;
    const maxX = Math.max(0, (g.width - g.box.width) / 2), maxY = Math.max(0, (g.height - g.box.height) / 2);
    return { x: Math.max(-maxX, Math.min(maxX, next.x)), y: Math.max(-maxY, Math.min(maxY, next.y)) };
  };
  // Zooming out (or a new photo) pulls the picture back so no empty edge shows.
  useEffect(() => { setOffset((current) => clamp(current)); }, [zoom, image]);

  function down(event) {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    frame.current.setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom };
      drag.current = null;
    } else {
      drag.current = { x: event.clientX, y: event.clientY, start: offset };
    }
  }
  function move(event) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      setZoom(Math.max(1, Math.min(4, pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.distance))));
      return;
    }
    if (!drag.current) return;
    setOffset(clamp({ x: drag.current.start.x + event.clientX - drag.current.x, y: drag.current.start.y + event.clientY - drag.current.y }));
  }
  function up(event) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    drag.current = null;
  }

  async function done() {
    const g = geometry();
    if (!g || busy) return;
    setBusy(true);
    try {
      // The part of the photo inside the frame, in photo pixels.
      const sourceWidth = g.box.width / g.scale, sourceHeight = g.box.height / g.scale;
      const { width, height } = sizeOf(image);
      const sourceX = (width - sourceWidth) / 2 - offset.x / g.scale;
      const sourceY = (height - sourceHeight) / 2 - offset.y / g.scale;
      const outWidth = Math.min(outputWidth, Math.round(sourceWidth));
      const outHeight = Math.round(outWidth / aspect);
      const canvas = document.createElement('canvas');
      canvas.width = outWidth; canvas.height = outHeight;
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, outWidth, outHeight);
      const blob = await encodeCanvas(canvas);
      canvas.width = 0; canvas.height = 0;
      const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
      onDone(new File([blob], `${shape === 'circle' ? 'avatar' : 'banner'}.${extension}`, { type: blob.type }));
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  const g = image ? geometry() : null;
  return createPortal(
    <div className="modal-backdrop image-adjuster-backdrop" role="dialog" aria-modal="true" aria-labelledby="image-adjuster-title">
      <section className="image-adjuster">
        <header className="image-adjuster-header">
          <h2 id="image-adjuster-title">{title}</h2>
          <button type="button" className="icon-button soft" aria-label={t('cancel')} title={t('cancel')} onClick={onCancel}><X size={18} /></button>
        </header>
        <p className="image-adjuster-hint">{t('imageAdjustHint')}</p>
        <div
          ref={frame}
          className={`image-adjuster-frame ${shape}`}
          style={{ aspectRatio: String(aspect) }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(event) => setZoom((value) => Math.max(1, Math.min(4, value - event.deltaY * 0.002)))}
        >
          {previewUrl && !failed && (
            <img
              src={previewUrl}
              alt=""
              draggable={false}
              style={g ? { width: g.width, height: g.height, transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))` } : { visibility: 'hidden' }}
            />
          )}
          {failed && <p className="image-adjuster-error">{t('chooseImageFile')}</p>}
        </div>
        <div className="image-adjuster-zoom">
          <button type="button" className="icon-button soft" aria-label={t('imageZoomOut')} onClick={() => setZoom((value) => Math.max(1, value - 0.25))}><Minus size={16} /></button>
          <input type="range" min="1" max="4" step="0.01" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} aria-label={t('imageZoom')} />
          <button type="button" className="icon-button soft" aria-label={t('imageZoomIn')} onClick={() => setZoom((value) => Math.min(4, value + 0.25))}><Plus size={16} /></button>
        </div>
        <footer className="image-adjuster-actions">
          <button type="button" className="ghost-button" onClick={onCancel}>{t('cancel')}</button>
          <button type="button" className="primary-button" onClick={done} disabled={!image || busy || failed}>{t('imageUse')}</button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
