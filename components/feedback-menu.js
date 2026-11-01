"use client";
import { useEffect, useState } from "react";
import { Bug, Lightbulb, Shield, ChevronRight } from "lucide-react";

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
export default function FeedbackMenu({ isAdmin = false, onOpenFeedback }) {
  return (
    <div className="account-menu-section feedback-menu">
      <small className="feedback-section-label">Feedback</small>
      <button type="button" className="account-menu-row" role="menuitem" onClick={() => onOpenFeedback("bugs")}>
        <span>
          <Bug size={16} /> Report a Bug
        </span>
        <ChevronRight size={15} />
      </button>
      <button type="button" className="account-menu-row" role="menuitem" onClick={() => onOpenFeedback("ideas")}>
        <span>
          <Lightbulb size={16} /> Suggest Something
        </span>
        <ChevronRight size={15} />
      </button>
      {isAdmin === true && (
        <a className="account-menu-row" role="menuitem" href="/admin/feedback">
          <span>
            <Shield size={16} /> Admin Page
          </span>
          <ChevronRight size={15} />
        </a>
      )}
    </div>
  );
}
