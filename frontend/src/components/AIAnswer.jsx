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
  // Some providers return Markdown with escaped punctuation and HTML-space entities.
  // Normalize presentation only; keep the original answer untouched for copying.
  const normalized = String(text ?? "")
    .replace(/\\r\\n?/g, "\\n")
    .replace(/&(?:#x20|#32|nbsp);/gi, " ")
    .replace(/\\\\([\\\\`*_{}\\[\\]()#+.!|>~-])/g, "$1")
    .replace(/(^|\\n)\\s*\\d+\\.\\s+(?=\\S)/g, "const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");");
  const lines = normalized.split("\\n");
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
      const ordered = Boolean(item[1]);
      const items = [];
      const indent = line.match(/^\\s*/)[0].length;
      while (i < lines.length) {
        const current = lines[i];
        if (!current.trim()) {
          if (i + 1 < lines.length && /^\\s*(?:\\d+[.)]|[-+*])\\s+/.test(lines[i + 1])) { i++; continue; }
          break;
        }
        const match = current.match(list);
        const currentIndent = current.match(/^\\s*/)[0].length;
        if (!match || currentIndent !== indent || Boolean(match[1]) !== ordered) break;
        i++;
        const children = [];
        while (i < lines.length) {
          const next = lines[i];
          if (!next.trim()) {
            if (i + 1 < lines.length && lines[i + 1].match(/^\\s*/)[0].length > indent) { i++; continue; }
            break;
          }
          const nextIndent = next.match(/^\\s*/)[0].length;
          if (nextIndent <= indent) break;
          children.push(next.slice(Math.min(nextIndent, indent + 2)));
          i++;
        }
        items.push({ label: match[3], children });
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(<Tag key={start} {...(ordered ? {start:Number(item[1])} : {})} style={{...blockStyle,paddingInlineStart:"1.5em",listStyleType:ordered?"decimal":"disc"}}>{items.map((x,j)=><li key={j} style={{margin:".4em 0",lineHeight:1.7}}>{inlineMarkdown(x.label)}{x.children.length > 0 && <MarkdownAnswer text={x.children.join("\\n")} />}</li>)}</Tag>);
      continue;
    }

