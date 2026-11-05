"use client";
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

// The checklist card; its state and rules live in lib/getting-started.js.
import { readChecklistState, storageKey } from '@/lib/getting-started';
export { checklistModel, markChecklist, readChecklistState } from '@/lib/getting-started';

const labels = { book: 'checklistAddBook', open: 'checklistOpenBook', view: 'checklistChangeView', friend: 'checklistAddFriend', avatar: 'checklistAvatar' };
// Leaving: a finished list shows every step ticked for a moment, then slides away. Timers,
// not animationend, remove the card, so it also goes when animations are off or reduced
// (reduced motion fades instead of sliding; see app-consistency.css).
const FINISHED_HOLD_MS = 1100;
const EXIT_MS = 420;

export default function GettingStarted({ userId, model, actions, t, suspended = false }) {
  const [minimized, setMinimized] = useState(() => Boolean(readChecklistState(userId).minimized));
  useEffect(() => { setMinimized(Boolean(readChecklistState(userId).minimized)); }, [userId]);
  const show = model.visible && !suspended;
  const lastShown = useRef(show ? model : null);
  if (show) lastShown.current = model;
  const [leaving, setLeaving] = useState(null);
  useEffect(() => {
    if (show) { setLeaving(null); return undefined; }
    const last = lastShown.current;
    if (!last) return undefined;
    lastShown.current = null;
    const finished = !suspended && model.allDone;
    const snapshot = finished ? { ...last, done: last.steps.length, steps: last.steps.map((step) => ({ ...step, done: true, current: false })) } : last;
    setLeaving({ model: snapshot, finished, exiting: !finished });
    const timers = [];
    if (finished) timers.push(setTimeout(() => setLeaving((value) => value && { ...value, exiting: true }), FINISHED_HOLD_MS));
    timers.push(setTimeout(() => setLeaving(null), (finished ? FINISHED_HOLD_MS : 0) + EXIT_MS));
    return () => timers.forEach(clearTimeout);
    // Runs when the card should appear or go; the model itself is read from the ref.
  }, [show]);
  const current = show ? model : leaving?.model;
  if (!current) return null;
  const leavingClass = !show && leaving ? `${leaving.finished ? ' is-finished' : ''}${leaving.exiting ? ' is-leaving' : ''}` : '';
  const toggle = () => {
    const next = !minimized;
    setMinimized(next);
    try { localStorage.setItem(storageKey(userId), JSON.stringify({ ...readChecklistState(userId), minimized: next })); } catch { /* Storage may be unavailable. */ }
  };
  const progress = t('checklistProgress', { done: current.done, total: current.steps.length });
  if (minimized) {
    return <button type="button" className={`getting-started is-minimized${leavingClass}`} onClick={toggle} aria-expanded="false" inert={!show || undefined}>
      <Sparkles size={16} aria-hidden="true" /><span>{t('checklistTitle')}</span><small>{progress}</small><ChevronUp size={16} aria-hidden="true" />
    </button>;
  }
  return <section className={`getting-started${leavingClass}`} aria-label={t('checklistTitle')} inert={!show || undefined}>
    <header>
      <div><h2>{t('checklistTitle')}</h2><small>{progress}</small></div>
      <button type="button" className="icon-button soft" onClick={toggle} aria-label={t('checklistMinimize')} aria-expanded="true"><ChevronDown size={18} /></button>
    </header>
    <div className="getting-started-bar" aria-hidden="true"><span style={{ width: `${(current.done / current.steps.length) * 100}%` }} /></div>
    <ol>
      {/* Numbered steps in order: the current one is the only one to act on; later ones wait. */}
      {current.steps.map((step, index) => <li key={step.id} className={step.done ? 'is-done' : step.current ? 'is-current' : 'is-locked'} aria-current={step.current ? 'step' : undefined}>
        <button type="button" disabled={!step.current} onClick={() => actions[step.id]?.()}>
          <span className="getting-started-check" aria-hidden="true">{step.done ? <Check size={13} /> : index + 1}</span>
          <span>{t(labels[step.id])}</span>
        </button>
      </li>)}
    </ol>
  </section>;
}
