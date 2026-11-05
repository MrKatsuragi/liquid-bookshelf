// A getting-started checklist for new accounts. It can be shrunk to a small pill but not
// closed; it goes away once every step is done, or a week after the account was created.
// Preview builds show it for any account (forceShow), so it can be tried there.
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const storageKey = (userId) => `liquid-bookshelf:getting-started:${userId}`;

export function readChecklistState(userId) {
  try { return JSON.parse(localStorage.getItem(storageKey(userId)) || '{}') || {}; } catch { return {}; }
}
export function markChecklist(userId, field) {
  if (!userId) return;
  try { localStorage.setItem(storageKey(userId), JSON.stringify({ ...readChecklistState(userId), [field]: true })); } catch { /* Storage may be unavailable. */ }
}

// Pure: the steps in order with their state, and whether the list should show at all.
// - A step done once stays done (`remembered`), so loading data can't untick it.
// - Steps go in order: only the first unfinished one is `current`; later ones wait.
// - Nothing shows until the data is `ready`, and never again once `completed` was recorded.
export function checklistModel({ createdAt, now = Date.now(), forceShow = false, ready = true, completed = false, remembered = {}, hasBooks, openedBook, changedView, hasFriend, hasAvatar, socialEnabled }) {
  const raw = [
    { id: 'book', done: hasBooks },
    { id: 'open', done: openedBook },
    { id: 'view', done: changedView },
    ...(socialEnabled ? [{ id: 'friend', done: hasFriend }] : []),
    { id: 'avatar', done: hasAvatar },
  ];
  const steps = raw.map((step) => ({ ...step, done: Boolean(step.done || remembered[step.id]) }));
  const currentIndex = steps.findIndex((step) => !step.done);
  steps.forEach((step, index) => { step.current = index === currentIndex; step.locked = !step.done && index > currentIndex; });
  const created = Date.parse(createdAt || '');
  const recent = Number.isFinite(created) && now - created < WEEK_MS;
  const remaining = steps.filter((step) => !step.done).length;
  return { steps, done: steps.length - remaining, allDone: remaining === 0, visible: ready && !completed && remaining > 0 && (forceShow || recent) };
}

