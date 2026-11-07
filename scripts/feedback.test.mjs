import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createFeedbackHandlers } from "../lib/server/feedback-handlers.js";
import {
  isOwner,
  validateSubmission,
  validateScreenshot,
  validateAdminUpdate,
  screenshotBelongsTo,
  safeDiagnostics,
} from "../lib/feedback/model.js";
const owner = "11111111-1111-4111-8111-111111111111";
const member = "22222222-2222-4222-8222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const input = {
  request_id: id,
  title: "A useful report",
  description: "Something unexpected happened.",
};
const request = (path, body, method = "POST") =>
  new Request(`http://localhost:3001${path}`, {
    method,
    headers: {
      origin: "http://localhost:3001",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
function harness({
  admin = false,
  enabled = true,
  user = { id: member },
  error = null,
  row = null,
} = {}) {
  const calls = [];
  const client = {
    from(table) {
      const query = {};
      for (const name of [
        "select",
        "insert",
        "update",
        "eq",
        "is",
        "not",
        "or",
        "order",
        "range",
      ])
        query[name] = (...args) => {
          calls.push([table, name, ...args]);
          return query;
        };
      query.then = (resolve) =>
        Promise.resolve({ data: row || [], error, count: 0 }).then(resolve);
      query.maybeSingle = async () => ({ data: row, error });
      return query;
    },
    storage: {
      from() {
        return {
          upload: async (...args) => {
            calls.push(["upload", ...args]);
            return { error };
          },
          createSignedUrl: async (path, seconds) => {
            calls.push(["sign", path, seconds]);
            return { data: { signedUrl: "https://example.invalid/private" } };
          },
        };
      },
    },
  };
  const handlers = createFeedbackHandlers({
    session: async () => ({ client, user, isAdmin: admin }),
    enabled: () => enabled,
    processImage: async (bytes) => bytes,
  });
  return { handlers, calls };
}
test("owner check requires configured UUID, verified identity and non-anonymous user", () => {
  assert.equal(isOwner({ id: owner }, owner), true);
  assert.equal(
    isOwner({ id: member, email: "owner@example.com" }, owner),
    false,
  );
  assert.equal(isOwner({ id: owner, is_anonymous: true }, owner), false);
  assert.equal(isOwner({ id: owner }, ""), false);
});
test("bug creation derives user identity and version; ignores client privilege fields", async () => {
  const { handlers, calls } = harness();
  const res = await handlers.submit(
    request("/api/feedback/bugs", {
      ...input,
      user_id: owner,
      status: "fixed",
      admin_notes: "secret",
      app_version: "fake",
    }),
    "bugs",
  );
  assert.equal(res.status, 201);
  const inserted = calls.find((c) => c[1] === "insert")[2];
  assert.equal(inserted.user_id, member);
  assert.equal(inserted.app_version, APP_VERSION);
  assert.equal(inserted.status, undefined);
  assert.equal(inserted.admin_notes, undefined);
});
test("suggestion creation validates category and benefit", async () => {
  const { handlers, calls } = harness();
  assert.equal(
    (
      await handlers.submit(
        request("/api/feedback/ideas", {
          ...input,
          category: "Library",
          benefit: "Find books",
        }),
        "ideas",
      )
    ).status,
    201,
  );
  assert.equal(calls.find((c) => c[1] === "insert")[0], "feature_suggestions");
  assert.throws(() =>
    validateSubmission(
      "ideas",
      { ...input, category: "Unknown" },
      { id: member },
      "2.3.2",
    ),
  );
});
test("normal user cannot list, read details, update status or notes; no DB calls", async () => {
  const { handlers, calls } = harness();
  const get = new Request("http://localhost:3001/api/admin/feedback/bugs");
  assert.equal((await handlers.list(get, "bugs")).status, 404);
  assert.equal((await handlers.detail(get, "bugs", id)).status, 404);
  for (const body of [{ status: "fixed" }, { admin_notes: "private" }])
    assert.equal(
      (
        await handlers.update(
          request("/api/admin/feedback/bugs/" + id, body, "PATCH"),
          "bugs",
          id,
        )
      ).status,
      404,
    );
  assert.equal(calls.length, 0);
});
test("unauthenticated requests and cross-origin writes are denied", async () => {
  const { handlers, calls } = harness({ user: null });
  assert.equal(
    (await handlers.submit(request("/api/feedback/bugs", input), "bugs"))
      .status,
    401,
  );
  const foreign = new Request("http://localhost:3001/api/feedback/bugs", {
    method: "POST",
    headers: { origin: "https://evil.invalid" },
  });
  assert.equal((await handlers.submit(foreign, "bugs")).status, 403);
  assert.equal(calls.length, 0);
});
test("owner may list reports, update status, notes and archive", async () => {
  const { handlers, calls } = harness({
    admin: true,
    user: { id: owner },
    row: { id },
  });
  assert.equal(
    (
      await handlers.list(
        new Request("http://localhost:3001/api/admin/feedback/bugs"),
        "bugs",
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await handlers.update(
        request(
          "/api/admin/feedback/bugs/" + id,
          { status: "fixed", admin_notes: "Owner note", archived: true },
          "PATCH",
        ),
        "bugs",
        id,
      )
    ).status,
    200,
  );
  assert.equal(
    calls.find((c) => c[1] === "update")[2].admin_notes,
    "Owner note",
  );
  assert.throws(() => validateAdminUpdate("bugs", { user_id: owner }));
  assert.throws(() => validateAdminUpdate("ideas", { status: "fixed" }));
});
test("signed screenshot requires owner authorization and matching report path", async () => {
  const path = `${member}/bugs/${id}/${owner}.png`;
  const { handlers, calls } = harness({
    admin: true,
    user: { id: owner },
    row: { id, user_id: member, screenshot_path: path },
  });
  const response = await handlers.detail(
    new Request("http://localhost:3001/"),
    "bugs",
    id,
  );
  assert.equal(response.status, 200);
  assert.equal(calls.find((c) => c[0] === "sign")[2], 60);
  assert.equal(screenshotBelongsTo(path, owner, id), false);
  const mismatch = harness({
    admin: true,
    row: { id, user_id: owner, screenshot_path: path },
  });
  await mismatch.handlers.detail(
    new Request("http://localhost:3001/"),
    "bugs",
    id,
  );
  assert.equal(
    mismatch.calls.some((c) => c[0] === "sign"),
    false,
  );
});
test("image validation checks size, extension, MIME and magic bytes", () => {
  const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(
    validateScreenshot(png, "image/png", "test.png").extension,
    "png",
  );
  assert.throws(() => validateScreenshot(png, "image/jpeg", "test.jpg"));
  assert.throws(() => validateScreenshot(png, "image/png", "test.svg"));
  assert.throws(() =>
    validateScreenshot(new Uint8Array(3145729), "image/png", "test.png"),
  );
});
test("validation rejects blank/oversized fields and metadata strips sensitive URL data", () => {
  assert.throws(() =>
    validateSubmission(
      "bugs",
      { ...input, title: " " },
      { id: member },
      "2.3.2",
    ),
  );
  assert.throws(() =>
    validateSubmission(
      "bugs",
      { ...input, description: "x".repeat(6001) },
      { id: member },
      "2.3.2",
    ),
  );
  const row = validateSubmission(
    "bugs",
    {
      ...input,
      page_path: "/auth/callback?code=secret",
      device_info: "secret",
    },
    { id: member },
    "2.3.2",
  );
  assert.equal(row.page_path, "/");
  assert.equal(row.device_info, undefined);
  assert.deepEqual(
    safeDiagnostics("Mozilla/5.0 (iPad) Version/18.0 Mobile Safari/604.1"),
    { device_info: "iPad", browser_info: "Safari 18.0" },
  );
});
test("database cooldown maps to 429 with no database error leakage", async () => {
  const { handlers } = harness({
    error: { code: "P0001", message: "private database detail" },
  });
  const result = await handlers.submit(
    request("/api/feedback/bugs", input),
    "bugs",
  );
  assert.equal(result.status, 429);
  assert.doesNotMatch(await result.text(), /private database detail/);
});
test("client visibility defaults hidden and is tied to current session identity", () => {
  const source = readFileSync(
    new URL("../components/feedback-menu.js", import.meta.url),
    "utf8",
  );
  assert.match(source, /isAdmin\s*=\s*false/);
  assert.match(source, /isAdmin\s*===\s*true &&/);
  assert.match(source, /verified\s*===\s*userId/);
  assert.doesNotMatch(source, /LIQUID_BOOKSHELF_ADMIN_USER_ID/);
});
test("server page checks authorization before rendering any admin UI", () => {
  const source = readFileSync(
    new URL("../app/admin/feedback/page.js", import.meta.url),
    "utf8",
  );
  assert.ok(
    source.match(/if\s*\(!isAdmin\)\s*notFound\(\)/).index <
      source.indexOf("return <FeedbackAdmin"),
  );
});
test("submission uses synchronous double-click lock and stable retry key", () => {
  const source = readFileSync(
    new URL("../components/feedback-form.js", import.meta.url),
    "utf8",
  );
  assert.match(source, /if\s*\(busy.current\)\s*return/);
  assert.match(source, /requestId.current \|\|= crypto.randomUUID/);
  assert.match(source, /disabled=\{sending\}/);
});
import sharp from "sharp";
import { normalizeScreenshot } from "../lib/server/feedback-image.js";
import { APP_VERSION } from "../lib/release.js";
test("screenshot decoding rejects spoofed content and strips embedded metadata", async () => {
  await assert.rejects(
    normalizeScreenshot(
      Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
      "png",
    ),
    /could not be read/,
  );
  const original = await sharp({
    create: { width: 48, height: 32, channels: 3, background: "#abcdef" },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  assert.ok((await sharp(original).metadata()).exif);
  const normalized = await normalizeScreenshot(original, "jpg");
  const metadata = await sharp(normalized).metadata();
  assert.equal(metadata.exif, undefined);
  assert.equal(metadata.orientation, undefined);
  assert.equal(metadata.width, 32);
  assert.equal(metadata.height, 48);
});


test("local bind address does not reject valid same-origin browser mutations", async () => {
  const { handlers } = harness();
  const req = new Request("http://0.0.0.0:3001/api/feedback/bugs", {
    method: "POST", headers: { host: "localhost:3001", origin: "http://localhost:3001", "content-type": "application/json" }, body: JSON.stringify(input),
  });
  assert.equal((await handlers.submit(req, "bugs")).status, 201);
  const forged = new Request("http://0.0.0.0:3001/api/feedback/bugs", {
    method: "POST", headers: { host: "localhost:3001", origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify(input),
  });
  assert.equal((await handlers.submit(forged, "bugs")).status, 403);
});

test("database failure never returns submission success or internal details", async () => {
  const { handlers } = harness({ error: { code: "42P01", message: "private database details" } });
  const response = await handlers.submit(request("/api/feedback/ideas", input), "ideas");
  assert.equal(response.status, 503);
  const result = await response.json();
  assert.equal(result.ok, undefined);
  assert.doesNotMatch(result.error, /42P01|private database details/);
});

test("normal feedback uses local callbacks and admin retains its route", () => {
  const menu = readFileSync(new URL("../components/feedback-menu.js", import.meta.url), "utf8");
  assert.ok(menu.includes('onOpenFeedback("bugs")'));
  assert.ok(menu.includes('onOpenFeedback("ideas")'));
  assert.ok(menu.includes('href="/admin/feedback"'));
  assert.ok(!menu.includes('href="/feedback/'));
  const form = readFileSync(new URL("../components/feedback-form.js", import.meta.url), "utf8");
  assert.doesNotMatch(form, /href=|router\.push|window\.history/);
  assert.ok(form.includes('onSuccess(bug'));
});


test("unconfigured feedback fails clearly without attempting a write", async () => {
  const { handlers, calls } = harness({ enabled: false });
  const response = await handlers.submit(request("/api/feedback/bugs", input), "bugs");
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /isn’t configured/);
  assert.deepEqual(calls, []);
});


test("main app wires Settings feedback callbacks to session-bound modal state", () => {
  const app = readFileSync(new URL("../components/bookshelf-app.js", import.meta.url), "utf8");
  assert.ok(app.includes('onOpenFeedback: (kind) => { close(); setFeedbackModal({ kind, userId: session.user.id }); },'));
  assert.ok(app.includes('setFeedbackModal({ kind, userId: session.user.id })'));
  assert.ok(app.includes('feedbackModal.userId === session?.user?.id'));
  assert.ok(app.includes('onOpenFeedback={onOpenFeedback}'));
});
