import AppIcon from "./AppIcon";
import DeleteConfirm, { HistoryActions } from "./DeleteConfirm";
import React, { useState } from "react";
import { createPortal } from "react-dom";
import "./ResearchTools.css";
import { useNavigate } from "react-router-dom";

const KEY = "proofline.history.v1";
function readHistory() {
  const data = JSON.parse(localStorage.getItem(KEY) || "[]");
  if (!Array.isArray(data)) throw Error();
  return data.filter(r => r?.question && r.local_report && Array.isArray(r.web_results));
}

export function useHistoryStore() {
  const [entries, setEntries] = useState(() => {
    try { return readHistory(); } catch { return []; }
  });
  const [notice, setNotice] = useState("");
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(KEY + ".off") !== "yes"; } catch { return false; }
  });
  function toggle(value) {
    setEnabled(value);
    try { localStorage.setItem(KEY + ".off", value ? "no" : "yes"); }
    catch { setNotice("Could not save your preference."); }
  }
  function save(rows) {
    try {
      localStorage.setItem(KEY, JSON.stringify(rows));
      setEntries(rows);
      setNotice("");
    } catch { setNotice("History could not be saved. Free browser storage or delete old reports."); }
  }
  function record(data) {
    const row = {...data, reportTime: new Date().toISOString()};
    if (enabled) {
      try { save([row, ...readHistory()].slice(0, 15)); }
      catch { setNotice("Browser history is unavailable."); }
    }
    return row;
  }
  return { entries, notice, enabled, toggle, save, record };
}

export function AwayHistory() {
  const store = useHistoryStore();
  const navigate = useNavigate();
  return <History store={store} disabled={false}
    restore={row => navigate("/research", { state: { reportTime: row.reportTime } })} />;
}

const PAGE_SIZE = 8;

function HistoryLoading() {
  return <AppIcon name="loading" className="pl-spin" size={20} />;
}

export function History({ store, restore, disabled }) {
  const [pending, setPending] = useState(null);
  const dialog = React.useRef(null);
  const filterInput = React.useRef(null);
  const [slot, setSlot] = useState(null);
  React.useEffect(() => { setSlot(document.getElementById("history-slot")); }, []);
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [quacking, setQuacking] = useState(false);
  const timer = React.useRef(null);
  const focusNext = React.useRef(null);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  function resetList(value) {
    clearTimeout(timer.current);
    timer.current = null;
    focusNext.current = null;
    setQuacking(false);
    setLimit(PAGE_SIZE);
    setFilter(value);
    if (dialog.current) dialog.current.scrollTop = 0;
  }

  function openHistory() {
    resetList("");
    dialog.current.showModal();
    filterInput.current.focus();
  }

  function loadMore() {
    if (timer.current !== null) return;
    setQuacking(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      focusNext.current = limit;
      setLimit(n => n + PAGE_SIZE);
      setQuacking(false);
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180);
  }

  React.useLayoutEffect(() => {
    if (focusNext.current === null) return;
    const next = dialog.current?.querySelectorAll(".pl-row")[focusNext.current];
    focusNext.current = null;
    next?.querySelector("button")?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: "nearest" });
  }, [limit]);

  const rows = store.entries.filter(row => row.question.toLowerCase().includes(filter.trim().toLowerCase()));
  if (!slot) return null;
  return createPortal(<>
    <button type="button" className="pl-history-button" aria-haspopup="dialog"
      aria-label="Research history" title="Research history"
      onClick={openHistory}>
      <AppIcon name="history" size={20} />
      <span>Research history</span>
    </button>
    <dialog ref={dialog} aria-labelledby="pl-history-title" className="pl-history"
      onClose={() => resetList("")} onClick={e => {
        if (e.target === e.currentTarget) dialog.current.close();
      }}>
      <div className="pl-history-inner">
      <div className="pl-history-heading">
        <h2 id="pl-history-title"><AppIcon name="history" size={22} /> Research history ({store.entries.length})</h2>
        <button type="button" aria-label="Close research history" onClick={() => dialog.current.close()}><AppIcon name="close" size={20} /></button>
      </div>
    <label><input type="checkbox" disabled={disabled} checked={store.enabled}
      onChange={e => store.toggle(e.target.checked)} /> Keep the last 15 reports in this browser</label>
    {store.notice && <p role="alert">{store.notice}</p>}
      <p>Removing a report keeps its saved sources.</p>
      <div className="pl-tools">
        <input ref={filterInput} type="search" aria-label="Search history" placeholder="Find a question" value={filter}
          onChange={e => resetList(e.target.value)} />
        <button type="button" className="pl-clear-all"
          title="Clear all research history" aria-label="Clear all research history"
          disabled={disabled || !store.entries.length}
          onClick={() => setPending({ all: true })}>
          <AppIcon name="trash" size={22} />
        </button>
      </div>
      {!rows.length && <p>No matching reports.</p>}
      {rows.slice(0, limit).map(row => <div className="pl-row" key={row.reportTime}>
        <button disabled={disabled} onClick={() => { dialog.current.close(); restore(row); }}>
          <span title={row.question}>{row.question}</span>
          <small title={new Date(row.reportTime).toLocaleString("en-US")}>
            {new Date(row.reportTime).toLocaleString("en-US", {
              month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
            })}
          </small>
        </button>
        <HistoryActions question={row.question} disabled={disabled}
          onDelete={() => setPending({ row })} />
      </div>)}
      {rows.length > limit && <button type="button" className="pl-more-reports"
        onClick={loadMore} disabled={quacking || disabled}
        aria-label={quacking ? "Loading more reports" : "Load more reports"}>
        {quacking ? <HistoryLoading /> : <>Load more
          <AppIcon name="down" size={16} /></>}
      </button>}
      {rows.length > PAGE_SIZE && <div className="pl-history-count" role="status">
        {quacking ? "Loading older reports…" : "Showing " + Math.min(limit, rows.length) + " of " + rows.length}
      </div>}
      </div>
    </dialog>
    {pending && <DeleteConfirm
      title={pending.all ? "Clear research history?" : "Delete this report?"}
      item={pending.all ? "All reports in this browser" : pending.row.question}
      description="This cannot be undone. Your saved sources will stay in the library."
      action={pending.all ? "Clear history" : "Delete"}
      onCancel={() => setPending(null)}
      onConfirm={() => {
        if (pending.all) resetList("");
        store.save(pending.all ? [] : store.entries.filter(r => r.reportTime !== pending.row.reportTime));
        setPending(null);
        requestAnimationFrame(() => filterInput.current?.focus());
      }}
    />}
  </>, slot);
}

