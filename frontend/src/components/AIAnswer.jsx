import AppIcon from "./AppIcon";
import React, { useState } from "react";
import CitationViewer from "./CitationViewer";
import { ScrollReveal, SourceDomain } from "./ResultPresentation";
import "./AIAnswer.css";


// Render model Markdown as React elements. Never inject model-supplied HTML.
// Claims and saved quotations retain their original text for copying and verification.
function inlineMarkdown(value, depth = 0) {
  const text = String(value ?? "");
  if (depth >= 4) return text;
  const tokens = /(\x60+[^\x60\n]+\x60+|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|(?<!\w)_[^_\n]+_(?!\w)|\[[^\]\n]+\]\([^\s)\n]+\))/g;
  const result = [];
  let cursor = 0;
  for (const match of text.matchAll(tokens)) {
    const token = match[0], index = match.index;
    if (index > cursor) result.push(text.slice(cursor, index));
    if (token.startsWith("\x60")) {
      result.push(<code key={index} style={{background:"rgba(128,128,128,.12)",padding:".08em .3em",borderRadius:4,overflowWrap:"anywhere"}}>{token.replace(/^\x60+|\x60+$/g, "")}</code>);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      result.push(<strong key={index}>{inlineMarkdown(token.slice(2,-2), depth+1)}</strong>);
    } else if (token.startsWith("~~")) {
      result.push(<del key={index}>{inlineMarkdown(token.slice(2,-2), depth+1)}</del>);
    } else if (token.startsWith("[") && token.includes("](")) {
      const end = token.indexOf("]("), label = token.slice(1,end), url = token.slice(end+2,-1);
      // Only permit ordinary web links; generated links are still unverified.
      result.push(/^https?:\/\//i.test(url)
        ? <a key={index} href={url} target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline",overflowWrap:"anywhere"}}>{inlineMarkdown(label,depth+1)}</a>
        : <React.Fragment key={index}>{label}</React.Fragment>);
    } else {
      result.push(<em key={index}>{inlineMarkdown(token.slice(1,-1), depth+1)}</em>);
    }
    cursor = index + token.length;
  }
  if (cursor < text.length) result.push(text.slice(cursor));
  return result;
}

function MarkdownAnswer({ text }) {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  const fence = /^\s*(?:\x60{3,}|~{3,})/;
  const heading = /^\s*(#{1,6})\s+(.+?)\s*#*\s*$/;
  const list = /^\s*(?:(\d+)[.)]|([-+*]))\s+(.+)$/;
  const rule = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
  const blockStyle = {margin:"0 0 1em",overflowWrap:"anywhere"};
  const tableSeparator = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
  const cells = line => line.trim().replace(/^\||\|$/g,"").split("|").map(s=>s.trim());
  for (let i=0; i<lines.length;) {
    const line = lines[i], start=i;
    if (!line.trim()) { i++; continue; }
    if (fence.test(line)) {
      const code = [];
      i++;
      while (i<lines.length && !fence.test(lines[i])) code.push(lines[i++]);
      if (i<lines.length) i++;
      blocks.push(<pre key={start} style={{...blockStyle,padding:"1em",background:"rgba(128,128,128,.12)",borderRadius:8,overflowX:"auto",whiteSpace:"pre-wrap"}}><code>{code.join("\n")}</code></pre>);
      continue;
    }
    const h = line.match(heading);
    if (h) {
      const Tag = h[1].length <= 2 ? "h3" : "h4";
      blocks.push(<Tag key={start} style={{...blockStyle,fontWeight:750,fontSize:h[1].length<=2?"1.2em":"1.05em",lineHeight:1.4}}>{inlineMarkdown(h[2])}</Tag>);
      i++; continue;
    }
    if (rule.test(line)) {
      blocks.push(<hr key={start} style={{...blockStyle,border:0,borderTop:"1px solid currentColor",opacity:.18}}/>);
      i++; continue;
    }
    if (line.includes("|") && i+1<lines.length && tableSeparator.test(lines[i+1])) {
      const head = cells(line), rows = [];
      i+=2;
      while (i<lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(cells(lines[i++]));
      const cellStyle={textAlign:"left",padding:".45em .6em",border:"1px solid rgba(128,128,128,.3)",verticalAlign:"top"};
      blocks.push(<div key={start} style={{...blockStyle,overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{head.map((c,j)=><th key={j} style={cellStyle}>{inlineMarkdown(c)}</th>)}</tr></thead><tbody>{rows.map((row,j)=><tr key={j}>{head.map((_,k)=><td key={k} style={cellStyle}>{inlineMarkdown(row[k]??"")}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    const item = line.match(list);
    if (item) {
      const ordered=Boolean(item[1]), items=[];
      while (i<lines.length) {
        const next=lines[i].match(list);
        if (!next || Boolean(next[1])!==ordered) break;
        items.push(next[3]); i++;
      }
      const Tag=ordered?"ol":"ul";
      blocks.push(<Tag key={start} {...(ordered ? {start:Number(item[1])} : {})} style={{...blockStyle,paddingInlineStart:"1.5em",listStyleType:ordered?"decimal":"disc"}}>{items.map((x,j)=><li key={j} style={{margin:".4em 0",lineHeight:1.7}}>{inlineMarkdown(x)}</li>)}</Tag>);
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quote=[];
      while (i<lines.length && /^\s*>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/,""));
      blocks.push(<blockquote key={start} style={{...blockStyle,borderInlineStart:"3px solid currentColor",paddingInlineStart:"1em"}}>{inlineMarkdown(quote.join("\n"))}</blockquote>);
      continue;
    }
    const para=[line]; i++;
    while (i<lines.length && lines[i].trim() && !fence.test(lines[i]) && !heading.test(lines[i]) && !list.test(lines[i]) && !rule.test(lines[i]) && !/^\s*>\s?/.test(lines[i]) && !(lines[i].includes("|") && i+1<lines.length && tableSeparator.test(lines[i+1]))) para.push(lines[i++]);
    blocks.push(<p key={start} style={{whiteSpace:"pre-wrap"}}>{inlineMarkdown(para.join("\n"))}</p>);
  }
  return <div className="ai-general-text" style={{whiteSpace:"normal",fontSize:"inherit",lineHeight:1.75,overflowWrap:"anywhere"}}>{blocks}</div>;
}

function AIAnswer({ answer }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  if (!answer) return null;

  const copyAnswer = async () => {
    const text = answer.status === "general_answer"
      ? "Unverified AI answer — no citations checked.\n\n" + answer.answer
      : answer.claims
      .map((claim, index) =>
        `${inlineMarkdown(claim.text)} [${index + 1}]\n${claim.url}`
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
        <div className="ai-answer-body"><MarkdownAnswer text={answer.answer} /></div>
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
