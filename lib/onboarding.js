// The welcome tour counts as done only if it was finished (or skipped) after its current
// revision. When the tour changes enough to show everyone again, move this date forward:
// accounts that finished it earlier see it once more, and finishing it records a new time.
// No database change is needed; profiles.onboarding_completed_at already holds the time.
export const TOUR_REVISION_AT = '2026-11-05T04:00:00Z'; // v3.1.1: updated tour and menu tours

export function onboardingDone(completedAt) {
  const time = Date.parse(completedAt || '');
  return Number.isFinite(time) && time >= Date.parse(TOUR_REVISION_AT);
}
