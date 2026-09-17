const passiveSameAccountEvents = new Set(['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED']);

export function isPassiveSameAccountAuthEvent(event, incomingUserId, currentUserId) {
  return Boolean(
    incomingUserId
    && currentUserId
    && incomingUserId === currentUserId
    && passiveSameAccountEvents.has(event),
  );
}
