"use client";
import { useEffect, useState } from "react";
import { HardDrive } from "lucide-react";
import { BusyLabel } from "@/components/busy-dots";

// Owner page: shrink the early, oversized PNG covers (see lib/server/cover-maintenance.js).
const mb = (bytes) => `${((bytes || 0) / 1048576).toFixed(1)} MB`;
const kb = (bytes) => `${Math.round((bytes || 0) / 1024)} KB`;

export default function CoverMaintenance() {
  const [summary, setSummary] = useState(null);
  const [samples, setSamples] = useState(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  async function call(body, key) {
    setBusy(key || "load");
    setMessage("");
    try {
      const response = await fetch("/api/admin/covers", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
      const value = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(value.error || "That didn’t work.");
      setSummary(value);
      return value;
    } catch (error) {
      setMessage(error.message);
      return null;
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    // Loads once when the Storage page opens.
    void call();
  }, []);

  const disabled = Boolean(busy);
  return (
    <section className="glass feedback-panel tester-admin" aria-labelledby="cover-maintenance-title">
      <h2 id="cover-maintenance-title"><HardDrive size={19} /> Storage</h2>
      <p className="feedback-intro">
        Early covers were saved as large PNG files. Converting them gives each one the small WebP
        that new uploads already get, so covers load faster and use less of the free Storage and
        download allowance. Each book keeps its original until you remove the originals at the end.
      </p>
      {message && <p className="tester-admin-message" role="status">{message}</p>}
      {!summary ? <p className="feedback-intro">Loading…</p> : (
        <dl className="feedback-detail-metadata cover-maintenance-facts">
          <dt>Stored covers</dt><dd>{summary.totalFiles} files · {mb(summary.totalBytes)}</dd>
          <dt>Still to convert</dt><dd>{summary.toConvert} · {mb(summary.toConvertBytes)}</dd>
          <dt>Originals to remove</dt><dd>{summary.originalsToRemove} · {mb(summary.originalsToRemoveBytes)}</dd>
        </dl>
      )}
      {samples && (
        <p className="feedback-intro">
          Sample: {samples.map((item) => `${kb(item.before)} → ${kb(item.after)}`).join(", ")}
        </p>
      )}
      <div className="tester-admin-form">
        <button type="button" className="ghost-button" disabled={disabled || !summary?.toConvert} onClick={async () => { const value = await call({ action: "sample" }, "sample"); if (value) setSamples(value.samples); }}>
          <BusyLabel busy={busy === "sample"} label="Check 3 samples" />
        </button>
        <button type="button" className="primary-button" disabled={disabled || !summary?.toConvert} onClick={async () => {
          const value = await call({ action: "convert" }, "convert");
          if (value) setMessage(`Converted ${value.converted}${value.kept ? `, kept ${value.kept} already small` : ""}${value.failed ? `, ${value.failed} failed (they keep their original)` : ""}. Saved ${mb(value.saved)}.`);
        }}>
          <BusyLabel busy={busy === "convert"} label="Convert next batch" />
        </button>
      </div>
      {summary && summary.originalsToRemove > 0 && (
        confirmRemove ? (
          <div className="tester-admin-form">
            <p className="feedback-intro">Look through your library first. Delete {summary.originalsToRemove} original files for good?</p>
            <button type="button" className="ghost-button danger" disabled={disabled} onClick={async () => { const value = await call({ action: "remove" }, "remove"); setConfirmRemove(false); if (value) setMessage(`Removed ${value.removed} original files.`); }}>
              <BusyLabel busy={busy === "remove"} label="Delete originals" />
            </button>
            <button type="button" className="ghost-button" disabled={disabled} onClick={() => setConfirmRemove(false)}>Cancel</button>
          </div>
        ) : (
          <div className="tester-admin-form">
            <button type="button" className="ghost-button danger" disabled={disabled} onClick={() => setConfirmRemove(true)}>Remove originals…</button>
          </div>
        )
      )}
    </section>
  );
}
