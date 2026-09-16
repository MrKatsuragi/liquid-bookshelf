export const BUG_STATUSES = {
  new: "🆕 New",
  investigating: "🔍 Investigating",
  fixing: "🔧 Fixing",
  need_info: "❓ Need Info",
  fixed: "✅ Fixed",
  duplicate: "👯 Duplicate",
  wont_fix: "🚫 Won’t Fix",
};
export const IDEA_STATUSES = {
  new: "✨ New Idea",
  considering: "👀 Looking At It",
  planned: "📋 Planned",
  building: "🚧 Building",
  shipped: "🎉 Shipped",
  maybe_later: "🧊 Maybe Later",
  not_planned: "🙅 Not Planned",
};
export const CATEGORIES = [
  "Library",
  "Search",
  "Social",
  "Design",
  "Account",
  "Other",
];
export const MAX_SCREENSHOT_BYTES = 3 * 1024 * 1024;
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TABLES = { bugs: "bug_reports", ideas: "feature_suggestions" };
export class FeedbackError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function isOwner(user, ownerId) {
  return Boolean(
    user &&
    !user.is_anonymous &&
    UUID.test(ownerId || "") &&
    user.id?.toLowerCase() === ownerId.toLowerCase(),
  );
}
function text(value, name, min, max) {
  if (value === undefined || value === null || value === "") {
    if (min) throw new FeedbackError(`${name} is required.`);
    return null;
  }
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    throw new FeedbackError(`${name} must be ${min || 0}–${max} characters.`);
  return value.trim();
}
export function validateSubmission(kind, input, user, version) {
  if (!Object.hasOwn(TABLES, kind) || !user?.id || user.is_anonymous)
    throw new FeedbackError("Please sign in.", 401);
  if (!input || !UUID.test(input.request_id || ""))
    throw new FeedbackError("Invalid submission key.");
  const row = {
    user_id: user.id,
    request_id: input.request_id,
    title: text(input.title, "Title", 3, 160),
    description: text(input.description, "Description", 10, 6000),
    submitter_label: "Library member",
  };
  if (kind === "ideas") {
    row.benefit = text(input.benefit, "Benefit", 0, 3000);
    row.category = input.category || null;
    if (row.category && !CATEGORIES.includes(row.category))
      throw new FeedbackError("Choose a listed category.");
  } else {
    row.expected_behavior = text(
      input.expected_behavior,
      "Expected behavior",
      0,
      3000,
    );
    row.reproduction_steps = text(input.reproduction_steps, "Steps", 0, 3000);
    row.app_version = version;
    // Never persist query strings, hashes, auth codes, or arbitrary path contents.
    row.page_path = [
      "/",
      "/feedback/bug",
      "/feedback/idea",
      "/admin/feedback",
    ].includes(input.page_path)
      ? input.page_path
      : "/";
  }
  return row;
}
export function safeDiagnostics(agent = "") {
  const ua = String(agent).slice(0, 600);
  const browser =
    ua.match(/(Edg)\/([\d.]+)/) ||
    ua.match(/(Firefox|Chrome)\/([\d.]+)/) ||
    ua.match(/Version\/([\d.]+).*Safari/);
  const family =
    browser?.[1] === "Edg"
      ? "Edge"
      : browser?.[0].startsWith("Version/")
        ? "Safari"
        : browser?.[1];
  const version = family === "Safari" ? browser?.[1] : browser?.[2];
  const device = /iPad/.test(ua)
    ? "iPad"
    : /iPhone/.test(ua)
      ? "iPhone"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Macintosh/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : "Unknown platform";
  return {
    device_info: device,
    browser_info: family ? `${family} ${version}` : "Unknown browser",
  };
}
export function validateScreenshot(bytes, type, filename) {
  if (!bytes.length || bytes.length > MAX_SCREENSHOT_BYTES)
    throw new FeedbackError("Choose an image up to 3 MB.");
  const png =
    bytes.length >= 8 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp =
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  const ext = png ? "png" : jpeg ? "jpg" : webp ? "webp" : null;
  const mime = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" }[ext];
  if (
    !ext ||
    mime !== type ||
    !{ png: /\.png$/i, jpg: /\.jpe?g$/i, webp: /\.webp$/i }[ext].test(
      filename || "",
    )
  )
    throw new FeedbackError(
      "Screenshot must be a matching JPEG, PNG, or WebP image.",
    );
  return { extension: ext, contentType: mime };
}
export function screenshotBelongsTo(path, userId, reportId) {
  return (
    typeof path === "string" &&
    UUID.test(userId) &&
    UUID.test(reportId) &&
    new RegExp(
      `^${userId}/bugs/${reportId}/[0-9a-f-]{36}\\.(jpg|png|webp)$`,
    ).test(path)
  );
}
export function validateAdminUpdate(kind, input) {
  if (!Object.hasOwn(TABLES, kind) || !input || Array.isArray(input))
    throw new FeedbackError("Invalid update.");
  const allowed = ["status", "admin_notes", "archived"];
  if (
    !Object.keys(input).length ||
    Object.keys(input).some((key) => !allowed.includes(key))
  )
    throw new FeedbackError("Invalid update fields.");
  const update = {};
  if ("status" in input) {
    if (
      !Object.hasOwn(
        kind === "bugs" ? BUG_STATUSES : IDEA_STATUSES,
        input.status,
      )
    )
      throw new FeedbackError("Invalid status.");
    update.status = input.status;
  }
  if ("admin_notes" in input)
    update.admin_notes = text(input.admin_notes, "Notes", 0, 6000) || "";
  if ("archived" in input) {
    if (typeof input.archived !== "boolean")
      throw new FeedbackError("Invalid archive state.");
    update.archived_at = input.archived ? new Date().toISOString() : null;
  }
  return update;
}
