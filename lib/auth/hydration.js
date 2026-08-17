export function shouldCreateProfile({ queryCompleted, profile, error }) {
  return queryCompleted === true && !error && !profile;
}

export function isCurrentUserRequest({ requestUserId, currentUserId, requestGeneration, currentGeneration }) {
  return Boolean(requestUserId)
    && requestUserId === currentUserId
    && requestGeneration === currentGeneration;
}

export function getHydrationState({ authReady, profileReady, profileError, booksLoaded, booksError, loading }) {
  if (profileError) return 'profile-error';
  if (booksError && booksLoaded) return 'books-error';
  if (!authReady || !profileReady || !booksLoaded || loading) return 'loading';
  return 'ready';
}
