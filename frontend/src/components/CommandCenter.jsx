import React, { useRef, useState } from "react";
import AppIcon from "./AppIcon";
import { MarkdownAnswer } from "./AIAnswer";
import { API_URL, apiFetch } from "../api";
import "./CommandCenter.css";

const ICONS = {
  tavily: "globe", exa: "search", wikipedia: "book", hackernews: "list",
  github: "database", crossref: "document", openalex: "document",
  coingecko: "up", firecrawl: "link",
};
const ACCENT = {
  yellow: "#ffd84a", violet: "#bea9ff", mint: "#a8ebc9",
  pink: "#ffb1c9", orange: "#ffb27a",
};
const CATALOG = [
  { id: "tavily", name: "Tavily", blurb: "Fresh web discovery", badge: "Produck verified" },
  { id: "exa", name: "Exa", blurb: "Semantic similar pages", badge: "Produck verified" },
  { id: "wikipedia", name: "Wikipedia", blurb: "Background knowledge", badge: "Produck verified" },
  { id: "github", name: "GitHub", blurb: "Repos, stars & activity", badge: "Produck + direct" },
  { id: "hackernews", name: "Hacker News", blurb: "Developer discussion", badge: "Community signal" },
  { id: "crossref", name: "Crossref", blurb: "Peer-reviewed papers", badge: "Produck + direct" },
  { id: "openalex", name: "OpenAlex", blurb: "Scholarly abstracts", badge: "Produck + direct" },
  { id: "coingecko", name: "CoinGecko", blurb: "Live market data", badge: "Produck + direct" },
  { id: "firecrawl", name: "Firecrawl", blurb: "Full-page extraction", badge: "Produck verified" },
];
const EXAMPLES = [
  "How does React compare with Vue for modern frontend development?",
  "What is retrieval-augmented generation and what does recent research say?",
  "What is Bitcoin's current market position versus Ethereum?",
];

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function reportMarkdown(r) {
  const a = r.answer || {};
  const lines = [
    "# Proofline Command — Research Report", "",
    `**Question:** ${r.question}`,
    `**Generated:** ${new Date(r.generated_at).toLocaleString()}`,
    `**Routing:** ${r.intent_label} · ${r.stats.services_succeeded}/${r.stats.services_planned} services responded · ${r.stats.sources} sources`,
    "", `## ${a.headline || "Unified answer"}`, "", a.markdown || "",
  ];
  if (a.contradictions?.length) {
    lines.push("", "## Cross-source contradictions", "");
    for (const c of a.contradictions) {
      lines.push(`### ${c.topic}`, `- [${c.a.ref}] ${c.a.claim}`, `- [${c.b.ref}] ${c.b.claim}`, "");
    }
  }
  lines.push("", "## Sources", "");
  for (const s of r.sources || []) {
    lines.push(`[${s.ref}] **${s.title}** — ${s.service} · ${s.via}`, s.url, `> ${s.excerpt.slice(0, 500)}`, "");
  }
  lines.push("## Execution trace", "");
  for (const t of r.trace || []) {
    lines.push(`- ${t.service}: ${t.status}${t.via ? " · " + t.via : ""}${t.elapsed_ms ? " · " + t.elapsed_ms + " ms" : ""}${t.detail ? " · " + t.detail : ""}`);
  }
  lines.push("", "_Proofline Command · snippets are discovery leads, not quote-verified evidence. Use the Evidence Lab for exact quotation checks._");
  return lines.join("\n");
}

function StatusPill({ status }) {
  const map = {
    waiting: ["Queued", "cc-st-wait"], running: ["Contacting…", "cc-st-run"],
    responded: ["Responded", "cc-st-ok"], direct: ["Direct fallback", "cc-st-direct"],
    failed: ["Unavailable", "cc-st-fail"], skipped: ["Skipped", "cc-st-skip"],
  };
  const [label, cls] = map[status] || map.waiting;
  return <span className={"cc-pill " + cls}>{status === "running" && <AppIcon name="loading" size={12} className="pl-spin" />}{label}</span>;
}

