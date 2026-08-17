export function createDismissInteractionGuard() {
  let pending = null;

  return {
    mark(event, onDismiss) {
      pending = {
        pointerId: Number.isFinite(event?.pointerId) ? event.pointerId : null,
        onDismiss,
      };
    },

    start() {
      pending = null;
    },

    consume(event) {
      if (!pending) return false;
      const pointerId = Number.isFinite(event?.pointerId) ? event.pointerId : null;
      const matches = pending.pointerId === null || pointerId === null || pending.pointerId === pointerId;
      if (!matches) return false;
      const dismissal = pending;
      pending = null;
      return dismissal;
    },

    clear() {
      pending = null;
    },

    isPending() {
      return pending !== null;
    },
  };
}
