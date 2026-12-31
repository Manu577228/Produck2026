import AppIcon from "./AppIcon";
import React, { useState } from "react";
import CitationViewer from "./CitationViewer";
import { ScrollReveal, SourceDomain } from "./ResultPresentation";
import "./AIAnswer.css";

function AIAnswer({ answer }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  if (!answer) return null;

  const copyAnswer = async () => {
    const text = answer.status === "general_answer"
      ? "Unverified AI answer — no citations checked.\n\n" + answer.answer
      : answer.claims
      .map((claim, index) =>
        `${claim.text} [${index + 1}]\n${claim.url}`
      )
      .join("\n\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setCopyError(false);

      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  };

  if (answer.status === "general_answer") {
    return (
      <section className="ai-answer-panel ai-answer-general">
        <div className="ai-answer-header">
          <div className="ai-answer-title">
            <span className="ai-answer-icon"><AppIcon name="sparkle" size={24} /></span>
            <div><h2>AI answer</h2><p>{answer.provider === "Produck / Tavily" ? "Web-search synthesis · Unverified" : "General model knowledge · Unverified"}</p></div>
          </div>
          <button className="ai-copy-button" onClick={copyAnswer}>
            <AppIcon name={copied ? "check" : "copy"} size={16} /> {copied ? "Copied" : "Copy answer"}
          </button>
        </div>
        {copyError && <p role="alert">Unable to copy the answer.</p>}
        <div className="ai-answer-body"><p className="ai-general-text">{answer.answer}</p></div>
        <div className="ai-answer-metadata">
          <span className="ai-model-badge">{answer.model}</span>
          <span className="ai-unverified-badge"><AppIcon name="info" size={16} /> Unverified · 0 citations checked</span>
        </div>
        <p className="ai-answer-disclaimer">{answer.message}</p>
      </section>
    );
  }

  if (answer.status !== "ready") {
    return (
      <section className="ai-answer-unavailable">
        <h3><AppIcon name="info" /> AI answer</h3>
        <p>{answer.message}</p>
      </section>
    );
  }

  return (
    <section className="ai-answer-panel">

      <div className="ai-answer-header">

        <div className="ai-answer-title">
          <span className="ai-answer-icon"><AppIcon name="sparkle" size={24} /></span>

          <div>
            <h2>AI answer</h2>
            <p>English interpretation of retrieved evidence</p>
          </div>
        </div>

        <button
          className="ai-copy-button"
          onClick={copyAnswer}
        >
          <AppIcon name={copied ? "check" : "copy"} size={16} /> {copied ? "Copied" : "Copy answer"}
        </button>

      </div>

      {copyError && (
        <p role="alert">Unable to copy the answer.</p>
      )}

      <div className="ai-answer-body">
        {answer.claims.map((claim, index) => (
          <p key={`${claim.citation_id}-${index}`}>

            {claim.text}

            <a
              className="ai-reference"
              href={`#ai-source-${index}`}
            >
              [{index + 1}]
            </a>

          </p>
        ))}
      </div>

      <div className="ai-answer-metadata">

        <span className="ai-model-badge">
          {answer.model}
        </span>

        <span className="ai-verified-badge">
          <AppIcon name="shield" size={16} /> {answer.citations_checked} {answer.citations_checked === 1 ? "citation" : "citations"} checked
        </span>

      </div>

      <div className="ai-supporting-sources">

        <h3><AppIcon name="book" /> Supporting sources</h3>

        {answer.claims.map((claim, index) => (
          <ScrollReveal
            id={`ai-source-${index}`}
            className="ai-source-card"
            key={`${claim.citation_id}-${index}`}
          >

            <div className="ai-source-heading">

              <span className="ai-source-number">
                {index + 1}
              </span>

              {/^https?:\/\//i.test(claim.url) && (
                <a
                  href={claim.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {claim.title || claim.url} <AppIcon name="external" size={16} />
                </a>
              )}

            </div>

            <SourceDomain url={claim.url} />
            <p className="pl-quote-label">Original quotation</p>
            <blockquote>
              {claim.quote}
            </blockquote>

            <CitationViewer
              url={claim.url}
              citationId={claim.citation_id}
            />

          </ScrollReveal>
        ))}

      </div>

      <p className="ai-answer-disclaimer">
        {answer.message}
      </p>

    </section>
  );
}

export default AIAnswer;
