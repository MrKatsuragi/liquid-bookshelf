import { randomUUID } from "node:crypto";
import { APP_VERSION } from "../release.js";
import {
  FeedbackError,
  TABLES,
  UUID,
  validateSubmission,
  validateAdminUpdate,
  safeDiagnostics,
  validateScreenshot,
  screenshotBelongsTo,
} from "../feedback/model.js";

export function feedbackResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
function originGuard(request) {
  const url = new URL(request.url);
  // Next's local bind address can differ from the browser hostname. Host is
  // the requested site, not the server's 0.0.0.0 listening address.
  const expected = url.protocol + "//" + (request.headers.get("host") || url.host);
  if (request.headers.get("origin") !== expected)
    throw new FeedbackError("Invalid request origin.", 403);
}
async function boundedBody(request, max = 4 * 1024 * 1024) {
  if (Number(request.headers.get("content-length")) > max)
    throw new FeedbackError("Request is too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new FeedbackError("Empty request.");
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        throw new FeedbackError("Request is too large.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(new Blob(chunks), {
    headers: { "Content-Type": request.headers.get("content-type") || "" },
  });
}
export function createFeedbackHandlers({ session, enabled, processImage }) {
  const failure = (error) => {
    if (!(error instanceof FeedbackError) || error.status >= 500)
      console.error("[Feedback] Request failed", { status: error instanceof FeedbackError ? error.status : 503 });
    return feedbackResponse(
      {
        error:
          error instanceof FeedbackError
            ? error.message
            : "Couldn’t send that right now. Please try again.",
      },
      error instanceof FeedbackError ? error.status : 503,
    );
  };
  async function authorize(admin = false) {
    const auth = await session();
    if (admin && !auth.isAdmin) throw new FeedbackError("Not found.", 404);
    if (!auth.user || auth.user.is_anonymous)
      throw new FeedbackError("Please sign in again.", 401);
    if (!enabled())
      throw new FeedbackError(
        "Feedback isn’t configured in this Preview yet.",
        503,
      );
    return auth;
  }
  return {
    async me() {
      try {
        const auth = await session();
        return feedbackResponse({ isAdmin: auth.isAdmin === true });
      } catch {
        return feedbackResponse({ isAdmin: false });
      }
    },
    async submit(request, kind) {
      try {
        originGuard(request);
        const { client, user } = await authorize();
        if (!Object.hasOwn(TABLES, kind))
          throw new FeedbackError("Not found.", 404);
        const body = await boundedBody(request);
        let input, file;
        if (
          request.headers.get("content-type")?.startsWith("multipart/form-data")
        ) {
          const form = await body.formData();
          input = JSON.parse(String(form.get("data") || "null"));
          file = form.get("screenshot");
        } else {
          input = await body.json();
        }
        const row = validateSubmission(kind, input, user, APP_VERSION);
        row.id = randomUUID();
        if (kind === "bugs")
          Object.assign(
            row,
            safeDiagnostics(request.headers.get("user-agent")),
          );
        if (file && typeof file.arrayBuffer === "function" && file.size) {
          if (kind !== "bugs")
            throw new FeedbackError("Screenshots belong in bug reports.");
          const bytes = new Uint8Array(await file.arrayBuffer());
          const info = validateScreenshot(bytes, file.type, file.name);
          const cleaned = await processImage(bytes, info.extension);
          row.screenshot_path = `${user.id}/bugs/${row.id}/${randomUUID()}.${info.extension}`;
          const upload = await client.storage
            .from("feedback")
            .upload(row.screenshot_path, cleaned, {
              contentType: info.contentType,
              upsert: false,
              cacheControl: "0",
            });
          if (upload.error) {
            console.error("[Feedback] Screenshot upload failed", { stage: "storage", code: String(upload.error.statusCode || "unknown").slice(0, 20) });
            throw new FeedbackError(
              "The screenshot could not be saved. Try again without it.",
              503,
            );
          }
        }
        const result = await client.from(TABLES[kind]).insert(row);
        if (result.error) {
          console.error("[Feedback] Insert failed", { stage: "database", code: String(result.error.code || "unknown").slice(0, 20) });
          if (result.error.code === "P0001")
            throw new FeedbackError(
              "Please wait 10 seconds between submissions (up to 20 per hour).",
              429,
            );
          throw new FeedbackError(
            "Your report could not be saved. Please try again.",
            503,
          );
        }
        return feedbackResponse({ ok: true }, 201);
      } catch (error) {
        if (error instanceof SyntaxError || error instanceof TypeError)
          return feedbackResponse({ error: "Invalid form data." }, 400);
        return failure(error);
      }
    },
    async list(request, kind) {
      try {
        const { client } = await authorize(true);
        if (!Object.hasOwn(TABLES, kind))
          throw new FeedbackError("Not found.", 404);
        const url = new URL(request.url);
        const page = Math.min(
          10000,
          Math.max(0, parseInt(url.searchParams.get("page") || "0", 10) || 0),
        );
        const columns =
          "id,title,status,submitter_label,created_at,archived_at," +
          (kind === "bugs"
            ? "app_version,device_info,browser_info"
            : "category");
        let query = client
          .from(TABLES[kind])
          .select(columns, { count: "exact" });
        query =
          url.searchParams.get("archived") === "true"
            ? query.not("archived_at", "is", null)
            : query.is("archived_at", null);
        const status = url.searchParams.get("status");
        if (status) {
          validateAdminUpdate(kind, { status });
          query = query.eq("status", status);
        }
        const category = url.searchParams.get("category");
        if (kind === "ideas" && category)
          query = query.eq("category", category);
        const q = (url.searchParams.get("q") || "")
          .replace(/[^\p{L}\p{N}@ ._-]/gu, "")
          .slice(0, 100);
        if (q)
          query = query.or(`title.ilike.%${q}%,submitter_label.ilike.%${q}%`);
        const result = await query
          .order("created_at", {
            ascending: url.searchParams.get("sort") === "oldest",
          })
          .range(page * 30, page * 30 + 29);
        if (result.error)
          throw new FeedbackError("The feedback box could not be loaded.", 503);
        return feedbackResponse({
          rows: result.data,
          count: result.count,
          page,
        });
      } catch (error) {
        return failure(error);
      }
    },
    async detail(request, kind, id) {
      try {
        const { client } = await authorize(true);
        if (!Object.hasOwn(TABLES, kind) || !UUID.test(id))
          throw new FeedbackError("Not found.", 404);
        const result = await client
          .from(TABLES[kind])
          .select("*")
          .eq("id", id)
          .maybeSingle();
        if (result.error)
          throw new FeedbackError("The report could not be loaded.", 503);
        if (!result.data) throw new FeedbackError("Not found.", 404);
        const row = result.data;
        let screenshotUrl = null;
        if (
          kind === "bugs" &&
          row.screenshot_path &&
          screenshotBelongsTo(row.screenshot_path, row.user_id, row.id)
        ) {
          const signed = await client.storage
            .from("feedback")
            .createSignedUrl(row.screenshot_path, 60);
          if (signed.error)
            throw new FeedbackError(
              "The private screenshot could not be loaded.",
              503,
            );
          screenshotUrl = signed.data.signedUrl;
        }
        return feedbackResponse({ row, screenshotUrl });
      } catch (error) {
        return failure(error);
      }
    },
    async update(request, kind, id) {
      try {
        originGuard(request);
        const { client } = await authorize(true);
        if (!Object.hasOwn(TABLES, kind) || !UUID.test(id))
          throw new FeedbackError("Not found.", 404);
        const body = await boundedBody(request, 20000);
        const update = validateAdminUpdate(kind, await body.json());
        const result = await client
          .from(TABLES[kind])
          .update(update)
          .eq("id", id)
          .select("id")
          .maybeSingle();
        if (result.error)
          throw new FeedbackError("Changes could not be saved.", 503);
        if (!result.data) throw new FeedbackError("Not found.", 404);
        return feedbackResponse({ ok: true });
      } catch (error) {
        return failure(error);
      }
    },
  };
}
