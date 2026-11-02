"use client";
import { useEffect, useState } from "react";
import { AppWindow, ArrowUpRight, Bug, Lightbulb, Shield } from "lucide-react";

export function useFeedbackAdmin(userId, enabled = true) {
  const [verified, setVerified] = useState(null);
  useEffect(() => {
    if (!userId) return;
    if (!enabled || verified === userId) return;
    const controller = new AbortController();
    fetch("/api/admin/me", { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : { isAdmin: false }))
      .then((data) => {
        if (!controller.signal.aborted)
          setVerified(data.isAdmin === true ? userId : null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [userId, enabled, verified]);
  // Bind the boolean to the current identity to prevent a flash on account switch.
  return Boolean(userId && verified === userId);
}

// These rows open a separate window (or page), not a deeper level of this menu, so they
// end in an open-window icon and an ellipsis instead of the submenu chevron.
export default function FeedbackMenu({ isAdmin = false, onOpenFeedback, t }) {
  return (
    <div className="account-menu-section feedback-menu">
      <small className="feedback-section-label">{t("feedbackMenuLabel")}</small>
      <button type="button" className="account-menu-row" role="menuitem" aria-haspopup="dialog" onClick={() => onOpenFeedback("bugs")}>
        <span>
          <Bug size={16} /> {t("feedbackMenuBug")}
        </span>
        <AppWindow size={15} aria-hidden="true" className="menu-row-opens" />
      </button>
      <button type="button" className="account-menu-row" role="menuitem" aria-haspopup="dialog" onClick={() => onOpenFeedback("ideas")}>
        <span>
          <Lightbulb size={16} /> {t("feedbackMenuIdea")}
        </span>
        <AppWindow size={15} aria-hidden="true" className="menu-row-opens" />
      </button>
      {isAdmin === true && (
        <a className="account-menu-row" role="menuitem" href="/admin/feedback">
          <span>
            <Shield size={16} /> {t("feedbackMenuAdmin")}
          </span>
          <ArrowUpRight size={15} aria-hidden="true" className="menu-row-opens" />
        </a>
      )}
    </div>
  );
}