export function Report({ data }) {
  const report = data.local_report;
  const ai = data.ai_answer;
  const warnings = [...new Set([...(report.warnings || []), ...(data.warnings || []),
    data.web_error, ...(data.extraction_errors || []).map(e => e.error)].filter(Boolean))];
  return <>
    <div className="pl-tools">
      <small>Report from {new Date(data.reportTime).toLocaleString("en-US")}</small>
      <button onClick={() => window.print()}><AppIcon name="print" /> Print / save as PDF</button>
    </div>
    {createPortal(<article className="pl-print">
      <header>PROOFLINE · RESEARCH REPORT</header>
      <h1>{data.question}</h1>
      <p>Researched {new Date(data.reportTime).toLocaleString("en-US")} · Exported {new Date().toLocaleDateString("en-US")}</p>
      <h2>Evidence summary</h2>
      <p>{report.summary}</p>
      {ai?.status === "ready" ? <>
        <h2>AI interpretation · {ai.model}</h2>
        {ai.claims.map((c,i) => <section key={i}>
          <p>{c.text} [{c.citation_id}]</p>
          <blockquote>{c.quote}</blockquote>
        </section>)}
        <p>Quotation matching does not establish the accuracy of the interpretation.</p>
      </> : ai?.status === "general_answer" ? <>
        <h2>Unverified AI answer · {ai.model}</h2>
        <p style={{ whiteSpace: "pre-wrap" }}>{ai.answer}</p>
        <p>{ai.message}</p>
      </> : <p>{ai?.message || "No generated answer available."}</p>}
      <h2>Saved evidence ({report.evidence.length})</h2>
      {report.evidence.map(e => <section key={e.citation_id}>
        <h3>{e.title} · {e.citation_id}</h3>
        <p>{e.url}</p>
        <p>Published {e.published_at || "date unknown"} · {e.freshness} · {e.match_role}</p>
        <blockquote>{e.passage}</blockquote>
        {e.warnings?.map((w,i) => <p key={i}>{w}</p>)}
      </section>)}
      {warnings.length > 0 && <><h2>Limitations</h2>{warnings.map(w => <p key={w}>{w}</p>)}</>}
      {data.web_results.length > 0 && <><h2>Discovery links · not evidence on their own</h2>
        {data.web_results.map((r,i) => <p key={i}>{r.title} — {r.url}</p>)}</>}
    </article>, document.body)}
  </>;
}
