"use client";
import { useRef, useState } from "react";
import { ArrowLeft, Bug, Lightbulb, Send } from "lucide-react";
import { CATEGORIES, MAX_SCREENSHOT_BYTES } from "@/lib/feedback/model";

export default function FeedbackForm({ kind }) {
  const bug = kind === "bugs";
  const busy = useRef(false);
  const requestId = useRef(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError("");
    try {
      requestId.current ||= crypto.randomUUID();
      const values = new FormData(event.currentTarget);
      const data = {
        request_id: requestId.current,
        title: values.get("title"),
        description: values.get("description"),
      };
      if (bug) {
        data.expected_behavior = values.get("expected_behavior");
        data.reproduction_steps = values.get("reproduction_steps");
        data.page_path = "/";
      } else {
        data.benefit = values.get("benefit");
        data.category = values.get("category");
      }
      const body = new FormData();
      body.set("data", JSON.stringify(data));
      const screenshot = values.get("screenshot");
      if (screenshot?.size) {
        if (screenshot.size > MAX_SCREENSHOT_BYTES)
          throw new Error("Choose a screenshot up to 3 MB.");
        body.set("screenshot", screenshot);
      }
      const response = await fetch(`/api/feedback/${kind}`, {
        method: "POST",
        body,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "Something went wrong. Please try again.",
        );
      setSuccess(true);
    } catch (err) {
      setError(err.message || "Could not send. Please try again.");
    } finally {
      busy.current = false;
      setSending(false);
    }
  }
  const Icon = bug ? Bug : Lightbulb;
  return (
    <main className="feedback-shell feedback-form-shell">
      <a className="feedback-back" href="/">
        <ArrowLeft size={17} /> Back to your library
      </a>
      <section className="glass feedback-panel">
        <div
          className={`feedback-emblem ${bug ? "bug-emblem" : "idea-emblem"}`}
        >
          <Icon size={25} />
        </div>
        <p className="feedback-eyebrow">LIQUID BOOKSHELF · FEEDBACK</p>
        <h1>{bug ? "Report a Bug" : "Suggest Something"}</h1>
        <p className="feedback-intro">
          {bug
            ? "Found something that should definitely not be doing that? Tell us before it develops a personality."
            : "Got an idea that would make Liquid Bookshelf better? Throw it into the idea box."}
        </p>
        {success ? (
          <div className="feedback-success" role="status">
            <h2>{bug ? "Bug captured 🐛" : "Idea added to the box 💡"}</h2>
            <p>
              {bug
                ? "We’ll try not to let it escape."
                : "Thanks for helping the library grow."}
            </p>
            <a className="primary-button feedback-link-button" href="/">
              Back to your library
            </a>
          </div>
        ) : (
          <form onSubmit={submit} className="feedback-form">
            <fieldset disabled={sending}>
              <label>
                {bug ? "Title" : "Idea title"}
                <input
                  name="title"
                  required
                  minLength={3}
                  maxLength={160}
                  placeholder={
                    bug
                      ? "The short version of the mystery"
                      : "What should we build next?"
                  }
                />
              </label>
              <label>
                {bug ? "What happened?" : "Tell us about it"}
                <textarea
                  name="description"
                  required
                  minLength={10}
                  maxLength={6000}
                  rows={5}
                />
              </label>
              {bug ? (
                <>
                  <label>
                    What did you expect to happen? <small>Optional</small>
                    <textarea
                      name="expected_behavior"
                      maxLength={3000}
                      rows={3}
                    />
                  </label>
                  <label>
                    How can I make it happen again? <small>Optional</small>
                    <textarea
                      name="reproduction_steps"
                      maxLength={3000}
                      rows={3}
                      placeholder="1. Open… 2. Tap…"
                    />
                  </label>
                  <label>
                    Screenshot{" "}
                    <small>Optional · JPEG, PNG or WebP · up to 3 MB</small>
                    <input
                      type="file"
                      name="screenshot"
                      accept="image/jpeg,image/png,image/webp"
                    />
                  </label>
                  <p className="feedback-help">
                    Only you choose what to attach. Please crop out passwords
                    and sensitive information. Images stay private; image
                    metadata is removed.
                  </p>
                  <p className="feedback-help">
                    We include the app version, library page path, browser
                    family/version, platform and submission time. We do not
                    attach cookies, tokens, location or browsing history.
                  </p>
                </>
              ) : (
                <>
                  <label>
                    Why would this be useful? <small>Optional</small>
                    <textarea name="benefit" maxLength={3000} rows={3} />
                  </label>
                  <label>
                    Category <small>Optional</small>
                    <select name="category" defaultValue="">
                      <option value="">Choose a category</option>
                      {CATEGORIES.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {error && (
                <p className="feedback-error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="primary-button feedback-submit"
                type="submit"
                disabled={sending}
              >
                <Send size={17} />
                {sending
                  ? "Sending…"
                  : bug
                    ? "Capture this bug"
                    : "Add to the idea box"}
              </button>
            </fieldset>
          </form>
        )}
      </section>
    </main>
  );
}
