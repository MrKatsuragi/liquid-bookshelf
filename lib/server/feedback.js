import "server-only";
import { feedbackSession, feedbackEnabled } from "./feedback-session";
import { createFeedbackHandlers } from "./feedback-handlers";
import { normalizeScreenshot } from "./feedback-image";
export const feedback = createFeedbackHandlers({
  session: feedbackSession,
  enabled: feedbackEnabled,
  processImage: normalizeScreenshot,
});
