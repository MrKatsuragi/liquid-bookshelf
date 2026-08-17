export function createDismissInteractionGuard() {
  let pending = null;

  return {
    mark(event) {
      pending = {
        pointerId: Number.isFinite(event?.pointerId) ? event.pointerId : null,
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
      pending = null;
      return true;
    },

    clear() {
      pending = null;
    },

    isPending() {
      return pending !== null;
    },
  };
}