function Pipeline({ plan, rows }) {
  if (!plan.length) return null;
  return (
    <section className="cc-pipeline" aria-label="Live service execution">
      <div className="cc-pipeline-head">
        <h2><span className="cc-live-dot" /> Multi-service execution</h2>
        <span>{plan.length} services routed by question intent</span>
      </div>
      <div className="cc-pipeline-grid">
        {plan.map(s => {
          const row = rows[s.id] || {};
          const status = row.status || "waiting";
          return (
            <div key={s.id} className={"cc-node cc-node-" + status} style={{ "--node-accent": ACCENT[s.accent] || "#ffd84a" }}>
              <div className="cc-node-top">
                <span className="cc-node-icon"><AppIcon name={ICONS[s.id] || "link"} size={18} /></span>
                <StatusPill status={status} />
              </div>
              <strong>{s.label}</strong>
              <small>{s.role}</small>
              <div className="cc-node-meta">
                {row.elapsed_ms != null && <span>{row.elapsed_ms >= 1000 ? (row.elapsed_ms / 1000).toFixed(1) + "s" : row.elapsed_ms + "ms"}</span>}
                {row.items > 0 && <span>{row.items} result{row.items === 1 ? "" : "s"}</span>}
                {row.route_id && <code title={row.route_id}>{row.route_id}</code>}
              </div>
              {row.detail && status === "failed" && <p className="cc-node-detail">{row.detail}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Contradictions({ items }) {
  if (!items?.length) return null;
  return (
    <section className="cc-conflict">
      <h3><AppIcon name="alert" size={20} /> Cross-source contradictions <span>{items.length}</span></h3>
      <div className="cc-conflict-grid">
        {items.map((c, i) => (
          <article className="cc-conflict-card" key={i}>
            <h4>{c.topic}</h4>
            <div className="cc-conflict-sides">
              <div><span className="cc-ref cc-ref-a">{c.a.ref}</span><p>{c.a.claim}</p></div>
              <div><span className="cc-ref cc-ref-b">{c.b.ref}</span><p>{c.b.claim}</p></div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function SourceCard({ s, flash }) {
  return (
    <article id={"pl-src-" + s.ref} className={"cc-source" + (flash === s.ref ? " cc-flash" : "")}>
      <div className="cc-src-head">
        <span className="cc-ref" style={{ background: ACCENT[s.accent] || "#ffd84a" }}>{s.ref}</span>
        <span className="cc-src-service"><AppIcon name={ICONS[s.service_id] || "link"} size={14} />{s.service}</span>
        <span className="cc-via" title={s.via}>{s.via}</span>
      </div>
      <a className="cc-src-title" href={s.url} target="_blank" rel="noopener noreferrer">
        {s.title} <AppIcon name="external" size={14} />
      </a>
      {s.meta && Object.keys(s.meta).length > 0 && (
        <div className="cc-meta">
          {Object.entries(s.meta).filter(([k]) => !["fit", "why"].includes(k)).slice(0, 4)
            .map(([k, v]) => <span key={k}><b>{k}</b> {String(v)}</span>)}
        </div>
      )}
      <p className="cc-excerpt">{s.excerpt}</p>
      {s.route_id && <code className="cc-route" title="Produck route used">{s.route_id}</code>}
    </article>
  );
}

function Trace({ trace, total }) {
  if (!trace?.length) return null;
  return (
    <details className="cc-trace">
      <summary><AppIcon name="list" size={17} /> Produck execution trace · {trace.length} calls · {(total / 1000).toFixed(1)}s total</summary>
      <div className="cc-trace-rows">
        {trace.map((t, i) => (
          <div className={"cc-trace-row cc-tr-" + t.status} key={i}>
            <span className="cc-trace-dot" />
            <strong>{t.service}</strong>
            <span className="cc-trace-status">{t.status}</span>
            {t.via && <span className="cc-trace-via">{t.via}</span>}
            {t.route_id && <code>{t.route_id}</code>}
            <span className="cc-trace-time">{t.elapsed_ms != null ? t.elapsed_ms + " ms" : "—"}</span>
            {t.detail && <small>{t.detail}</small>}
          </div>
        ))}
      </div>
    </details>
  );
}

export default function CommandCenter() {
  const [question, setQuestion] = useState("");
  const [deepRead, setDeepRead] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState([]);
  const [rows, setRows] = useState({});
  const [stage, setStage] = useState("");
  const [result, setResult] = useState(null);
  const [filter, setFilter] = useState("all");
  const [flash, setFlash] = useState(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const resultsRef = useRef(null);
  const answerRef = useRef(null);

  const canRun = question.trim().length >= 3 && !running;

  function resetRun() {
    setError(""); setResult(null); setPlan([]); setRows({}); setStage(""); setFilter("all");
  }

  async function jsonRun(payload) {
    const r = await apiFetch(API_URL + "/v1/orchestrate", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || "Command request failed (HTTP " + r.status + ")");
    return d;
  }

  function consumeStream(res) {
    return new Promise(async (resolve, reject) => {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalResult = null;
      const handle = (block) => {
        let event = "message", dataStr = "";
        for (const line of block.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
        }
        if (!dataStr) return;
        let d; try { d = JSON.parse(dataStr); } catch { return; }
        if (event === "plan") setPlan(d.services || []);
        else if (event === "service") setRows(m => ({ ...m, [d.service_id]: d }));
        else if (event === "stage") setStage(d.status === "running" ? "Synthesizing a cited answer…" : "");
        else if (event === "done") finalResult = d;
        else if (event === "error") throw new Error(d.detail || "Live stream failed.");
      };
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let sep;
          while ((sep = buffer.indexOf("\n\n")) >= 0) {
            handle(buffer.slice(0, sep));
            buffer = buffer.slice(sep + 2);
          }
        }
        if (buffer.trim()) handle(buffer);
        if (!finalResult) throw new Error("The live stream ended without a report.");
        resolve(finalResult);
      } catch (e) { reject(e); }
    });
  }

  function finish(data) {
    setResult(data);
    setPlan(data.plan || []);
    const map = {};
    (data.trace || []).forEach(t => { map[t.service_id] = t; });
    setRows(prev => ({ ...map, ...prev }));
    setStage("");
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function run(preset) {
    const q = (typeof preset === "string" ? preset : question).trim();
    if (q.length < 3 || running) return;
    if (typeof preset === "string") setQuestion(preset);
    resetRun();
    setRunning(true);
    const payload = { question: q, deep_read: deepRead };
    let data = null;
    try {
      const res = await apiFetch(API_URL + "/v1/orchestrate/stream", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (res.ok && res.body) {
        data = await consumeStream(res);
      } else if (res.status === 404) {
        throw new Error("DEPLOYING");
      } else {
        data = await jsonRun(payload);
      }
    } catch (err) {
      if (err.message === "DEPLOYING") {
        setError("The Command engine is deploying with the latest release. Wait about 2 minutes for Render to finish, then click Run again.");
        setRunning(false);
        return;
      }
      try {
        data = await jsonRun(payload);
      } catch (e2) {
        setError(e2.message || err.message || "Research failed. Please retry.");
        setRunning(false);
        return;
      }
    }
    finish(data);
    setRunning(false);
  }

  function onAnswerClick(e) {
    const chip = e.target.closest?.(".pl-cite-chip");
    if (!chip) return;
    e.preventDefault();
    const ref = Number(chip.dataset.ref);
    const card = document.getElementById("pl-src-" + ref);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      setFlash(ref);
      window.setTimeout(() => setFlash(null), 2200);
    }
  }

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(result.answer.markdown || "");
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  }

  function downloadReport() {
    const blob = new Blob([reportMarkdown(result)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "proofline-command-report.md"; a.click();
    URL.revokeObjectURL(url);
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  function printReport() {
    const w = window.open("", "_blank", "noopener");
    if (!w) return;
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Proofline Report</title>` +
      `<style>body{font-family:Georgia,'Times New Roman',serif;max-width:780px;margin:40px auto;padding:0 20px;color:#171614;line-height:1.55}pre{white-space:pre-wrap;word-wrap:break-word;font-family:Georgia,serif;font-size:14px}h1{font-family:Arial,sans-serif}</style></head><body>` +
      `<h1>Proofline Command · Research Report</h1><pre>${escapeHtml(reportMarkdown(result))}</pre></body></html>`);
    w.document.close();
    setTimeout(() => { try { w.print(); } catch { /* print blocked */ } }, 350);
  }

  const answer = result?.answer;
  const sources = result?.sources || [];
  const filters = ["all", ...Array.from(new Set(sources.map(s => s.service_id)))];
  const visible = filter === "all" ? sources : sources.filter(s => s.service_id === filter);
  const countFor = id => id === "all" ? sources.length : sources.filter(s => s.service_id === id).length;

  return (
    <main className="cc-page">
      <div className="cc-wrap">
        <header className="cc-hero">
          <span className="cc-eyebrow"><span className="cc-eyebrow-dot" /> Proofline Command · Powered by Produck</span>
          <h1>One question.<br /><span className="cc-hl">Nine services,</span> one cited answer.</h1>
          <p>Proofline routes your question across live Produck providers — web, semantic search, encyclopedias, papers, code, markets and community — extracts the strongest evidence, then synthesizes one answer with numbered citations and contradiction detection.</p>
        </header>

        <form className="cc-command" onSubmit={e => { e.preventDefault(); run(); }}>
          <div className="cc-input-row">
            <span className="cc-input-icon"><AppIcon name="sparkle" size={22} /></span>
            <input
              value={question}
              onChange={e => setQuestion(e.target.value)}
              placeholder="Ask anything — Proofline routes the right services…"
              maxLength={500}
              aria-label="Research question"
              disabled={running}
            />
            <button type="submit" className="cc-run" disabled={!canRun}>
              {running ? <AppIcon name="loading" size={18} className="pl-spin" /> : <AppIcon name="next" size={18} />}
              {running ? "Routing…" : "Run Command"}
            </button>
          </div>
          <div className="cc-command-foot">
            <div className="cc-examples">
              {EXAMPLES.map(x => (
                <button type="button" key={x} disabled={running} onClick={() => run(x)}>
                  <AppIcon name="next" size={13} /> {x.length > 52 ? x.slice(0, 52) + "…" : x}
                </button>
              ))}
            </div>
            <label className="cc-toggle">
              <input type="checkbox" checked={deepRead} onChange={e => setDeepRead(e.target.checked)} disabled={running} />
              <AppIcon name="link" size={15} /> Deep-read pages with Firecrawl
            </label>
          </div>
        </form>

        {error && (
          <div className="cc-error" role="alert">
            <AppIcon name="alert" size={20} />
            <span>{error}</span>
            <button type="button" onClick={() => run()}><AppIcon name="refresh" size={15} /> Retry</button>
          </div>
        )}

        {!result && !running && (
          <section className="cc-catalog">
            <div className="cc-catalog-head">
              <h2>One workflow, every intelligence source</h2>
              <p>Services are selected automatically from your question — code questions hit GitHub and Hacker News, market questions hit CoinGecko, research questions hit Crossref and OpenAlex.</p>
            </div>
            <div className="cc-catalog-grid">
              {CATALOG.map(s => (
                <div className="cc-catalog-card" key={s.id} style={{ "--node-accent": ACCENT[Object.keys(ACCENT)[CATALOG.findIndex(c => c.id === s.id) % 5]] }}>
                  <span className="cc-catalog-icon"><AppIcon name={ICONS[s.id]} size={20} /></span>
                  <div><strong>{s.name}</strong><small>{s.blurb}</small></div>
                  <em>{s.badge}</em>
                </div>
              ))}
            </div>
            <div className="cc-steps">
              {[
                ["search", "1 · Route", "Intent detection picks the right 5–8 services and real Produck routes."],
                ["database", "2 · Gather", "Parallel discovery, extraction and fallbacks — every call traced live."],
                ["shield", "3 · Synthesize", "Groq merges the dossier into one answer with citations and conflicts."],
              ].map(([icon, title, text]) => (
                <div key={title} className="cc-step">
                  <span><AppIcon name={icon} size={22} /></span>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {(running || plan.length > 0) && <Pipeline plan={plan} rows={rows} />}
        {running && stage && <p className="cc-stage" role="status"><AppIcon name="sparkle" size={16} className="pl-spin" /> {stage}</p>}

        {result && answer && (
          <div className="cc-results" ref={resultsRef}>
            <div className="cc-stats">
              <span><b>{result.stats.services_succeeded}/{result.stats.services_planned}</b> services live</span>
              <span><b>{result.stats.produck_services}</b> via Produck</span>
              <span><b>{result.stats.direct_services}</b> direct fallback</span>
              <span><b>{result.stats.sources}</b> sources</span>
              <span><b>{result.stats.citations}</b> citations</span>
              <span><b>{(result.timings.total_ms / 1000).toFixed(1)}s</b> total</span>
              <span className={"cc-conf cc-conf-" + answer.confidence}>confidence · {answer.confidence}</span>
            </div>

            <section className="cc-answer" ref={answerRef} onClick={onAnswerClick}>
              <div className="cc-answer-head">
                <div className="cc-answer-title">
                  <span className="cc-answer-icon"><AppIcon name="sparkle" size={22} /></span>
                  <div><h2>Unified answer</h2><p>{answer.provider} · {answer.model}{answer.status === "fallback" ? " · synthesis fallback" : ""}</p></div>
                </div>
                <div className="cc-answer-actions">
                  <button type="button" onClick={copyAnswer}><AppIcon name={copied ? "check" : "copy"} size={15} />{copied ? "Copied" : "Copy"}</button>
                  <button type="button" onClick={downloadReport}><AppIcon name={saved ? "check" : "down"} size={15} />{saved ? "Saved" : "Report .md"}</button>
                  <button type="button" onClick={printReport}><AppIcon name="print" size={15} />Print / PDF</button>
                </div>
              </div>
              {answer.headline && <h3 className="cc-headline">{answer.headline}</h3>}
              <MarkdownAnswer text={answer.markdown} />
              {answer.followups?.length > 0 && (
                <div className="cc-followups">
                  <strong>Keep investigating</strong>
                  <div>{answer.followups.map((f, i) => (
                    <button type="button" key={i} disabled={running} onClick={() => run(f)}><AppIcon name="next" size={13} />{f}</button>
                  ))}</div>
                </div>
              )}
              <p className="cc-disclaimer"><AppIcon name="info" size={14} /> {result.disclaimer}</p>
            </section>

            <Contradictions items={answer.contradictions} />

            {answer.consensus?.length > 0 && (
              <section className="cc-consensus">
                <h3><AppIcon name="check" size={19} /> Where sources agree</h3>
                <ul>{answer.consensus.map((c, i) => <li key={i}>{c}</li>)}</ul>
              </section>
            )}

            <section className="cc-sources">
              <div className="cc-sources-head">
                <h3><AppIcon name="book" size={20} /> Sources gathered <span>{sources.length}</span></h3>
                <div className="cc-filters">
                  {filters.map(id => (
                    <button key={id} type="button" className={filter === id ? "cc-filter-on" : ""} onClick={() => setFilter(id)}>
                      {id === "all" ? "All" : CATALOG.find(c => c.id === id)?.name || id} <i>{countFor(id)}</i>
                    </button>
                  ))}
                </div>
              </div>
              <div className="cc-source-grid">
                {visible.map(s => <SourceCard key={s.ref} s={s} flash={flash} />)}
              </div>
            </section>

            <Trace trace={result.trace} total={result.timings.total_ms} />

            <div className="cc-lab-cta">
              <span className="cc-lab-icon"><AppIcon name="shield" size={26} /></span>
              <div><strong>Need quote-level proof?</strong><p>Open the Evidence Lab to save pages, extract exact passages and verify every quotation character-for-character.</p></div>
              <a href="/research" className="cc-lab-link">Open Evidence Lab <AppIcon name="external" size={17} /></a>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
