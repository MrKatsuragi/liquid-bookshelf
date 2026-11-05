"use client";
import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

// The checklist card; its state and rules live in lib/getting-started.js.
import { readChecklistState, storageKey } from '@/lib/getting-started';
export { checklistModel, markChecklist, readChecklistState } from '@/lib/getting-started';

const labels = { book: 'checklistAddBook', open: 'checklistOpenBook', view: 'checklistChangeView', friend: 'checklistAddFriend', avatar: 'checklistAvatar' };

export default function GettingStarted({ userId, model, actions, t }) {
  const [minimized, setMinimized] = useState(() => Boolean(readChecklistState(userId).minimized));
  useEffect(() => { setMinimized(Boolean(readChecklistState(userId).minimized)); }, [userId]);
  if (!model.visible) return null;
  const toggle = () => {
    const next = !minimized;
    setMinimized(next);
    try { localStorage.setItem(storageKey(userId), JSON.stringify({ ...readChecklistState(userId), minimized: next })); } catch { /* Storage may be unavailable. */ }
  };
  const progress = t('checklistProgress', { done: model.done, total: model.steps.length });
  if (minimized) {
    return <button type="button" className="getting-started is-minimized" onClick={toggle} aria-expanded="false">
      <Sparkles size={16} aria-hidden="true" /><span>{t('checklistTitle')}</span><small>{progress}</small><ChevronUp size={16} aria-hidden="true" />
    </button>;
  }
  return <section className="getting-started" aria-label={t('checklistTitle')}>
    <header>
      <div><h2>{t('checklistTitle')}</h2><small>{progress}</small></div>
      <button type="button" className="icon-button soft" onClick={toggle} aria-label={t('checklistMinimize')} aria-expanded="true"><ChevronDown size={18} /></button>
    </header>
    <div className="getting-started-bar" aria-hidden="true"><span style={{ width: `${(model.done / model.steps.length) * 100}%` }} /></div>
    <ol>
      {/* Numbered steps in order: the current one is the only one to act on; later ones wait. */}
      {model.steps.map((step, index) => <li key={step.id} className={step.done ? 'is-done' : step.current ? 'is-current' : 'is-locked'} aria-current={step.current ? 'step' : undefined}>
        <button type="button" disabled={!step.current} onClick={() => actions[step.id]?.()}>
          <span className="getting-started-check" aria-hidden="true">{step.done ? <Check size={13} /> : index + 1}</span>
          <span>{t(labels[step.id])}</span>
        </button>
      </li>)}
    </ol>
  </section>;
}
