import { SourceTools } from "./SourceTools";
import AppIcon from "./AppIcon";
import QuackLoader, { QuackMark } from "./QuackLoader";
import { API_URL, apiFetch } from "../api";
import EditorialHero from "./EditorialHero";
import { Link } from "react-router-dom";
import { useNovaGuide } from "./Nova";
import React, { useState } from "react";
import SearchResultCard from "./SearchResultCard";
import CitationViewer from "./CitationViewer";
import { ScrollReveal, SourceDomain, EvidenceMetadata, EvidenceNotes } from "./ResultPresentation";
import AIAnswer from "./AIAnswer";
import "./AutoResearch.css";
import { useLocation, useNavigate } from "react-router-dom";
import VoiceInput from "./VoiceInput";
import { History, Report, useHistoryStore } from "./ResearchTools";

function ResearchClock() {
  const [seconds, setSeconds] = useState(0);
  React.useEffect(() => {
    const start = performance.now();
    const id = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return <small className="pl-elapsed" role="timer">{seconds}s elapsed</small>;
}

function ResearchTimeline({ report }) {
  const t = report.timings;
  if (!t) return null;
  const ai = report.ai_answer || {};
  const steps = [
    ["Saved evidence", t.saved, "Local search"],
    [report.search_provider || "Web search", t.search,
      report.web_error ? "Unavailable" : report.web_results.length + " results"],
    ["Extraction & screening", t.extract,
      report.sources_saved + " saved · " + report.extraction_errors.length + " errors"],
    ["Answer & citation checks", t.answer,
      [ai.provider, ai.status?.replaceAll("_", " "), (ai.citations_checked || 0) + " checked"].filter(Boolean).join(" · ")]
  ].filter(([, ms]) => Number.isFinite(ms));
  const total = steps.reduce((sum, [, ms]) => sum + ms, 0);
  return <details className="pl-trace" open>
    <summary>Research timeline · {(total / 1000).toFixed(2)} s in measured stages</summary>
    <ol>{steps.map(([label, ms, outcome]) => <li key={label}>
      <div><strong>{label}</strong><small>{outcome}</small></div>
      <span>{ms >= 1000 ? (ms / 1000).toFixed(2) + " s" : ms + " ms"}</span>
      <i aria-hidden="true" style={{width: (100 * ms / (total || 1)) + "%"}} />
    </li>)}</ol>
  </details>;
}

function ProviderTrace({ report }) {
  const entries = report.provider_trace || [];
  if (!entries.length) return null;
  return <details className="pl-provider-trace" open>
    <summary>Produck API execution · {entries.length} provider calls</summary>
    <p>Actual hosted API calls for this research. Failed calls and fallback attempts remain visible.</p>
    <ol>{entries.map((entry, index) => <li key={index}>
      <strong>{entry.provider}</strong>
      <span>{entry.operation === "find" ? "Search" : entry.operation === "inspect" ? "Extract" : "Scrape"}</span>
      <small>{entry.status === "failed" ? "Unavailable" : "Responded"} · {entry.elapsed_ms} ms</small>
    </li>)}</ol>
  </details>;
}

function AutoResearch() {
  const store = useHistoryStore();
  const location = useLocation();
  const navigate = useNavigate();
  React.useEffect(() => {
    const time = location.state?.reportTime;
    if (!time) return;
    const row = store.entries.find(entry => entry.reportTime === time);
    if (row) restore(row);
    navigate("/research", { replace: true, state: null });
  }, [location.state, navigate, store.entries]);
  const [speaking, setSpeaking] = useState(false);
  const [snapshot, setSnapshot] = useState(false);
  function restore(row) {
    setError("");
    setQuestion(row.question);
    setResearch(row);
    setSnapshot(true);
    requestAnimationFrame(() => document.querySelector(".research-output")?.scrollIntoView({ block: "start" }));
    setAllowWeb(false); setForceWeb(false);
    setAutoExtract(false);
  }
  const [question, setQuestion] = useState("");
  const [research, setResearch] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forceWeb,setForceWeb] = useState(false);
  const [allowWeb, setAllowWeb] = useState(true);
  const [autoExtract, setAutoExtract] = useState(true);
  const passages = research?.local_report?.evidence?.length || 0;
  useNovaGuide(speaking ? "dictation" : loading ? "research-pending" : error ? "research-error" :
    snapshot ? "research-restored" : research?.ai_answer?.status === "general_answer" ? "research-unverified" :
    research?.ai_answer?.status === "unavailable" ? "research-ai-unavailable" :
    research?.web_error ? "research-web-error" :
    !research ? "research-idle" : !passages ? "research-empty" :
    research.ai_answer?.status !== "ready" ? "research-ai-unavailable" : "research-ready",
    research ? { passages, results: research.web_results?.length || 0, checked: research.ai_answer?.citations_checked || 0,
      aiStatus: research.ai_answer?.status, warnings: (research.local_report?.warnings?.length || 0) + (research.warnings?.length || 0),
      report: research.reportTime } : {});

  const handleResearch = async (event) => {
    event.preventDefault();

    if (question.trim().length < 3 || loading || speaking) return;

    setLoading(true);
    setError("");
    setResearch(null);

    try {
      const response = await apiFetch(`${API_URL}/v1/research`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          question: question.trim(),
          role: "general",
          freshness: "any",
          limit: 5,
          allow_web: allowWeb,
          ...(allowWeb && forceWeb && {force_web:true}),
          auto_extract: allowWeb && autoExtract
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : `Research failed (${response.status})`
        );
      }

      setSnapshot(false);
      setResearch(store.record(data));
      requestAnimationFrame(() => document.querySelector(".research-output")?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }));

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="research-page">

      <div className="research-container">

        <EditorialHero
          kind="research"
          eyebrow="AI research · powered by Produck"
          title={<>Ask anything.<br /><span className="pl-highlight">Prove everything.</span></>}
          description="Skip the guesswork. Discover sources, collect exact evidence, and get an AI answer you can actually verify."
        />

        <form
          className="research-form"
          onSubmit={handleResearch}
        >

          <div className="pl-form-title">
            <span className="pl-form-symbol"><AppIcon name="search" size={23} /></span>
            <label htmlFor="research-question">What would you like to know?</label>
          </div>

          <div className="research-input-row">

            <div className="question-entry">
            <input
              id="research-question"
              type="text"
              value={question}
              placeholder="Ask a research question..."
              onChange={(e) => setQuestion(e.target.value)}
              minLength={3}
              maxLength={350}
              disabled={loading || speaking}
              required
            />
            <VoiceInput disabled={loading} onText={setQuestion} onBusy={setSpeaking} />
            </div>

            <button
              type="submit"
              disabled={loading || speaking || question.trim().length < 3}
            >
              {loading ? <QuackMark /> : <AppIcon name="sparkle" />} {loading ? "Researching..." : "Ask Proofline"} <AppIcon name="next" size={17} />
            </button>

          </div>

          <div className="pl-example-row">
            <span>Try a question</span>
            {["How do vector databases work?", "What is retrieval-augmented generation?", "How does passkey authentication work?"].map(example => (
              <button type="button" key={example} disabled={loading || speaking} onClick={() => {
                setQuestion(example);
                document.getElementById("research-question")?.focus();
              }}><AppIcon name="next" size={14} /> {example}</button>
            ))}
          </div>
          <div className="pl-research-options">
          <label className="research-toggle">
            <input
              type="checkbox"
              checked={allowWeb}
              disabled={loading}
              onChange={(e) => setAllowWeb(e.target.checked)}
            />

            <AppIcon name="globe" size={18} /> Search the web
          </label>

          {allowWeb && <label className="research-toggle">
            <input type="checkbox" checked={forceWeb} disabled={loading} onChange={e=>setForceWeb(e.target.checked)} />
            Search again even when saved evidence is sufficient
          </label>}
          {allowWeb && (
            <label className="research-toggle">
              <input
                type="checkbox"
                checked={autoExtract}
                disabled={loading}
                onChange={(e) => setAutoExtract(e.target.checked)}
              />
              <AppIcon name="database" size={18} /> Automatically extract and save up to 3 web sources
            </label>
          )}

          </div>
          <p className="research-privacy"><AppIcon name="info" size={15} /> Answers are generated in English; your question may be sent to the AI provider. Answers without checked citations are labeled unverified.</p>
          {allowWeb && (
            <p className="research-privacy">
              <AppIcon name="info" size={15} /> Your question may be sent to Tavily or Serper through Produck. Selected public pages may be sent to Firecrawl if extraction needs a fallback.
            </p>
          )}

        </form>
        <SourceTools query={question} />
        <details className="pl-sources">
          <summary>How research works <span>From web discovery to citation checks</span></summary>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:".65rem"}}>
            {[
              ["Web discovery","Search fresh public sources","/search"],
              ["Source extraction","Inspect and save readable pages","/search"],
              ["Structured evidence","Index passages with source metadata","/evidence"],
              ["Citation verification","Check answer claims against passages","/evidence"],
              ["Freshness filtering","Filter search results by date","/search"],
              ["Research history","Open Research history above to revisit past reports",null],
              ["Saved-source library","Manage indexed research material","/saved-sources"],
              ["Execution transparency","See calls and timing in a live report",null]
            ].map(([name,detail,path]) => !path ? <div key={name} style={{padding:".85rem"}}><strong>{name}</strong><br/><small>{detail}</small></div> : (
              <Link key={name} to={path} style={{display:"block",padding:".85rem",border:"1px solid var(--border, #7775)",borderRadius:"12px",textDecoration:"none",color:"inherit"}}>
                <strong style={{display:"block",marginBottom:".25rem"}}>{name}</strong>
                <small>{detail}</small>
              </Link>
            ))}
          </div>
          <p className="research-privacy" style={{marginTop:".75rem"}}>A direct fallback is labeled separately. Only checked passages support citations.</p>
        </details>

        <History store={store} restore={restore} disabled={loading || speaking} />
        {!research && !loading && !error && <nav className="pl-workflow-links" aria-label="Research tools">
          <Link to="/search" className="pl-workflow-card pl-workflow-search">
            <span className="pl-workflow-icon"><AppIcon name="globe" size={25} /></span>
            <span><strong>Explore the web</strong><small>Find and inspect new sources.</small></span>
            <AppIcon name="external" size={21} />
          </Link>
          <Link to="/evidence" className="pl-workflow-card pl-workflow-evidence">
            <span className="pl-workflow-icon"><AppIcon name="shield" size={25} /></span>
            <span><strong>Find evidence</strong><small>Search your indexed passages.</small></span>
            <AppIcon name="external" size={21} />
          </Link>
          <Link to="/saved-sources" className="pl-workflow-card pl-workflow-library">
            <span className="pl-workflow-icon"><AppIcon name="book" size={25} /></span>
            <span><strong>Your library</strong><small>Manage the sources you collected.</small></span>
            <AppIcon name="external" size={21} />
          </Link>
        </nav>}

        {loading && (
          <><ResearchClock /><QuackLoader title="Following the evidence…" detail={allowWeb && autoExtract
            ? "Searching, collecting relevant passages, and preparing your answer."
            : "Reviewing your saved evidence and preparing your answer."} /></>
        )}

        {error && (
          <div className="research-error" role="alert">
            <AppIcon name="alert" /> {error}
          </div>
        )}

        {research && (
          <section className="research-output">

            <h2>{research.question}</h2>

            {snapshot && <p className="research-warning"><AppIcon name="info" /> Saved snapshot. Web search is off. Run a new search for fresh results.</p>}
            <AIAnswer key={research.reportTime} answer={research.ai_answer} />
            <ResearchTimeline report={research} />
            <ProviderTrace report={research} />

            <div className="research-statistics">

              <div>
                <strong>
                  {research.local_report.evidence.length}
                </strong>
                <span><AppIcon name="document" /> Saved passages</span>
              </div>

              <div>
                <strong>
                  {research.web_results.length}
                </strong>
                <span><AppIcon name="globe" /> Web results</span>
              </div>

            </div>

            {research.extraction_attempts > 0 && (
              <div className="auto-extract-panel">

                <h3><AppIcon name="database" /> Automatic evidence collection</h3>

                <div className="extraction-stats">

                  <div>
                    <strong>{research.extraction_attempts}</strong>
                    <span>Sources attempted</span>
                  </div>

                  <div>
                    <strong>{research.sources_saved}</strong>
                    <span>Sources saved</span>
                  </div>

                  <div>
                    <strong>{research.extraction_errors.length}</strong>
                    <span>Extraction errors</span>
                  </div>

                </div>

                {research.extracted_sources.map((source) => (
                  <div
                    className="extracted-source-item"
                    key={source.source_id}
                  >
                    <div>
                      <strong>{source.title}</strong>
                      <p>
                        {source.extract_chars.toLocaleString("en-US")} characters
                        · {source.passage_count} matching {source.passage_count === 1 ? "passage" : "passages"}
                      </p>
                    </div>

                    <span className="extracted-label">
                      <AppIcon name="check" size={16} /> Saved
                    </span>
                  </div>
                ))}

                {research.extraction_errors.map((item, index) => (
                  <p className="research-warning" key={index}>
                    {item.url} — {item.error}
                  </p>
                ))}

              </div>
            )}

            {research.local_report.evidence.length > 0 && <header className="pl-result-section-heading">
              <h2><AppIcon name="shield" size={23} /> Saved evidence</h2>
              <span className="result-count">{research.local_report.evidence.length} passages</span>
            </header>}
            <p className="research-summary">{research.local_report.summary}</p>
            {research.local_report.evidence.map((item) => (
              <ScrollReveal className="research-passage pl-result-card" key={research.reportTime + item.citation_id}>
                <SourceDomain url={item.url} />
                <h3>{item.title}</h3>
                <EvidenceMetadata id={item.citation_id} freshness={item.freshness} start={item.start_char} end={item.end_char} />
                <p className="pl-quote-label">Exact source quotation</p>
                <blockquote>{item.passage}</blockquote>
                <CitationViewer url={item.url} citationId={item.citation_id} />
                <EvidenceNotes warnings={item.warnings} />
              </ScrollReveal>
            ))}
            <EvidenceNotes warnings={research.local_report.warnings} title="Research limitations" />

            {research.web_error && (
              <div className="research-error">
                <AppIcon name="alert" /> {research.web_error}
              </div>
            )}

            {!snapshot && research.web_results.length > 0 && (
              <>
                <div className="research-web-heading">
                  <h2><AppIcon name="globe" size={22} /> Discovered web sources</h2>
                  <p>
                    Additional web results are available below.
                    You can inspect individual sources manually.
                  </p>
                </div>

                {research.web_results.map((result, index) => (
                  <SearchResultCard
                    key={`${result.url}-${index}`}
                    result={result}
                    index={index}
                  />
                ))}
              </>
            )}

            {research.mode === "no_results" && (
              <p className="research-warning">
                No additional web sources were found.
                Try rephrasing your question.
              </p>
            )}

            <EvidenceNotes warnings={research.warnings} title="Report notes" />

            <Report data={research} />
          </section>
        )}

      </div>

    </main>
  );
}

export default AutoResearch;
