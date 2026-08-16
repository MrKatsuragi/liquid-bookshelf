export function shouldShowReleaseSplash({
  profileLoaded = false,
  lastSeenRelease = '',
  currentReleaseId = '',
  alreadyEvaluated = false,
} = {}) {
  return Boolean(
    profileLoaded &&
    !alreadyEvaluated &&
    currentReleaseId &&
    lastSeenRelease !== currentReleaseId,
  );
}

export function shouldAutoStartTutorial({
  profileLoaded = false,
  lastSeenRelease = '',
  currentReleaseId = '',
  onboardingCompleted = false,
  alreadyEvaluated = false,
  splashOpen = false,
} = {}) {
  return Boolean(
    profileLoaded &&
    !alreadyEvaluated &&
    !splashOpen &&
    lastSeenRelease === currentReleaseId &&
    !onboardingCompleted,
  );
}

export function shouldReplayTutorial({ explicitReplay = false } = {}) {
  return Boolean(explicitReplay);
}
