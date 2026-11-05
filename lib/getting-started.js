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

// Pure: the visible steps with their done state, and whether the list should show at all.
export function checklistModel({ createdAt, now = Date.now(), forceShow = false, hasBooks, openedBook, changedView, hasFriend, hasAvatar, socialEnabled }) {
  const steps = [
    { id: 'book', done: hasBooks },
    { id: 'open', done: openedBook },
    { id: 'view', done: changedView },
    ...(socialEnabled ? [{ id: 'friend', done: hasFriend }] : []),
    { id: 'avatar', done: hasAvatar },
  ];
  const created = Date.parse(createdAt || '');
  const recent = Number.isFinite(created) && now - created < WEEK_MS;
  const remaining = steps.filter((step) => !step.done).length;
  return { steps, done: steps.length - remaining, visible: remaining > 0 && (forceShow || recent) };
}

