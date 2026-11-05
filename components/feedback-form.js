"use client";
import { BusyLabel } from "@/components/busy-dots";
import { useEffect, useRef, useState } from "react";
import { Bug, ImagePlus, Lightbulb, Send, X } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import Dropdown from "@/components/dropdown";
import { validateFeedbackFields } from "@/lib/feedback/form-validation";
import { CATEGORIES, MAX_SCREENSHOT_BYTES } from "@/lib/feedback/model";

function validationMessages(t) {
  return {
    bugTitleShort: t("feedbackErrorBugTitle"),
    ideaTitleShort: t("feedbackErrorIdeaTitle"),
    titleLong: t("feedbackErrorTitleLong"),
    descriptionShort: t("feedbackErrorDescriptionShort"),
    descriptionLong: t("feedbackErrorDescriptionLong"),
    detailLong: t("feedbackErrorDetailLong"),
    screenshotLarge: t("feedbackErrorScreenshot"),
  };
}

function FieldError({ name, errors }) {
  return errors[name] ? <small className="feedback-field-error" id={`feedback-${name}-error`} role="alert">{errors[name]}</small> : null;
}

const describedBy = (name, errors) => (errors[name] ? `feedback-${name}-error` : undefined);

export default function FeedbackForm({ kind, onClose, onSuccess, dismissGuard, t }) {
  const bug = kind === "bugs";
  const busy = useRef(false);
  const requestId = useRef(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [screenshotName, setScreenshotName] = useState("");
  const [category, setCategory] = useState("");
  const dialog = useRef(null);
  const screenshotInput = useRef(null);
  const dirty = useRef(false);
  const closing = useRef(false);
  const closeTimer = useRef(null);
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
    if (name === "screenshot") setScreenshotName(event.target.files?.[0]?.name || "");
    if (fieldErrors[name] && !validateFeedbackFields(new FormData(event.currentTarget), bug, validationMessages(t))[name])
      setFieldErrors((previous) => { const next = { ...previous }; delete next[name]; return next; });
  }
  function clearScreenshot() {
    if (screenshotInput.current) screenshotInput.current.value = "";
    setScreenshotName("");
    setFieldErrors((previous) => { const next = { ...previous }; delete next.screenshot; return next; });
  }
  async function submit(event) {
    event.preventDefault();
    if (busy.current) return;
    const validation = validateFeedbackFields(new FormData(event.currentTarget), bug, validationMessages(t));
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
        if (screenshot.size > MAX_SCREENSHOT_BYTES) throw new Error(t("feedbackErrorScreenshot"));
        body.set("screenshot", screenshot);
      }
      const response = await fetch(`/api/feedback/${kind}`, { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("feedbackSendFailed"));
      onSuccess(bug ? t("feedbackSentBug") : t("feedbackSentIdea"));
    } catch (err) {
      setError(err.message || t("feedbackSendFailed"));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }
  const Icon = bug ? Bug : Lightbulb;
  return (
    <dialog ref={dialog} className="glass feedback-compose-dialog" aria-labelledby="feedback-form-title" onCancel={(event) => { event.preventDefault(); requestClose(); }} onPointerDown={outside} onClick={outside}>
      {discarding && <ConfirmDialog topLayer request={{
        title: bug ? t("feedbackDiscardBug") : t("feedbackDiscardIdea"),
        message: t("feedbackDiscardMessage"),
        confirmLabel: t("feedbackDiscard"), cancelLabel: t("feedbackKeepWriting"), danger: true, onConfirm: onClose,
      }} onClose={() => setDiscarding(false)} />}
      <form noValidate onSubmit={submit} onInput={inputChanged} onChange={inputChanged} className="feedback-form">
        <header className="feedback-compose-header">
          <span className={`feedback-emblem ${bug ? "bug-emblem" : "idea-emblem"}`} aria-hidden="true"><Icon size={20} /></span>
          <div>
            <h2 id="feedback-form-title">{bug ? t("feedbackBugTitle") : t("feedbackIdeaTitle")}</h2>
            <p>{bug ? t("feedbackBugIntro") : t("feedbackIdeaIntro")}</p>
          </div>
          <button type="button" className="icon-button soft feedback-close" aria-label={t("feedbackClose")} disabled={sending} onClick={requestClose}><X size={18} /></button>
        </header>
        <fieldset className="feedback-fields" disabled={sending}>
          <label>
            {bug ? t("feedbackTitleLabel") : t("feedbackIdeaTitleLabel")}
            <input name="title" aria-invalid={Boolean(fieldErrors.title)} aria-describedby={describedBy("title", fieldErrors)} required minLength={3} maxLength={160}
              placeholder={bug ? t("feedbackBugTitlePlaceholder") : t("feedbackIdeaTitlePlaceholder")} />
            <FieldError name="title" errors={fieldErrors} />
          </label>
          <label>
            {bug ? t("feedbackWhatHappened") : t("feedbackTellUs")}
            <textarea name="description" aria-invalid={Boolean(fieldErrors.description)} aria-describedby={describedBy("description", fieldErrors)} required minLength={10} maxLength={6000} rows={4} />
            <FieldError name="description" errors={fieldErrors} />
          </label>
          {!bug && (
            <div className="feedback-select-field">
              <span className="feedback-attachment-label">{t("feedbackCategory")} <small>{t("feedbackOptional")}</small></span>
              <Dropdown className="feedback-category" value={category} label={t("feedbackCategory")} dismissGuard={dismissGuard} portalContainer={() => dialog.current}
                options={[{ value: "", label: t("feedbackChooseCategory") }, ...CATEGORIES.map((value) => ({ value, label: t(`feedbackCategory${value}`) }))]}
                onChange={(value) => { dirty.current = true; setCategory(value); }} />
              <input type="hidden" name="category" value={category} />
            </div>
          )}
          {bug ? (
              <>
                <label>
                  <span>{t("feedbackExpected")} <small>{t("feedbackOptional")}</small></span>
                  <textarea name="expected_behavior" aria-invalid={Boolean(fieldErrors.expected_behavior)} aria-describedby={describedBy("expected_behavior", fieldErrors)} maxLength={3000} rows={3} />
                  <FieldError name="expected_behavior" errors={fieldErrors} />
                </label>
                <label>
                  <span>{t("feedbackSteps")} <small>{t("feedbackOptional")}</small></span>
                  <textarea name="reproduction_steps" aria-invalid={Boolean(fieldErrors.reproduction_steps)} aria-describedby={describedBy("reproduction_steps", fieldErrors)} maxLength={3000} rows={3} placeholder={t("feedbackStepsPlaceholder")} />
                  <FieldError name="reproduction_steps" errors={fieldErrors} />
                </label>
                <div className="feedback-attachment">
                  <span className="feedback-attachment-label">{t("feedbackScreenshot")} <small>{t("feedbackOptional")}</small></span>
                  <label className="feedback-file-button">
                    <ImagePlus size={17} aria-hidden="true" />
                    <span>{screenshotName || t("feedbackAttach")}</span>
                    <input ref={screenshotInput} type="file" className="feedback-file-input" name="screenshot" aria-invalid={Boolean(fieldErrors.screenshot)} aria-describedby={describedBy("screenshot", fieldErrors)} accept="image/jpeg,image/png,image/webp" />
                  </label>
                  {screenshotName ? <button type="button" className="ghost-button feedback-file-remove" onClick={clearScreenshot}>{t("feedbackRemoveFile")}</button> : <small>{t("feedbackScreenshotHint")}</small>}
                  <FieldError name="screenshot" errors={fieldErrors} />
                </div>
              </>
            ) : (
              <label>
                <span>{t("feedbackBenefit")} <small>{t("feedbackOptional")}</small></span>
                <textarea name="benefit" aria-invalid={Boolean(fieldErrors.benefit)} aria-describedby={describedBy("benefit", fieldErrors)} maxLength={3000} rows={3} />
                <FieldError name="benefit" errors={fieldErrors} />
              </label>
            )}
          {bug && <p className="feedback-help">{t("feedbackPrivacy")}</p>}
        </fieldset>
        <footer className="feedback-actions">
          {error && <p className="feedback-error" role="alert">{error}</p>}
          <button type="button" className="ghost-button" disabled={sending} onClick={requestClose}>{t("cancel")}</button>
          <button className="primary-button feedback-submit" type="submit" disabled={sending}>
            <Send size={16} />
            <BusyLabel busy={sending} label={bug ? t("feedbackSendBug") : t("feedbackSendIdea")} busyLabel={t("feedbackSending")} />
          </button>
        </footer>
      </form>
    </dialog>
  );
}
