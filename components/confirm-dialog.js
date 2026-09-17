"use client";
import { useEffect, useRef } from "react";
// The existing Delete Book visual and actions, with optional native top-layer hosting.
export default function ConfirmDialog({ request, onClose, t, topLayer = false }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (topLayer) {
      const element = dialog.current;
      const previouslyFocused = document.activeElement;
      element.showModal();
      return () => { element.close(); if (previouslyFocused?.isConnected) previouslyFocused.focus(); };
    }
    function closeOnEscape(event) { if (event.key === 'Escape') onClose(); }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose, topLayer]);
  const content = <>
    <h3>{request.title}</h3>
    {request.message && <p className="confirm-message">{request.message}</p>}
    <div className="confirm-actions">
      <button type="button" className={request.danger ? 'danger-button' : 'primary-button'} onClick={async () => { await request.onConfirm?.(); }}>{request.confirmLabel || t('confirm')}</button>
      {request.secondaryLabel && <button type="button" className="danger-button secondary-danger" onClick={request.onSecondary}>{request.secondaryLabel}</button>}
      <button type="button" className="ghost-button" onClick={onClose}>{request.cancelLabel || t('cancel')}</button>
    </div>
  </>;
  if (topLayer) return <dialog ref={dialog} className="confirm-dialog glass feedback-discard-popup" aria-label={request.title} onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onClose(); }}>{content}</dialog>;
  return <div className="confirm-backdrop" onPointerDown={onClose}><div className="confirm-dialog glass" onPointerDown={(event) => event.stopPropagation()}>{content}</div></div>;
}
