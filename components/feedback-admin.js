"use client";
import TesterAdmin from "@/components/tester-admin";
import CoverMaintenance from "@/components/cover-maintenance";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Archive, Bug, FlaskConical, HardDrive, Lightbulb, RefreshCw, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import Dropdown from "@/components/dropdown";

// Themed replacement for a labelled native <select>; container lets it open inside a modal dialog.
function AdminSelect({ label, value, options, onChange, container }) {
  return (
    <div className="feedback-admin-select">
      <span>{label}</span>
      <Dropdown value={value} label={label} options={options} onChange={onChange} portalContainer={container} />
    </div>
  );
}
import { BUG_STATUSES, IDEA_STATUSES, CATEGORIES } from "@/lib/feedback/model";

const date = (value) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
async function api(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? "This page is no longer available."
        : body.error || "Could not load feedback.",
    );
  return body;
}
export default function FeedbackAdmin() {
  const [accessLost, setAccessLost] = useState(false);
  const [kind, setKind] = useState("bugs");
  // Sidebar choice: a feedback box, the Testers page or Storage.
  const [section, setSection] = useState("feedback");
  const [counts, setCounts] = useState({ bugs: null, ideas: null });
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const request = useRef(0);
  const statuses = kind === "bugs" ? BUG_STATUSES : IDEA_STATUSES;
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(
      ["bugs", "ideas"].map(async (box) => {
        const data = await api(`/api/admin/feedback/${box}`, {
          signal: controller.signal,
        });
        return [box, data.count];
      }),
    )
      .then((values) => setCounts(Object.fromEntries(values)))
      .catch(() => {});
    return () => controller.abort();
  }, [revision]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        status,
        category,
        q: query,
        sort,
        archived: String(archived),
        page: String(page),
      });
      api(`/api/admin/feedback/${kind}?${params}`, {
        signal: controller.signal,
      })
        .then((data) => {
          setResult(data);
          setError("");
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setResult(null);
            setError(err.message);
          }
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, status, category, query, sort, archived, page, revision]);
  useEffect(() => {
    const client = createSupabaseBrowserClient();
    let currentUser = null;
    let disposed = false;
    const subscription = client?.auth.onAuthStateChange((event, session) => {
      if (
        event === "SIGNED_OUT" ||
        (currentUser && session?.user?.id !== currentUser)
      ) {
        setAccessLost(true);
        setSelected(null);
        setResult(null);
        setCounts({ bugs: null, ideas: null });
      }
      currentUser ||= session?.user?.id;
    });
    const recheck = () => {
      fetch("/api/admin/me", { cache: "no-store" })
        .then((response) => response.json())
        .then((data) => {
          if (!disposed && data.isAdmin !== true) setAccessLost(true);
        })
        .catch(() => {
          if (!disposed) setAccessLost(true);
        });
    };
    window.addEventListener("focus", recheck);
    return () => {
      disposed = true;
      subscription?.data.subscription.unsubscribe();
      window.removeEventListener("focus", recheck);
    };
  }, []);
  function changeFilter(setter, value) {
    setResult(null);
    setter(value);
    setPage(0);
  }
  function chooseBox(box) {
    setSection("feedback");
    if (box === kind) return;
    request.current++;
    setSelected(null);
    setLoadingDetail(false);
    setResult(null);
    setKind(box);
    setStatus("");
    setCategory("");
    setQuery("");
    setPage(0);
  }
  async function open(id) {
    const current = ++request.current;
    setLoadingDetail(true);
    setSelected(null);
    try {
      const data = await api(`/api/admin/feedback/${kind}/${id}`);
      if (current === request.current) setSelected({ ...data, kind });
    } catch (err) {
      if (current === request.current) setError(err.message);
    } finally {
      if (current === request.current) setLoadingDetail(false);
    }
  }
  if (accessLost)
    return (
      <main className="feedback-shell">
        <h1>This page could not be found.</h1>
        <a href="/">Back to your library</a>
      </main>
    );
  return (
    <main className="feedback-shell feedback-admin-shell">
      <a className="feedback-back" href="/">
        <ArrowLeft size={17} /> Back to your library
      </a>
      <header className="feedback-admin-heading">
        <div>
          <p className="feedback-eyebrow">OWNER ACCESS ONLY</p>
          <h1>Liquid Bookshelf Control Room</h1>
          <p className="feedback-intro">
            A little less chaos. A few more good ideas.
          </p>
        </div>
        <button
          type="button"
          className="ghost-button"
          onClick={() => setRevision((v) => v + 1)}
          aria-label="Refresh feedback"
        >
          <RefreshCw size={18} />
        </button>
      </header>
      <div className="admin-layout">
      <nav className="admin-nav" aria-label="Control Room">
        <div className="admin-nav-group">
          <p className="admin-nav-title">Feedback</p>
          <button type="button" aria-current={section === "feedback" && kind === "bugs" ? "page" : undefined} onClick={() => chooseBox("bugs")}>
            <Bug size={19} /> <span className="admin-nav-label">Bug Box</span> <span className="admin-nav-count">{counts.bugs ?? "—"}</span>
          </button>
          <button type="button" aria-current={section === "feedback" && kind === "ideas" ? "page" : undefined} onClick={() => chooseBox("ideas")}>
            <Lightbulb size={19} /> <span className="admin-nav-label">Idea Box</span> <span className="admin-nav-count">{counts.ideas ?? "—"}</span>
          </button>
        </div>
        <div className="admin-nav-group">
          <p className="admin-nav-title">People</p>
          <button type="button" aria-current={section === "testers" ? "page" : undefined} onClick={() => setSection("testers")}>
            <FlaskConical size={19} /> <span className="admin-nav-label">Testers</span>
          </button>
        </div>
        <div className="admin-nav-group">
          <p className="admin-nav-title">Maintenance</p>
          <button type="button" aria-current={section === "storage" ? "page" : undefined} onClick={() => setSection("storage")}>
            <HardDrive size={19} /> <span className="admin-nav-label">Storage</span>
          </button>
        </div>
      </nav>
      <div className="admin-content">
      {section === "testers" ? <TesterAdmin /> : section === "storage" ? <CoverMaintenance /> : (
      <section
        className="glass feedback-panel"
        id="feedback-box"
        aria-label={kind === "bugs" ? "Bug Box" : "Idea Box"}
      >
        <div className="feedback-filters">
          <label>
            Search
            <input
              value={query}
              onChange={(e) => changeFilter(setQuery, e.target.value)}
              placeholder="Title or submitter"
              maxLength={100}
            />
          </label>
          <AdminSelect label="Status" value={status} onChange={(value) => changeFilter(setStatus, value)}
            options={[{ value: "", label: "All statuses" }, ...Object.entries(statuses).map(([value, label]) => ({ value, label }))]} />
          {kind === "ideas" && (
            <AdminSelect label="Category" value={category} onChange={(value) => changeFilter(setCategory, value)}
              options={[{ value: "", label: "All categories" }, ...CATEGORIES.map((value) => ({ value, label: value }))]} />
          )}
          <AdminSelect label="Sort" value={sort} onChange={(value) => changeFilter(setSort, value)}
            options={[{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }]} />
          <AdminSelect label="View" value={String(archived)} onChange={(value) => changeFilter(setArchived, value === "true")}
            options={[{ value: "false", label: "Inbox" }, { value: "true", label: "Archive" }]} />
        </div>
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
        {loadingDetail && <p role="status">Opening report…</p>}
        {!result && !error && <p role="status">Opening the box…</p>}
        {result?.rows.length === 0 && (
          <div className="feedback-empty">
            <h2>
              {query || status
                ? "Nothing matches these filters."
                : "A quiet little box."}
            </h2>
            <p>
              {archived
                ? "Archived submissions will appear here."
                : "New submissions will land here."}
            </p>
          </div>
        )}
        <div className="feedback-cards">
          {result?.rows.map((row) => (
            <button
              type="button"
              key={row.id}
              className={`feedback-card ${kind}`}
              onClick={() => open(row.id)}
            >
              <span className="feedback-status">{statuses[row.status]}</span>
              <h2>{row.title}</h2>
              <span className="feedback-submitter">{row.submitter_label}</span>
              <span className="feedback-card-meta">
                {kind === "bugs"
                  ? `${row.device_info || "Unknown platform"} · ${row.browser_info || "Unknown browser"} · v${row.app_version || "?"}`
                  : row.category || "Uncategorized"}
              </span>
              <time dateTime={row.created_at}>{date(row.created_at)}</time>
            </button>
          ))}
        </div>
        {result && (
          <div className="feedback-pagination">
            <span>{result.count} matching submissions</span>
            <button
              className="ghost-button"
              disabled={page === 0}
              onClick={() => {
                setResult(null);
                setPage((v) => v - 1);
              }}
            >
              Previous
            </button>
            <button
              className="ghost-button"
              disabled={(page + 1) * 30 >= result.count}
              onClick={() => {
                setResult(null);
                setPage((v) => v + 1);
              }}
            >
              Next
            </button>
          </div>
        )}
      </section>
      )}
      </div>
      </div>
      {selected && (
        <FeedbackDetail
          key={selected.row.id}
          detail={selected}
          onClose={() => {
            request.current++;
            setSelected(null);
          }}
          onSaved={() => {
            setRevision((v) => v + 1);
            setSelected(null);
          }}
        />
      )}
    </main>
  );
}
function FeedbackDetail({ detail, onClose, onSaved }) {
  const { row, kind, screenshotUrl } = detail;
  const dialog = useRef(null);
  const busy = useRef(false);
  const [status, setStatus] = useState(row.status);
  const [notes, setNotes] = useState(row.admin_notes || "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  async function save(archive) {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError("");
    try {
      const update = { status, admin_notes: notes };
      if (typeof archive === "boolean") update.archived = archive;
      await api(`/api/admin/feedback/${kind}/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(update),
      });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }
  const statuses = kind === "bugs" ? BUG_STATUSES : IDEA_STATUSES;
  return (
    <dialog
      ref={dialog}
      className="feedback-dialog glass"
      onCancel={(event) => {
        event.preventDefault();
        if (!sending) onClose();
      }}
      aria-labelledby="feedback-detail-title"
    >
      {/* The app's own flat modal header (title, close), as in Add Book and Profile. */}
      <div className="modal-header editor-header">
        <h2 id="feedback-detail-title">{row.title}</h2>
        <button
          type="button"
          className="icon-button soft"
          aria-label="Close details"
          disabled={sending}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <dl className="feedback-detail-metadata">
        <dt>Submitted by</dt>
        <dd>{row.submitter_label}</dd>
        <dt>Submitted</dt>
        <dd>{date(row.created_at)}</dd>
        {kind === "bugs" ? (
          <>
            <dt>App</dt>
            <dd>v{row.app_version}</dd>
            <dt>Page</dt>
            <dd>{row.page_path}</dd>
            <dt>Device / browser</dt>
            <dd>
              {row.device_info} · {row.browser_info}
            </dd>
          </>
        ) : (
          <>
            <dt>Category</dt>
            <dd>{row.category || "Not specified"}</dd>
          </>
        )}
      </dl>
      {[
        ["Description", row.description],
        ["Expected behavior", row.expected_behavior],
        ["Reproduction steps", row.reproduction_steps],
        ["Why useful", row.benefit],
      ]
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <section key={label} className="feedback-detail-text">
            <h3>{label}</h3>
            <p>{value}</p>
          </section>
        ))}
      {screenshotUrl && (
        <section className="feedback-detail-text">
          <h3>Private screenshot</h3>
          {/* Signed URL expires after 60 seconds. Reopen details to renew. */}
          <img
            className="feedback-screenshot"
            src={screenshotUrl}
            alt="Screenshot attached by the submitter"
            referrerPolicy="no-referrer"
          />
          <p className="feedback-help">
            Reopen this report to refresh an expired image link.
          </p>
        </section>
      )}
      <details>
        <summary>Technical identifier</summary>
        <p>{row.user_id}</p>
      </details>
      <div className="feedback-form">
        <fieldset disabled={sending}>
          <AdminSelect label="Status" value={status} onChange={setStatus} container={() => dialog.current}
            options={Object.entries(statuses).map(([value, label]) => ({ value, label }))} />
          <label>
            Private admin notes
            <textarea
              rows={4}
              maxLength={6000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
          <p className="feedback-help">Only the owner can read these notes.</p>
          {error && (
            <p role="alert" className="feedback-error">
              {error}
            </p>
          )}
          <div className="feedback-detail-actions">
            <button className="primary-button" onClick={() => save()}>
              {sending ? "Saving…" : "Save changes"}
            </button>
            <button
              className="ghost-button"
              onClick={() =>
                row.archived_at ? save(false) : setArchiveConfirm(true)
              }
            >
              <Archive size={16} />
              {row.archived_at ? "Restore to inbox" : "Archive"}
            </button>
          </div>
          {archiveConfirm && (
            <div className="feedback-archive-confirm">
              <p>
                Move this submission to the archive? You can restore it later.
              </p>
              <button
                className="ghost-button"
                onClick={() => setArchiveConfirm(false)}
              >
                Cancel
              </button>
              <button className="primary-button" onClick={() => save(true)}>
                Confirm archive
              </button>
            </div>
          )}
        </fieldset>
      </div>
    </dialog>
  );
}
