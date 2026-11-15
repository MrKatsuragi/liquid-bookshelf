"use client";

import { useEffect, useState } from "react";
import { BookPlus, BookX, FlaskConical, HelpCircle, Inbox, RotateCcw, UserPlus, Users, X } from "lucide-react";
import { BusyLabel } from "@/components/busy-dots";

// Tester tools (account menu, tester accounts only; see lib/server/tester.js). Each button
// does one thing on the server, then only what it changed reloads (the library, or Friends
// and the Inbox). On the owner's own account the server runs in safe mode (sample books only).
const addAmounts = [10, 50, 100, 300];
const removeAmounts = [10, 50];
const relationKeys = {
  none: "testerNotFriends",
  pending: "testerSentRequest",
  friends: "testerFriendsLabel"
};

export default function TesterTools({
  onClose,
  onChanged,
  onReset,
  onReplayTutorial,
  t
}) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [custom, setCustom] = useState("25");
  const [confirmReset, setConfirmReset] = useState(false);
  // One part at a time, behind tabs: Library, Test friends, Tutorials, Start over.
  const [tab, setTab] = useState("library");
  async function request(body, key) {
    setBusy(key || "load");
    setMessage("");
    try {
      const response = await fetch("/api/tester", body ? {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      } : {
        cache: "no-store"
      });
      const value = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(value.error || t("errorGeneric"));
      setStatus(body ? value.status : value);
      return value;
    } catch (error) {
      setMessage(error.message);
      return null;
    } finally {
      setBusy("");
    }
  }
  async function act(body, key, describe, changed) {
    const value = await request(body, key);
    if (!value) return;
    setMessage(describe(value));
    // Not awaited: the buttons are free again while the app catches up.
    void onChanged?.(changed);
  }
  useEffect(() => {
    void request();
    const closeOnEscape = event => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
    // Loads once per opening (the empty dependency list is deliberate).
  }, []);
  const label = (key, text) => <BusyLabel busy={busy === key} label={text} />;
  const disabled = Boolean(busy);
  const customCount = Math.floor(Number(custom));
  const customValid = Number.isFinite(customCount) && customCount > 0;
  const friends = status?.friends || [];
  const friendRows = [1, 2, 3].map(slot => friends.find(friend => friend.slot === slot) || {
    slot,
    username: ["", "Mira", "Deniz", "Jonas"][slot],
    relation: "none",
    missing: true
  });
  return (<div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tester-tools-title" onPointerDown={onClose}>
      <section className="profile-modal tester-tools glass" onPointerDown={event => event.stopPropagation()}>
      <div className="modal-header editor-header">
        <h2 id="tester-tools-title"><FlaskConical size={18} /> {t("testerTools")}</h2>
        <button type="button" className="icon-button soft" onClick={onClose} title={t("close")} aria-label={t("close")}><X size={18} /></button>
      </div>
      <div className="tester-tools-body">
        <div className="tester-tools-tabs" role="tablist" aria-label={t("testerTools")}>
            {[["library", t("testerLibrary")], ["friends", t("testerTestFriends")], ...(onReplayTutorial ? [["tutorials", t("testerTutorials")]] : []), ["reset", t("testerStartOver")]].map(([id, name]) => (<button key={id} type="button" role="tab" id={`tester-tab-${id}`} aria-selected={tab === id} aria-controls={`tester-panel-${id}`} className={tab === id ? "filter-chip active" : "filter-chip"} onClick={() => {
            setTab(id);
            setConfirmReset(false);
          }}>{name}</button>))}
          </div>
        {message && <p className="tester-tools-message" role="status">{message}</p>}
        {tab === "library" && <section className="tester-tools-section" role="tabpanel" id="tester-panel-library" aria-labelledby="tester-tab-library">
          <h3><BookPlus size={16} /> {t("testerLibrary")}</h3>
          <p className="tester-tools-hint">{status ? t("testerBookCount", {
              count: status.books,
              max: status.maxBooks
            }) : t("testerLoading")} {t("testerSampleNote")}</p>
          {status?.safe && <p className="tester-tools-hint tester-tools-safe">{t("testerOwnerNote")}</p>}
          <div className="tester-tools-row">
              {addAmounts.map(count => (<button key={count} type="button" className="ghost-button" disabled={disabled} onClick={() => act({
              action: "add-books",
              count
            }, `add-${count}`, value => t("testerAdded", {
              count: value.added
            }), "library")}>{label(`add-${count}`, `+ ${count}`)}</button>))}
            </div>
          <div className="tester-tools-row">
            {removeAmounts.map(count => (<button key={count} type="button" className="ghost-button" disabled={disabled} onClick={() => act({
              action: "remove-books",
              count
            }, `remove-${count}`, value => t("testerRemoved", {
              count: value.removed
            }), "library")}>{label(`remove-${count}`, `− ${count}`)}</button>))}
            <button type="button" className="ghost-button danger" disabled={disabled || !status?.books} onClick={() => act({
              action: "remove-books",
              count: "all"
            }, "remove-all", value => t("testerRemovedAll", {
              count: value.removed
            }), "library")}><BookX size={15} /> {label("remove-all", t("testerRemoveAll"))}</button>
          </div>
          <div className="tester-tools-row tester-tools-custom">
            <input type="number" inputMode="numeric" min="1" max="300" value={custom} onChange={event => setCustom(event.target.value)} aria-label={t("testerNumberOfBooks")} />
            <button type="button" className="ghost-button" disabled={disabled || !customValid} onClick={() => act({
              action: "add-books",
              count: customCount
            }, "add-custom", value => t("testerAdded", {
              count: value.added
            }), "library")}>{label("add-custom", t("testerAdd"))}</button>
            <button type="button" className="ghost-button" disabled={disabled || !customValid} onClick={() => act({
              action: "remove-books",
              count: customCount
            }, "remove-custom", value => t("testerRemoved", {
              count: value.removed
            }), "library")}>{label("remove-custom", t("testerRemove"))}</button>
          </div>
        </section>}
        {tab === "friends" && <section className="tester-tools-section" role="tabpanel" id="tester-panel-friends" aria-labelledby="tester-tab-friends">
          <h3><Users size={16} /> {t("testerTestFriends")}</h3>
          <p className="tester-tools-hint">{t("testerFriendsHint")}</p>
          <ul className="tester-tools-friends">
              {friendRows.map(friend => (<li key={friend.slot}>
              <span className="tester-tools-friend">
                <strong>{friend.missing ? friend.username : friend.username.split("_")[0]}</strong>
                <small>{t(relationKeys[friend.relation])}</small>
              </span>
              <span className="tester-tools-row">
                <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({
                  action: "friend-request",
                  slot: friend.slot
                }, `request-${friend.slot}`, () => t("testerRequestSent"), "social")}><UserPlus size={15} /> {label(`request-${friend.slot}`, t("testerRequest"))}</button>
                <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({
                  action: "share-books",
                  slot: friend.slot,
                  count: 1
                }, `share1-${friend.slot}`, () => t("testerShared1"), "social")}><Inbox size={15} /> {label(`share1-${friend.slot}`, t("testerShare1"))}</button>
                <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({
                  action: "share-books",
                  slot: friend.slot,
                  count: 4
                }, `share4-${friend.slot}`, () => t("testerShared4"), "social")}>{label(`share4-${friend.slot}`, t("testerShare4"))}</button>
              </span>
            </li>))}
            </ul>
          <div className="tester-tools-row">
            <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({
              action: "make-friends"
            }, "friends", () => t("testerMadeFriends"), "social")}>{label("friends", t("testerMakeFriends"))}</button>
            <button type="button" className="ghost-button" disabled={disabled} onClick={() => act({
              action: "clear-friends"
            }, "clear", () => t("testerFriendsCleared"), "social")}>{label("clear", t("testerClearFriends"))}</button>
          </div>
        </section>}
        {onReplayTutorial && tab === "tutorials" && (<section className="tester-tools-section" role="tabpanel" id="tester-panel-tutorials" aria-labelledby="tester-tab-tutorials">
          <h3><HelpCircle size={16} /> {t("testerTutorials")}</h3>
          <p className="tester-tools-hint">{t("testerTutorialsHint")}</p>
          <div className="tester-tools-row"><button type="button" className="ghost-button" disabled={disabled} onClick={onReplayTutorial}>{t("replayTutorial")}</button></div>
        </section>)}
        {tab === "reset" && <section className="tester-tools-section" role="tabpanel" id="tester-panel-reset" aria-labelledby="tester-tab-reset">
          <h3><RotateCcw size={16} /> {t("testerStartOver")}</h3>
          <p className="tester-tools-hint">{t(status?.safe ? "testerOwnerStartOverHint" : "testerStartOverHint")}</p>
          {confirmReset ? (<div className="tester-tools-row">
            <button type="button" className="ghost-button danger" disabled={disabled} onClick={async () => {
              const value = await request({
                action: "reset"
              }, "reset");
              if (value) await onReset?.();
            }}>{label("reset", t("testerResetYes"))}</button>
            <button type="button" className="ghost-button" disabled={disabled} onClick={() => setConfirmReset(false)}>{t("cancel")}</button>
          </div>) : (<div className="tester-tools-row"><button type="button" className="ghost-button danger" disabled={disabled} onClick={() => setConfirmReset(true)}>{t("testerResetNew")}</button></div>)}
        </section>}
      </div>
    </section>
    </div>);
}
