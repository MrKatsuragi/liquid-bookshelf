import { normalizeReleaseId } from './profile-persistence.js';

export function shouldShowReleaseSplash({
  profileLoaded = false,
  lastSeenRelease = '',
  currentReleaseId = '',
  alreadyEvaluated = false,
} = {}) {
  return Boolean(
    profileLoaded &&
    !alreadyEvaluated &&
    normalizeReleaseId(currentReleaseId) &&
    normalizeReleaseId(lastSeenRelease) !== normalizeReleaseId(currentReleaseId),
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
    normalizeReleaseId(lastSeenRelease) === normalizeReleaseId(currentReleaseId) &&
    !onboardingCompleted,
  );
}

export function shouldReplayTutorial({ explicitReplay = false } = {}) {
  return Boolean(explicitReplay);
}
