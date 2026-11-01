// Only a fresh credential response held in memory can satisfy this match. Restored sessions still require getUser.
export function matchesCredentialSession(proof, session, now = Date.now()) {
 return Boolean(proof?.user?.id && proof.accessToken && session?.user?.id === proof.user.id
  && session.access_token === proof.accessToken && now >= proof.receivedAt && now - proof.receivedAt < 5000);
}
