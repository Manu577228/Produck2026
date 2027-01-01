import AppIcon from "./AppIcon";
import QuackLoader, { QuackMark } from "./QuackLoader";
import { API_URL, apiFetch } from "../api";
import { useNovaGuide } from "./Nova";
import React, { useId, useState } from "react";
import "./SearchResultCard.css";
import CitationViewer from "./CitationViewer";
import { ScrollReveal, safeSourceUrl, SourceDomain, EvidenceMetadata, EvidenceNotes, formatPreview } from "./ResultPresentation";

function SearchResultCard({ result, index }) {
  const [inspection, setInspection] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const targetId = "nova-source-" + useId();
  useNovaGuide(loading ? "inspect-pending" : error ? "inspect-error" :
    expanded && inspection ? (inspection.evidence.length ? "inspect-ready" : "inspect-empty") : null,
    { targetId, passages: expanded ? inspection?.evidence?.length : undefined, warnings: expanded ? inspection?.warnings?.length : undefined });

  const [reader,setReader] = useState(false);
  const handleInspect = async (fullPage="") => {
    if (loading) return;

    if (inspection) {
      setExpanded(!expanded);
      return;
    }

    if (!result.inspect) {
      setError("Inspection information is missing. Search again.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await apiFetch(API_URL + (fullPage ? "/v1/produck/"+fullPage+"/inspect" : "/v1/inspect"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(result.inspect)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : `Inspection failed (${response.status})`
        );
      }

      if (!Array.isArray(data.evidence)) {
        throw new Error("Unexpected evidence response.");
      }

      setReader(fullPage);
      setInspection(data);
      setExpanded(true);

    } catch (err) {
      setError(err.message || "Unable to extract evidence.");
    } finally {
      setLoading(false);
    }
  };

  const safeUrl = safeSourceUrl(result.url);
  const preview = formatPreview(result.snippet, result.title);

  return (
    <ScrollReveal id={targetId} className="source-card pl-result-card">
      <div className="source-header">
        <span className="source-rank" aria-label={`Result ${index + 1}`}>{index + 1}</span>
        <div className="source-info">
          <div className="pl-source-topline">
            <SourceDomain url={result.url} />
            {result.date_hint ? <span className="pl-source-date"><AppIcon name="calendar" size={15}/><time dateTime={result.date_hint}>{result.date_hint}</time></span> : <span className="pl-source-date"><AppIcon name="calendar" size={15}/> {result.date_unverified ? "Date unverified · window not confirmed" : "Publication date unknown"}</span>}
          </div>
          <h3>{safeUrl ? <a href={safeUrl} target="_blank" rel="noopener noreferrer">{result.title || result.url}</a> : (result.title || result.url || "Untitled source")}</h3>
          {safeUrl && <a className="source-link" href={safeUrl} title={safeUrl} target="_blank" rel="noopener noreferrer">{safeUrl}</a>}
        </div>
      </div>
      {preview && <div className="source-description"><p>{preview}</p></div>}

      <div className="source-actions" style={{flexWrap:"wrap",gap:8}}>
        <button
          className="inspect-button"
          onClick={()=>handleInspect()}
          disabled={loading}
          aria-expanded={expanded}
        >
          {loading ? <QuackMark /> : <AppIcon name="document" />} {loading
            ? "Extracting evidence..."
            : inspection && expanded
            ? "Hide Evidence"
            : inspection
            ? "Show Evidence"
            : "Inspect Evidence"}
        </button>
        {!inspection && result.inspect && <button type="button" className="inspect-button"
          disabled={loading} onClick={()=>handleInspect("firecrawl")}
          title="Send this public URL to Firecrawl through Produck and save readable text">
          Read & save with Firecrawl
        </button>}
        {!inspection && result.inspect && <button type="button" className="inspect-button"
          disabled={loading} onClick={()=>handleInspect("jina")}
          title="Send this public page to Jina Reader through Produck and save the text">Read & save with Jina</button>}
        {reader && <small>Full page saved via Produck / {reader==="jina"?"Jina":"Firecrawl"}</small>}

        {safeUrl && (
          <a
            className="visit-source"
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Visit source <AppIcon name="external" size={16} />
          </a>
        )}
      </div>

      {loading && (
        <QuackLoader compact title="Digging into the details…" detail="Reading this source and extracting matching passages." />
      )}

      {error && (
        <div className="inspection-error" role="alert">
          <AppIcon name="alert" /> {error}
        </div>
      )}

      {expanded && inspection && (
        <section className="extracted-evidence">

          <div className="extraction-heading">
            <h4><AppIcon name="document" /> Extracted evidence</h4>
            <span className="passage-count">
              {inspection.evidence.length} {inspection.evidence.length === 1 ? "passage" : "passages"}
            </span>
          </div>

          <p className="extraction-summary">
            {inspection.summary}
          </p>

          {inspection.evidence.length === 0 && (
            <p>No matching evidence found.</p>
          )}

          {inspection.evidence.map((item) => (
            <ScrollReveal as="div"
              className="passage-card"
              key={item.citation_id}
            >
              <EvidenceMetadata id={item.citation_id} freshness={item.freshness} start={item.start_char} end={item.end_char} />
              <p className="pl-quote-label">Exact source quotation</p>
              <blockquote>{item.passage}</blockquote>

              <CitationViewer
                url={inspection.url}
                citationId={item.citation_id}
              />

              <EvidenceNotes warnings={item.warnings} />
            </ScrollReveal>
          ))}
          <EvidenceNotes warnings={inspection.warnings} title="Source limitations" />

        </section>
      )}

    </ScrollReveal>
  );
}

export default SearchResultCard;
