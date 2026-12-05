'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { detectIdentifier, isScannableIdentifier, scannerFormats } from '@/lib/book-search/identifier';

const requiredNativeFormats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
// The camera opens zoomed in (2x where the phone allows it) so a barcode fills the frame from a
// comfortable distance: iPhones with a wide main lens can't focus closer than ~15 cm, and at 1x a
// barcode held that far away is too small to read. 1x/2x/3x buttons appear when zoom is supported.
const startZoom = 2;
const zoomSteps = [1, 2, 3];

// The back camera at a high resolution (more pixels on the bars), focusing continuously.
async function openCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  });
  const track = stream.getVideoTracks()[0];
  const caps = track?.getCapabilities?.() || {};
  if (caps.focusMode?.includes?.('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  const zoom = caps.zoom && Number.isFinite(caps.zoom.max) && caps.zoom.max > (caps.zoom.min || 1) ? { min: caps.zoom.min || 1, max: caps.zoom.max } : null;
  return { stream, track, zoom };
}

export function clampZoom(value, range) {
  return Math.min(range.max, Math.max(range.min, value));
}

export default function BarcodeScanner({ onDetected, onClose, t }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const controlsRef = useRef(null);
  const timerRef = useRef(null);
  const stoppedRef = useRef(false);
  const detectedRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  const [state, setState] = useState('starting');
  const [errorKey, setErrorKey] = useState('');
  const trackRef = useRef(null);
  const [zoomRange, setZoomRange] = useState(null);
  const [zoom, setZoom] = useState(1);

  async function applyZoom(value, range = zoomRange) {
    if (!range || !trackRef.current) return;
    const next = clampZoom(value, range);
    try { await trackRef.current.applyConstraints({ advanced: [{ zoom: next }] }); setZoom(next); } catch { /* keep the current zoom */ }
  }

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    stoppedRef.current = false;
    startScanner();
    return stopScanner;

    async function startScanner() {
      try {
        const nativeFormats = await supportedNativeFormats();
        const camera = await openCamera();
        if (stoppedRef.current) {
          camera.stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = camera.stream;
        trackRef.current = camera.track;
        if (camera.zoom) { setZoomRange(camera.zoom); await applyZoom(startZoom, camera.zoom); }
        if (nativeFormats.length > 0) {
          await startNativeScanner(nativeFormats, camera.stream);
        } else {
          await startZxingScanner(camera.stream);
        }
        if (!stoppedRef.current) setState('scanning');
      } catch (error) {
        stopScanner();
        setErrorKey(error?.name === 'NotAllowedError' ? 'cameraPermissionRequired' : 'cameraUnavailable');
        setState('error');
      }
    }

    async function startNativeScanner(formats, stream) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const detector = new window.BarcodeDetector({ formats });

      const detectFrame = async () => {
        if (stoppedRef.current || detectedRef.current) return;
        try {
          const barcodes = await detector.detect(videoRef.current);
          const detected = barcodes
            .map((barcode) => detectIdentifier(barcode.rawValue, barcode.format))
            .find(isScannableIdentifier);
          if (detected) acceptDetection(detected);
        } catch {
          // A frame can fail while the camera is focusing; the next frame retries.
        }
        if (!stoppedRef.current && !detectedRef.current) {
          timerRef.current = window.setTimeout(detectFrame, 180);
        }
      };
      detectFrame();
    }

    async function startZxingScanner(stream) {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      if (stoppedRef.current) return;
      const reader = new BrowserMultiFormatReader(undefined, {
        delayBetweenScanAttempts: 180,
        delayBetweenScanSuccess: 500,
      });
      controlsRef.current = await reader.decodeFromStream(stream, videoRef.current, (result) => {
        if (!result || detectedRef.current) return;
        const detected = detectIdentifier(result.getText());
        if (isScannableIdentifier(detected)) acceptDetection(detected);
      });
    }

    function acceptDetection(detected) {
      if (detectedRef.current || stoppedRef.current) return;
      detectedRef.current = true;
      setState('found');
      stopScanner();
      onDetectedRef.current(detected);
    }
  }, []);

  function stopScanner() {
    stoppedRef.current = true;
    window.clearTimeout(timerRef.current);
    controlsRef.current?.stop?.();
    controlsRef.current = null;
    streamRef.current?.getTracks?.().forEach((track) => track.stop());
    streamRef.current = null;
    trackRef.current = null;
    if (videoRef.current?.srcObject) videoRef.current.srcObject = null;
  }

  function closeScanner() {
    stopScanner();
    onClose();
  }

  return (
    <section className="barcode-scanner" aria-label={t('scanBarcode')}>
      <div className="barcode-scanner-header">
        <span><Camera size={17} /> {t('scanBarcode')}</span>
        <button type="button" className="icon-button soft" onClick={closeScanner} aria-label={t('close')}>
          <X size={17} />
        </button>
      </div>
      <div className="barcode-camera-frame">
        <video ref={videoRef} muted playsInline aria-label={t('cameraPreview')} />
        {state !== 'error' && <div className="barcode-guide" aria-hidden="true" />}
        {zoomRange && state === 'scanning' && (
          <div className="barcode-zoom" role="group" aria-label={t('cameraZoom')}>
            {zoomSteps.filter((step) => step >= zoomRange.min && step <= zoomRange.max).map((step) => (
              <button key={step} type="button" aria-pressed={Math.abs(zoom - step) < 0.05} onClick={() => applyZoom(step)}>{step}×</button>
            ))}
          </div>
        )}
        {state === 'starting' && <p>{t('startingCamera')}</p>}
        {state === 'found' && <p>{t('bookFound')}</p>}
        {state === 'error' && (
          <div className="barcode-camera-error">
            <Camera size={30} />
            <strong>{t(errorKey)}</strong>
            <span>{t('cameraManualFallback')}</span>
          </div>
        )}
      </div>
      {state === 'scanning' && <p className="barcode-scanner-help">{t('barcodeScannerHelp')}</p>}
    </section>
  );
}

async function supportedNativeFormats() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return [];
  if (typeof window.BarcodeDetector.getSupportedFormats !== 'function') return [];
  const supported = scannerFormats(await window.BarcodeDetector.getSupportedFormats());
  return requiredNativeFormats.every((format) => supported.includes(format)) ? supported : [];
}
