export function createDismissInteractionGuard({ now = () => performance.now(), quietMs = 350 } = {}) {
  let pending = null;
  let dismissal = null;
  let blockedPointer = null;

  const pointOf = event => {
    // Keyboard-generated clicks have detail=0 and no physical pointer location.
    if (event?.type === 'keydown' || (event?.type === 'click' && event.detail === 0 && !event.pointerType)) return null;
    return Number.isFinite(event?.clientX) && Number.isFinite(event?.clientY)
      ? { x: event.clientX, y: event.clientY } : null;
  };
  const nearby = (a, b) => a && b && Math.hypot(a.x - b.x, a.y - b.y) <= 36;
  const active = () => Boolean(dismissal && now() < dismissal.until);

  return {
    mark(event, onDismiss) {
      pending = {
        pointerId: Number.isFinite(event?.pointerId) ? event.pointerId : null,
        onDismiss,
      };
    },

    start(event) {
      pending = null;
      blockedPointer = null;
      // An intentional new interaction elsewhere starts a fresh context. React
      // commits and overlay unmounts do not: a rapid burst still owns its point.
      if (!active() || !nearby(dismissal?.point, pointOf(event))) dismissal = null;
    },

    request(event, action) {
      if (active()) return false;
      dismissal = { point: pointOf(event), until: now() + quietMs };
      action();
      return true;
    },

    blockRepeatedEvent(event) {
      const pointerId = Number.isFinite(event?.pointerId) ? event.pointerId : null;
      const finishingBlockedPointer = blockedPointer !== null && (pointerId === blockedPointer
        || (event.type === 'click' && pointerId === null && event.detail !== 0))
        && (event.type === 'pointerup' || event.type === 'click');
      const repeat = active() && (event.type === 'keydown'
        ? event.key === 'Escape'
        : nearby(dismissal.point, pointOf(event)));
      if (!repeat && !finishingBlockedPointer) return false;
      // Own the whole follow-up pointer sequence before an exposed control can
      // receive pointerdown, including a late click after a held pointerup.
      if (event.type === 'pointerdown') blockedPointer = pointerId;
      if (event.type === 'click') blockedPointer = null;
      dismissal.until = now() + quietMs;
      return true;
    },

    consume(event) {
      if (!pending) return false;
      const pointerId = Number.isFinite(event?.pointerId) ? event.pointerId : null;
      const matches = pending.pointerId === null || pointerId === null || pending.pointerId === pointerId;
      if (!matches) return false;
      const interaction = pending;
      pending = null;
      return interaction;
    },

    clear() {
      pending = null;
      blockedPointer = null;
    },

    isPending() { return pending !== null; },
    isDismissing: active,
  };
}
