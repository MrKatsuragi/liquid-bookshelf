"use client";
import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";

// Owner page: which accounts have Tester tools, and turning them on or off by username.
export default function TesterAdmin() {
  const [testers, setTesters] = useState(null);
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(body) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/testers", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
      const value = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(value.error || "That didn’t work.");
      setTesters(value.testers || []);
      if (body) setMessage(body.enabled ? `Tester tools are on for ${body.username}. They see them after signing in again.` : `Tester tools are off for ${body.username}.`);
      return true;
    } catch (error) {
      setMessage(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    // Loads once when the owner page opens.
    void call();
  }, []);

  return (
    <section className="glass feedback-panel tester-admin" aria-labelledby="tester-admin-title">
      <h2 id="tester-admin-title"><FlaskConical size={19} /> Testers</h2>
      <p className="feedback-intro">
        A tester account gets Tester tools in its account menu: sample books, test friends,
        and a reset to a brand-new account. Those tools can delete every book in that account,
        so only use accounts made for testing.
      </p>
      <form
        className="tester-admin-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (username.trim() && (await call({ username: username.trim(), enabled: true }))) setUsername("");
        }}
      >
        <input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Username" aria-label="Username" autoComplete="off" />
        <button type="submit" className="primary-button" disabled={busy || !username.trim()}>Make tester</button>
      </form>
      {message && <p className="tester-admin-message" role="status">{message}</p>}
      {testers === null ? <p className="feedback-intro">Loading…</p> : testers.length === 0 ? <p className="feedback-intro">No tester accounts yet.</p> : (
        <ul className="tester-admin-list">
          {testers.map((tester) => (
            <li key={tester.username}>
              <span>{tester.username}</span>
              <button type="button" className="ghost-button" disabled={busy} onClick={() => call({ username: tester.username, enabled: false })}>Turn off</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
