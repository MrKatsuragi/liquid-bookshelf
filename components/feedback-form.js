"use client";
import { useEffect, useRef, useState } from "react";
import { Bug, Lightbulb, Send, X } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { validateFeedbackFields } from "@/lib/feedback/form-validation";
import { CATEGORIES, MAX_SCREENSHOT_BYTES } from "@/lib/feedback/model";

export default function FeedbackForm({ kind, onClose, onSuccess, dismissGuard }) {
  const bug = kind === "bugs";
  const busy = useRef(false);
  const requestId = useRef(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const dialog = useRef(null);
  const dirty = useRef(false);
  const closing = useRef(false);
  const closeTimer = useRef(null);
  const closeButton = useRef(null);
  const [discarding, setDiscarding] = useState(false);
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const element = dialog.current;
    element.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(closeTimer.current);
      if (element?.open) element.close();
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, []);
  function requestClose() {
    if (busy.current || closing.current) return;
    closing.current = true;
    if (dirty.current) {
      setDiscarding(true);
      closeTimer.current = window.setTimeout(() => { closing.current = false; }, 250);
    } else onClose();
  }
  function outside(event) {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) return;
    event.stopPropagation();
    if (event.type === "pointerdown") dismissGuard?.mark(event, requestClose);
    if (event.type === "click") { event.preventDefault(); requestClose(); }
  }
  function inputChanged(event) {
    dirty.current = true;
    const name = event.target.name;
    if (fieldErrors[name] && !validateFeedbackFields(new FormData(event.currentTarget), bug)[name])
      setFieldErrors((previous) => { const next = { ...previous }; delete next[name]; return next; });
  }
  async function submit(event) {
    event.preventDefault();
    if (busy.current) return;
    const validation = validateFeedbackFields(new FormData(event.currentTarget), bug);
    setFieldErrors(validation);
    if (Object.keys(validation).length) return;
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
        data.page_path = window.location.pathname;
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
          result.error || "Couldn’t send that right now. Please try again.",
        );
      onSuccess(bug ? "Bug captured 🐛 We'll try not to let it escape." : "Idea added to the box 💡");
    } catch (err) {
      setError(err.message || "Could not send. Please try again.");
    } finally {
      busy.current = false;
      setSending(false);
    }
  }
  const Icon = bug ? Bug : Lightbulb;
  return (
    <dialog ref={dialog} className="glass feedback-compose-dialog" aria-labelledby="feedback-form-title" onCancel={(event) => { event.preventDefault(); requestClose(); }} onPointerDown={outside} onClick={outside}>
      <section className="feedback-panel">
        <div className="feedback-dismiss-header"><button ref={closeButton} type="button" className="icon-button soft feedback-close" aria-label="Close feedback form" disabled={sending} onClick={requestClose}><X size={20} /></button>
        <p className="feedback-eyebrow">LIQUID BOOKSHELF · FEEDBACK</p></div>
        <header className="feedback-compose-heading">
          <div className="feedback-title-row">
            <div className={`feedback-emblem ${bug ? "bug-emblem" : "idea-emblem"}`}><Icon size={23} /></div>
            <h1 id="feedback-form-title">{bug ? "Report a Bug" : "Suggest Something"}</h1>
          </div>
          <p className="feedback-intro">{bug
            ? "Found something that should definitely not be doing that? Tell us before it develops a personality."
            : "Got an idea that would make Liquid Bookshelf better? Throw it into the idea box."}</p>
        </header>
        {discarding && <ConfirmDialog topLayer request={{
          title: bug ? "Discard this report?" : "Discard this idea?",
          message: "Your unsent changes will be lost.",
          confirmLabel: "Discard", cancelLabel: "Keep Writing", danger: true, onConfirm: onClose,
        }} onClose={() => setDiscarding(false)} />}
          <form noValidate onSubmit={submit} onInput={inputChanged} onChange={inputChanged} className="feedback-form">
            <fieldset disabled={sending}>
              <label>
                {bug ? "Title" : "Idea title"}
                <input
                  name="title" aria-invalid={Boolean(fieldErrors.title)} aria-describedby={fieldErrors.title ? "feedback-title-error" : undefined}
                  required
                  minLength={3}
                  maxLength={160}
                  placeholder={
                    bug
                      ? "The short version of the mystery"
                      : "What should we build next?"
                  }
                />
              {fieldErrors.title && <small className="feedback-field-error" id="feedback-title-error" role="alert">{fieldErrors.title}</small>}
                  </label>
              <label>
                {bug ? "What happened?" : "Tell us about it"}
                <textarea
                  name="description" aria-invalid={Boolean(fieldErrors.description)} aria-describedby={fieldErrors.description ? "feedback-description-error" : undefined}
                  required
                  minLength={10}
                  maxLength={6000}
                  rows={5}
                />
              {fieldErrors.description && <small className="feedback-field-error" id="feedback-description-error" role="alert">{fieldErrors.description}</small>}
                  </label>
              {bug ? (
                <>
                  <label>
                    What did you expect to happen? <small>Optional</small>
                    <textarea
                      name="expected_behavior" aria-invalid={Boolean(fieldErrors.expected_behavior)} aria-describedby={fieldErrors.expected_behavior ? "feedback-expected_behavior-error" : undefined}
                      maxLength={3000}
                      rows={3}
                    />
                  {fieldErrors.expected_behavior && <small className="feedback-field-error" id="feedback-expected_behavior-error" role="alert">{fieldErrors.expected_behavior}</small>}
                  </label>
                  <label>
                    How can I make it happen again? <small>Optional</small>
                    <textarea
                      name="reproduction_steps" aria-invalid={Boolean(fieldErrors.reproduction_steps)} aria-describedby={fieldErrors.reproduction_steps ? "feedback-reproduction_steps-error" : undefined}
                      maxLength={3000}
                      rows={3}
                      placeholder="1. Open… 2. Tap…"
                    />
                  {fieldErrors.reproduction_steps && <small className="feedback-field-error" id="feedback-reproduction_steps-error" role="alert">{fieldErrors.reproduction_steps}</small>}
                  </label>
                  <label>
                    Screenshot{" "}
                    <small>Optional · JPEG, PNG or WebP · up to 3 MB</small>
                    <input
                      type="file"
                      className="feedback-file-input"
                      name="screenshot" aria-invalid={Boolean(fieldErrors.screenshot)} aria-describedby={fieldErrors.screenshot ? "feedback-screenshot-error" : undefined}
                      accept="image/jpeg,image/png,image/webp"
                    />
                  {fieldErrors.screenshot && <small className="feedback-field-error" id="feedback-screenshot-error" role="alert">{fieldErrors.screenshot}</small>}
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
                    <textarea name="benefit" aria-invalid={Boolean(fieldErrors.benefit)} aria-describedby={fieldErrors.benefit ? "feedback-benefit-error" : undefined} maxLength={3000} rows={3} />
                  {fieldErrors.benefit && <small className="feedback-field-error" id="feedback-benefit-error" role="alert">{fieldErrors.benefit}</small>}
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
      </section>
    </dialog>
  );
}
