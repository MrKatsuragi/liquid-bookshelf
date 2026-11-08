'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

// Position and zoom a new profile picture (round) or banner (wide) before it is used. The whole
// photo is shown, with an outline of what will be kept (a circle or the banner's shape) and the
// rest dimmed. Drag the photo to move it under the outline; zoom with the slider, the buttons,
// the mouse wheel or two fingers. The outline always stays filled by the photo. Done hands back
// the cropped, compressed picture.
export function ImageAdjuster({ file, shape = 'circle', aspect = 1, outputWidth = 512, title, onDone, onCancel, t }) {
  const [image, setImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const stageRef = useRef(null);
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
  // The stage's size decides the outline's size and how small the photo can be shown.
  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return undefined;
    const measure = () => setStage({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Outline: the banner shape across most of the stage, or a circle. Scale: photo pixels to
  // screen pixels. At zoom 1 the photo just covers the outline (it can't get smaller); the
  // starting zoom shows the whole photo when that still covers the outline.
  const layout = (() => {
    if (!image || !stage?.width) return null;
    const { width, height } = sizeOf(image);
    // The whole photo fits the stage; the outline fits inside that photo, so it all shows at the start.
    const containScale = Math.min(stage.width / width, stage.height / height);
    const shownWidth = width * containScale, shownHeight = height * containScale;
    const frameWidth = shape === 'circle'
      ? Math.min(Math.min(stage.width, stage.height) * 0.78, shownWidth, shownHeight)
      : Math.min(stage.width * 0.92, stage.height * 0.9 * aspect, shownWidth, shownHeight * aspect);
    const frameHeight = frameWidth / aspect;
    const minScale = Math.max(frameWidth / width, frameHeight / height);
    const startZoom = Math.max(1, containScale / minScale);
    return { width, height, frameWidth, frameHeight, minScale, startZoom, maxZoom: Math.max(4, startZoom * 2) };
  })();
  const currentZoom = zoom ?? layout?.startZoom ?? 1;
  const scale = layout ? layout.minScale * currentZoom : 1;
  const clamp = (next, zoomValue = currentZoom) => {
    if (!layout) return next;
    const s = layout.minScale * zoomValue;
    const maxX = Math.max(0, (layout.width * s - layout.frameWidth) / 2), maxY = Math.max(0, (layout.height * s - layout.frameHeight) / 2);
    return { x: Math.max(-maxX, Math.min(maxX, next.x)), y: Math.max(-maxY, Math.min(maxY, next.y)) };
  };
  const zoomTo = (value) => {
    if (!layout) return;
    const next = Math.max(1, Math.min(layout.maxZoom, value));
    setZoom(next);
    setOffset((current) => clamp(current, next));
  };

  function down(event) {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stageRef.current.setPointerCapture?.(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: currentZoom };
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
      zoomTo(pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.distance));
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
    if (!layout || busy) return;
    setBusy(true);
    try {
      // The part of the photo inside the outline, in photo pixels.
      const sourceWidth = layout.frameWidth / scale, sourceHeight = layout.frameHeight / scale;
      const sourceX = (layout.width - sourceWidth) / 2 - offset.x / scale;
      const sourceY = (layout.height - sourceHeight) / 2 - offset.y / scale;
      const outWidth = Math.max(1, Math.min(outputWidth, Math.round(sourceWidth)));
      const outHeight = Math.max(1, Math.round(outWidth / aspect));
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

  return createPortal(
    <div className="modal-backdrop image-adjuster-backdrop" role="dialog" aria-modal="true" aria-labelledby="image-adjuster-title">
      <section className="image-adjuster">
        <header className="image-adjuster-header">
          <h2 id="image-adjuster-title">{title}</h2>
          <button type="button" className="icon-button soft" aria-label={t('cancel')} title={t('cancel')} onClick={onCancel}><X size={18} /></button>
        </header>
        <p className="image-adjuster-hint">{t('imageAdjustHint')}</p>
        <div
          ref={stageRef}
          className="image-adjuster-stage"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(event) => zoomTo(currentZoom - event.deltaY * 0.002)}
        >
          {previewUrl && !failed && (
            <img
              src={previewUrl}
              alt=""
              draggable={false}
              style={layout ? { width: layout.width * scale, height: layout.height * scale, transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))` } : { visibility: 'hidden' }}
            />
          )}
          {layout && !failed && <span className={`image-adjuster-outline ${shape}`} style={{ width: layout.frameWidth, height: layout.frameHeight }} aria-hidden="true" />}
          {failed && <p className="image-adjuster-error">{t('chooseImageFile')}</p>}
        </div>
        <div className="image-adjuster-zoom">
          <button type="button" className="icon-button soft" aria-label={t('imageZoomOut')} onClick={() => zoomTo(currentZoom - 0.25)}><Minus size={16} /></button>
          <input type="range" min="1" max={layout?.maxZoom || 4} step="0.01" value={currentZoom} onChange={(event) => zoomTo(Number(event.target.value))} aria-label={t('imageZoom')} />
          <button type="button" className="icon-button soft" aria-label={t('imageZoomIn')} onClick={() => zoomTo(currentZoom + 0.25)}><Plus size={16} /></button>
        </div>
        <footer className="image-adjuster-actions">
          <button type="button" className="ghost-button" onClick={onCancel}>{t('cancel')}</button>
          <button type="button" className="primary-button" onClick={done} disabled={!layout || busy || failed}>{t('imageUse')}</button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
