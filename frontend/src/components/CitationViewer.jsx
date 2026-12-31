import AppIcon from "./AppIcon";
import QuackLoader, { QuackMark } from "./QuackLoader";
import { API_URL, apiFetch } from "../api";
import { useNovaGuide } from "./Nova";
import React, { useId, useState } from "react";
import "./CitationViewer.css";

function CitationViewer({ url, citationId }) {
  const [citation, setCitation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const targetId = "nova-citation-" + useId();
  useNovaGuide(loading ? "citation-pending" : error ? "citation-error" : expanded && citation?.matches_saved_text ? "citation-verified" : null,
    { targetId, start: expanded ? citation?.start_char : undefined, end: expanded ? citation?.end_char : undefined });

  const verifyCitation = async () => {
    if (expanded) {
      setExpanded(false);
      setCopyError("");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await apiFetch(`${API_URL}/v1/open`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          url: url,
          slice_id: citationId
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Citation verification failed."
        );
      }

      if (!data.matches_saved_text || data.citation_id !== citationId) {
        throw new Error("Citation could not be verified.");
      }

      setCitation(data);
      setExpanded(true);

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const copyQuote = async () => {
    try {
      await navigator.clipboard.writeText(citation.passage);
      setCopied(true);
      setCopyError("");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError("Unable to copy quotation.");
    }
  };

  const formatDate = (date) => {
    return date
      ? new Date(date.length === 10 ? date + "T00:00:00" : date).toLocaleDateString("en-US")
      : "Unknown";
  };

  return (
    <div className="citation-viewer" id={targetId}>

      <button
        className="verify-button"
        onClick={verifyCitation}
        disabled={loading}
        aria-expanded={expanded}
      >
        {loading ? <QuackMark /> : <AppIcon name="shield" />} {loading
          ? "Verifying..."
          : expanded
          ? "Hide Citation"
          : "Verify Citation"}
      </button>

      {loading && <QuackLoader compact title="Checking the exact quotation…" detail="Comparing the passage with the saved source." />}

      {error && (
        <div className="citation-error" role="alert">
          <AppIcon name="alert" /> {error}
        </div>
      )}

      {expanded && citation && (
        <div className="verified-citation">

          <div className="verification-header">
            <span className="verified-label">
              <AppIcon name="check" size={16} /> Matches saved text
            </span>

            <button
              className="copy-quote-button"
              onClick={copyQuote}
            >
              <AppIcon name={copied ? "check" : "copy"} size={16} /> {copied ? "Copied" : "Copy quote"}
            </button>
          </div>

          {copyError && <p className="citation-error" role="alert">{copyError}</p>}
          <h4>{citation.title}</h4>

          <p className="pl-quote-label">Original quotation</p>
          <blockquote className="verified-quote">
            {citation.passage}
          </blockquote>

          <div className="citation-details">
            <div>
              <strong>Citation ID</strong>
              <span>{citation.citation_id}</span>
            </div>

            <div>
              <strong>Published</strong>
              <span>{formatDate(citation.published_at)}</span>
            </div>

            <div>
              <strong>Saved</strong>
              <span>{formatDate(citation.saved_at)}</span>
            </div>

            <div>
              <strong>Character Range</strong>
              <span>
                {citation.start_char} – {citation.end_char}
              </span>
            </div>
          </div>

          {/^https?:\/\//i.test(citation.url) && (
            <a
              href={citation.url}
              target="_blank"
              rel="noopener noreferrer"
              className="citation-source-link"
            >
              Open original source <AppIcon name="external" size={16} />
            </a>
          )}

        </div>
      )}
    </div>
  );
}

export default CitationViewer;
