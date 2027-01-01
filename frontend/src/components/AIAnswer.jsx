import { Narration } from "./MediaTools";
import React, { useState } from "react";
import AppIcon from "./AppIcon";
import CitationViewer from "./CitationViewer";
import { ScrollReveal, SourceDomain } from "./ResultPresentation";
import "./AIAnswer.css";

function inline(source) {
  const value = String(source ?? "");
  const pattern = /(\x60[^\x60]+\x60|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^ )]+\))/g;
  return value.split(pattern).filter(Boolean).map((part, i) => {
    if (part.startsWith("**") || part.startsWith("__")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={i}>{part.slice(1, -1)}</em>;
    if (part.startsWith("\x60")) return <code key={i}>{part.slice(1, -1)}</code>;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^ )]+)\)$/);
    if (link) return <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
    return <CitationText key={i} text={part} />;
  });
}

const CITE_TOKEN = /\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g;
function CitationText({ text }) {
  const out = [];
  let last = 0, m, k = 0;
  CITE_TOKEN.lastIndex = 0;
  while ((m = CITE_TOKEN.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const first = m[1].split(/[,–-]/)[0].trim();
    out.push(<a key={k++} className="pl-cite-chip" href={"#pl-src-" + first} data-ref={first}>{m[0]}</a>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

export function MarkdownAnswer({ text }) {
  // Some model providers return Markdown escaped for transport (\\*\\*bold\\*\\*,
  // 1\\. and &#x20;). Normalize the display copy, not the saved answer.
  const decoded = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/&(?:nbsp|#0*32|#x0*20);/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
  let cleaned = decoded;
  for (let pass = 0; pass < 3; pass++) {
    const next = cleaned.replace(/\\([\\*_{}\[\]()#+.!|>~-])/g, "$1");
    if (next === cleaned) break;
    cleaned = next;
  }
  cleaned = cleaned
    .replace(/[ \t]+\n/g, "\n")
    .replace(/^[ \t]+(?=(?:[-*+]|\d+[.)])\s)/gm, "");
  const lines = cleaned.split("\n");
  const blocks = [];
  let nextOrderedNumber = 1;
  const listItem = /^(\s*)(\d+[.)]|[-+*])\s+(.+)$/;
  const separator = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
  const splitCells = line => line.trim().replace(/^\||\|$/g, "").split("|").map(x => x.trim());
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^\s*(```|~~~)/.test(line)) {
      const start = i++;
      const code = [];
      while (i < lines.length && !/^\s*(```|~~~)/.test(lines[i])) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push(<pre key={start} style={{overflowX:"auto",whiteSpace:"pre",padding:16,background:"rgba(120,120,120,.1)",borderRadius:8}}><code>{code.join("\n")}</code></pre>);
      continue;
    }
    const heading = line.match(/^\s*(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push(<h3 key={i++} style={{margin:"1em 0 .5em",fontWeight:750}}>{inline(heading[2])}</h3>);
      continue;
    }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) { blocks.push(<hr key={i++}/>); continue; }
    if (line.includes("|") && i+1 < lines.length && separator.test(lines[i+1])) {
      const start=i, headers=splitCells(line), rows=[];
      i+=2;
      while(i<lines.length && lines[i].trim() && lines[i].includes("|")) rows.push(splitCells(lines[i++]));
      blocks.push(<div key={start} style={{overflowX:"auto",marginBottom:18}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{headers.map((h,j)=><th key={j} style={{borderBottom:"1px solid #94a3b8",padding:8,textAlign:"left"}}>{inline(h)}</th>)}</tr></thead><tbody>{rows.map((row,j)=><tr key={j}>{headers.map((_,k)=><td key={k} style={{padding:8,borderBottom:"1px solid #cbd5e1"}}>{inline(row[k] ?? "")}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    const first=line.match(listItem);
    if (first) {
      const start=i, ordered=/^\d/.test(first[2]), base=first[1].length, items=[];
      while(i<lines.length) {
        if (!lines[i].trim()) {
          if(i+1<lines.length && listItem.test(lines[i+1])) { i++; continue; }
          break;
        }
        const match=lines[i].match(listItem);
        if(!match || match[1].length!==base || /^\d/.test(match[2])!==ordered) break;
        i++;
        const nested=[];
        while(i<lines.length) {
          if(!lines[i].trim()) {
            if(i+1<lines.length && lines[i+1].match(/^\s*/)[0].length>base) {i++;continue;}
            break;
          }
          if(lines[i].match(/^\s*/)[0].length<=base) break;
          nested.push(lines[i].slice(Math.min(lines[i].match(/^\s*/)[0].length,base+2)));
          i++;
        }
        items.push({label:match[3],nested});
      }
      const Tag=ordered?"ol":"ul";
      const listStart = ordered ? nextOrderedNumber : undefined;
      if (ordered) nextOrderedNumber += items.length;
      blocks.push(<Tag key={start} start={listStart} style={{paddingLeft:26,margin:"0 0 18px",listStyleType:ordered?"decimal":"disc"}}>{items.map((item,j)=><li key={j} style={{marginBottom:8}}>{inline(item.label)}{item.nested.length>0&&<MarkdownAnswer text={item.nested.join("\n")}/>}</li>)}</Tag>);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const start=i, quote=[];
      while(i<lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/,""));
      blocks.push(<blockquote key={start} style={{borderLeft:"3px solid #94a3b8",paddingLeft:14}}>{inline(quote.join(" "))}</blockquote>);
      continue;
    }
    const start=i, para=[];
    while(i<lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|```|~~~|>|---)/.test(lines[i]) && !listItem.test(lines[i]) && !(lines[i].includes("|")&&i+1<lines.length&&separator.test(lines[i+1]))) para.push(lines[i++]);
    if(para.length) blocks.push(<p key={start} style={{margin:"0 0 16px",whiteSpace:"pre-wrap"}}>{inline(para.join("\n"))}</p>);
    else i++;
  }
  return <div className="ai-general-text" style={{lineHeight:1.75,overflowWrap:"anywhere"}}>{blocks}</div>;
}

export default function AIAnswer({ answer }) {
  const [copied,setCopied]=useState(false);
  const [copyError,setCopyError]=useState(false);
  if (!answer) return null;
  const general=answer.status==="general_answer";
  const copyAnswer=async()=>{
    const content=general ? "Unverified AI answer — no citations checked.\n\n"+answer.answer :
      (answer.claims??[]).map((claim,i)=>claim.text+" ["+(i+1)+"]\n"+claim.url).join("\n\n");
    try { await navigator.clipboard.writeText(content); setCopied(true);setCopyError(false);setTimeout(()=>setCopied(false),2000); }
    catch {setCopyError(true);}
  };
  if(!general && answer.status!=="ready") return <section className="ai-answer-unavailable"><h3><AppIcon name="info"/> AI answer</h3><p>{answer.message}</p></section>;
  return <section className={"ai-answer-panel"+(general?" ai-answer-general":"")}>
    <div className="ai-answer-header"><div className="ai-answer-title"><span className="ai-answer-icon"><AppIcon name="sparkle" size={24}/></span><div><h2>AI answer</h2><p>{general?(answer.provider==="Produck / Tavily"?"Web-search synthesis · Unverified":"General model knowledge · Unverified"):"English interpretation of retrieved evidence"}</p></div></div>
      <button className="ai-copy-button" onClick={copyAnswer}><AppIcon name={copied?"check":"copy"} size={16}/> {copied?"Copied":"Copy answer"}</button>
    </div>
    <Narration text={general ? "Unverified answer. "+answer.answer : (answer.claims??[]).map(c=>c.text).join(" ")} />
    {copyError&&<p role="alert">Unable to copy the answer.</p>}
    <div className="ai-answer-body">{general?<MarkdownAnswer text={answer.answer}/>: (answer.claims??[]).map((claim,i)=><p key={i}>{inline(claim.text)} <a className="ai-reference" href={"#ai-source-"+i}>[{i+1}]</a></p>)}</div>
    <div className="ai-answer-metadata"><span className="ai-model-badge">{answer.model}</span>{general?<span className="ai-unverified-badge"><AppIcon name="info" size={16}/> Unverified · 0 citations checked</span>:<span className="ai-verified-badge"><AppIcon name="shield" size={16}/> {answer.citations_checked} {answer.citations_checked === 1 ? "citation" : "citations"} checked</span>}</div>
    {!general && <aside className="pl-compare">
      <strong>Cross-source review</strong>
      {answer.comparisons?.length ? <>
        {answer.comparisons.map(({left,right,relation}) => <p key={left+"-"+right+relation}>
          {relation === "conflict" ? "Possible disagreement" : "Possible agreement"} between{" "}
          <a href={"#ai-source-"+(left-1)}>[{left}]</a> and <a href={"#ai-source-"+(right-1)}>[{right}]</a>
        </p>)}
        <small>AI comparison of matched quotes from different sites. Check the context and whether the sources are independent.</small>
      </> : <p>No comparable pair of checked quotations was identified. Corroboration remains uncertain.</p>}
    </aside>}
    {!general&&<div className="ai-supporting-sources"><h3><AppIcon name="book"/> Supporting sources</h3>{(answer.claims??[]).map((claim,i)=><ScrollReveal id={"ai-source-"+i} className="ai-source-card" key={i}><div className="ai-source-heading"><span className="ai-source-number">{i+1}</span>{/^https?:\/\//i.test(claim.url)&&<a href={claim.url} target="_blank" rel="noopener noreferrer">{claim.title||claim.url} <AppIcon name="external" size={16}/></a>}</div><SourceDomain url={claim.url}/><p className="pl-quote-label">Original quotation</p><blockquote>{claim.quote}</blockquote><CitationViewer url={claim.url} citationId={claim.citation_id}/></ScrollReveal>)}</div>}
    <p className="ai-answer-disclaimer">{answer.message}</p>
  </section>;
}
