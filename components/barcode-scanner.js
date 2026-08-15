'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, X } from 'lucide-react';
import { extractBookBarcode } from '@/lib/book-search/isbn';

export default function BarcodeScanner({ onDetected, onManualEntry, onClose, t }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const controlsRef = useRef(null);
  const timerRef = useRef(null);
  const stoppedRef = useRef(false);
  const detectedRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  const [state, setState] = useState('starting');
  const [errorKey, setErrorKey] = useState('');

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    stoppedRef.current = false;
    startScanner();
    return stopScanner;

    async function startScanner() {
      try {
        if (await supportsNativeEan13()) {
          await startNativeScanner();
        } else {
          await startZxingScanner();
        }
        if (!stoppedRef.current) setState('scanning');
      } catch (error) {
        stopScanner();
        setErrorKey(error?.name === 'NotAllowedError' ? 'cameraPermissionRequired' : 'cameraUnavailable');
        setState('error');
      }
    }

    async function startNativeScanner() {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      if (stoppedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const detector = new window.BarcodeDetector({ formats: ['ean_13'] });

      const detectFrame = async () => {
        if (stoppedRef.current || detectedRef.current) return;
        try {
          const barcodes = await detector.detect(videoRef.current);
          const isbn = barcodes.map((barcode) => extractBookBarcode(barcode.rawValue)).find(Boolean);
          if (isbn) acceptDetection(isbn);
        } catch {
          // A frame can fail while the camera is focusing; the next frame retries.
        }
        if (!stoppedRef.current && !detectedRef.current) {
          timerRef.current = window.setTimeout(detectFrame, 180);
        }
      };
      detectFrame();
    }

    async function startZxingScanner() {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      if (stoppedRef.current) return;
      const reader = new BrowserMultiFormatReader(undefined, {
        delayBetweenScanAttempts: 180,
        delayBetweenScanSuccess: 500,
      });
      controlsRef.current = await reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
        if (!result || detectedRef.current) return;
        const isbn = extractBookBarcode(result.getText());
        if (isbn) acceptDetection(isbn);
      });
    }

    function acceptDetection(isbn) {
      if (detectedRef.current || stoppedRef.current) return;
      detectedRef.current = true;
      setState('found');
      stopScanner();
      onDetectedRef.current(isbn);
    }
  }, []);

  function stopScanner() {
    stoppedRef.current = true;
    window.clearTimeout(timerRef.current);
    controlsRef.current?.stop?.();
    controlsRef.current = null;
    streamRef.current?.getTracks?.().forEach((track) => track.stop());
    streamRef.current = null;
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
      <button type="button" className="ghost-button barcode-manual-button" onClick={onManualEntry}>
        <Keyboard size={16} /> {t('enterIsbn')}
      </button>
    </section>
  );
}

async function supportsNativeEan13() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return false;
  if (typeof window.BarcodeDetector.getSupportedFormats !== 'function') return true;
  const formats = await window.BarcodeDetector.getSupportedFormats();
  return formats.includes('ean_13');
}
