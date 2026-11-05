"use client";
import { useEffect, useState } from "react";
import { BookPlus, BookX, FlaskConical, Inbox, RotateCcw, UserPlus, Users, X } from "lucide-react";
import { BusyLabel } from "@/components/busy-dots";

// Tester tools (account menu, tester accounts only; see lib/server/tester.js). Each button
// does one thing on the server, then the library and Friends reload so the result shows.
const addAmounts = [10, 50, 100, 300];
const removeAmounts = [10, 50];
const relationLabels = { none: "Not friends", pending: "Sent you a request", friends: "Friends" };

export default function TesterTools({ onClose, onChanged, onReset }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [custom, setCustom] = useState("25");
  const [confirmReset, setConfirmReset] = useState(false);

  async function request(body, key) {
    setBusy(key || "load");
    setMessage("");
    try {
      const response = await fetch("/api/tester", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
      const value = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(value.error || "That didn’t work. Try again.");
      setStatus(body ? value.status : value);
      return value;
    } catch (error) {
      setMessage(error.message);
      return null;
    } finally {
      setBusy("");
    }
  }

  async function act(body, key, describe) {
    const value = await request(body, key);
    if (!value) return;
    setMessage(describe(value));
    await onChanged?.();
  }

  useEffect(() => {
    void request();
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
    // Loads once per opening (the empty dependency list is deliberate).
  }, []);

  const label = (key, text) => <BusyLabel busy={busy === key} label={text} />;
  const disabled = Boolean(busy);
  const customCount = Math.floor(Number(custom));
  const customValid = Number.isFinite(customCount) && customCount > 0;
  const friends = status?.friends || [];
  const friendRows = [1, 2, 3].map((slot) => friends.find((friend) => friend.slot === slot) || { slot, username: ["", "Mira", "Deniz", "Jonas"][slot], relation: "none", missing: true });

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tester-tools-title" onPointerDown={onClose}>
      <section className="profile-modal tester-tools glass" onPointerDown={(event) => event.stopPropagation()}>
        <div className="modal-header editor-header">
          <h2 id="tester-tools-title"><FlaskConical size={18} /> Tester tools</h2>
          <button type="button" className="icon-button soft" onClick={onClose} title="Close" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="tester-tools-body">
          {message && <p className="tester-tools-message" role="status">{message}</p>}

          <section className="tester-tools-section">
            <h3><BookPlus size={16} /> Library</h3>
            <p className="tester-tools-hint">{status ? `${status.books} of up to ${status.maxBooks} books.` : "Loading…"} Sample books have real covers, Turkish, German, manga and comics, some read, lent or borrowed, and a few tags.</p>
            <div className="tester-tools-row">
              {addAmounts.map((count) => (
                <button key={count} type="button" className="ghost-button" disabled={disabled} onClick={() => act({ action: "add-books", count }, `add-${count}`, (value) => `Added ${value.added} books.`)}>{label(`add-${count}`, `+ ${count}`)}</button>
              ))}
            </div>
            <div className="tester-tools-row">
              {removeAmounts.map((count) => (
                <button key={count} type="button" className="ghost-button" disabled={disabled} onClick={() => act({ action: "remove-books", count }, `remove-${count}`, (value) => `Removed ${value.removed} books.`)}>{label(`remove-${count}`, `− ${count}`)}</button>
              ))}
              <button type="button" className="ghost-button danger" disabled={disabled || !status?.books} onClick={() => act({ action: "remove-books", count: "all" }, "remove-all", (value) => `Removed all ${value.removed} books. This is the empty library.`)}><BookX size={15} /> {label("remove-all", "Remove all")}</button>
            </div>
            <div className="tester-tools-row tester-tools-custom">
              <input type="number" inputMode="numeric" min="1" max="300" value={custom} onChange={(event) => setCustom(event.target.value)} aria-label="Number of books" />
              <button type="button" className="ghost-button" disabled={disabled || !customValid} onClick={() => act({ action: "add-books", count: customCount }, "add-custom", (value) => `Added ${value.added} books.`)}>{label("add-custom", "Add")}</button>
              <button type="button" className="ghost-button" disabled={disabled || !customValid} onClick={() => act({ action: "remove-books", count: customCount }, "remove-custom", (value) => `Removed ${value.removed} books.`)}>{label("remove-custom", "Remove")}</button>
            </div>
          </section>

          <section className="tester-tools-section">
            <h3><Users size={16} /> Test friends</h3>
            <p className="tester-tools-hint">Three made-up readers with their own libraries. They can send you a friend request or share books, which arrive in Friends and Inbox like real ones.</p>
            <ul className="tester-tools-friends">
              {friendRows.map((friend) => (
                <li key={friend.slot}>
                  <span className="tester-tools-friend"><strong>{friend.missing ? friend.username : friend.username.split("_")[0]}</strong><small>{relationLabels[friend.relation]}</small></span>
                  <span className="tester-tools-row">
                    <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({ action: "friend-request", slot: friend.slot }, `request-${friend.slot}`, () => "Friend request sent. Open Inbox or Friends to answer it.")}><UserPlus size={15} /> {label(`request-${friend.slot}`, "Request")}</button>
                    <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({ action: "share-books", slot: friend.slot, count: 1 }, `share1-${friend.slot}`, () => "1 book shared. Look in Inbox.")}><Inbox size={15} /> {label(`share1-${friend.slot}`, "Share 1")}</button>
                    <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({ action: "share-books", slot: friend.slot, count: 4 }, `share4-${friend.slot}`, () => "4 books shared. Look in Inbox.")}>{label(`share4-${friend.slot}`, "Share 4")}</button>
                  </span>
                </li>
              ))}
            </ul>
            <div className="tester-tools-row">
              <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({ action: "make-friends" }, "friends", () => "All three are your friends now, with their libraries open to you.")}>{label("friends", "Make all three friends")}</button>
              <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({ action: "clear-friends" }, "clear", () => "Test friends, requests and shared books are cleared.")}>{label("clear", "Clear friends and shares")}</button>
            </div>
          </section>

          <section className="tester-tools-section">
            <h3><RotateCcw size={16} /> Start over</h3>
            <p className="tester-tools-hint">Back to a brand-new account: no books, no friends, every tutorial, the getting-started list and the Terms prompt again.</p>
            {confirmReset ? (
              <div className="tester-tools-row">
                <button type="button" className="ghost-button danger" disabled={disabled} onClick={async () => { const value = await request({ action: "reset" }, "reset"); if (value) await onReset?.(); }}>{label("reset", "Yes, reset everything")}</button>
                <button type="button" className="ghost-button" disabled={disabled} onClick={() => setConfirmReset(false)}>Cancel</button>
              </div>
            ) : (
              <div className="tester-tools-row"><button type="button" className="ghost-button danger" disabled={disabled} onClick={() => setConfirmReset(true)}>Reset to a new account</button></div>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
