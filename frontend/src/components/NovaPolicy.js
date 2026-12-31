// A finite, deterministic guide driven by the app's real operation states.
// No LLM call, simulated progress, inferred source claim or cross-page context.
export const NOVA_WAIT_MS = 7000;

export const clips = {
  1: ["welcome", "Getting started"],
  2: ["tour", "Proofline overview"],
  3: ["ask-evidence", "Ask your saved sources"],
  4: ["web-search", "Discover web sources"],
  5: ["filters", "Refine a search"],
  6: ["inspect", "Inspect a source"],
  7: ["citation", "Check a citation"],
  8: ["saved-sources", "Use your evidence library"],
  9: ["no-evidence", "Find better evidence"],
  10: ["searching", "Research in progress"],
  11: ["success", "Review the evidence"],
  12: ["error", "Troubleshooting"],
  13: ["listening", "Voice input"],
  16: ["report", "Review a saved report"],
  18: ["demo-intro-judge", "Demo · Introduction"],
  19: ["demo-features", "Demo · Features"],
  20: ["demo-outro", "Demo · Closing"]
};

const quiet = (clip, title, message, action) => ({ mode: "quiet", clip, title, message, action });
const need = (clip, title, message, action) => ({ mode: "need", clip, title, message, action });
const milestone = (clip, title, message, action) => ({ mode: "milestone", clip, title, message, action });
const pending = (title, message) => ({ mode: "wait", clip: 10, title, message });
const count = value => Number.isFinite(value) ? Math.max(0, value) : 0;
const plural = (n, word) => `${count(n)} ${word}${count(n) === 1 ? "" : "s"}`;
const jump = (label, selector, targetId) => ({ label, selector, targetId });
const route = (label, to) => ({ label, to });
const statusAction = route("Check system status", "/backend-status");
const researchInput = jump("Return to question", "#research-question");
const searchInput = jump("Edit search", "[aria-label='Search query']");
const evidenceInput = jump("Refine question", "#question");

export function selectNovaEvent(events, pathname) {
  const local = events.filter(event => event.pathname === pathname);
  const dictation = local.find(event => event.event === "dictation");
  if (dictation) return dictation;
  // Pending work must suppress old, already-resolved explanations.
  const busy = local.filter(event => event.event.endsWith("-pending")).sort((a,b) => b.revision - a.revision);
  if (busy.length) return busy[0];
  return local.sort((a,b) => b.revision - a.revision)[0] || null;
}

export function defaultNovaEvent(pathname) {
  return {
    "/": "research-idle", "/search": "web-idle", "/evidence": "evidence-idle",
    "/saved-sources": "library-idle", "/backend-status": "status-idle"
  }[pathname] || "research-idle";
}

export function describeNova(event, facts = {}) {
  const passages = count(facts.passages), results = count(facts.results);
  const warnings = count(facts.warnings);
  const warningText = warnings ? " Review the evidence notes for limitations." : "";
  switch (event) {
    case "dictation": return { mode: "silent", clip: 13, title: "Listening to you", message: "NOVA stays silent while you use the microphone." };
    case "research-idle":
      return quiet(1, "Start with a question", "Ask Proofline a specific question. It searches saved evidence and, if enabled, discovers web sources. You can verify quotations before trusting an answer.", researchInput);
    case "research-pending":
      return pending("Research is still in progress", "Proofline is waiting for the research response. The duck indicates an active request; there is no confirmed completion estimate yet.");
    case "research-error":
      return need(12, "Research could not finish", "Your request did not complete. Check the API connection in System status, then retry. If web discovery is unavailable, you can still ask saved sources.", statusAction);
    case "research-web-error":
      return need(12, "Web discovery needs attention", `Web discovery reported an error.${passages ? ` You still have ${plural(passages,"saved passage")} to review.` : ""} Check the backend and Produck connector before retrying web search.`, statusAction);
    case "research-restored":
      return need(16, "This is a saved report", "You're viewing a historical snapshot, not a fresh web search. Its saved evidence can still be checked if the source exists. Run a new research question to refresh the report.", researchInput);
    case "research-unverified":
      return milestone(11, "Unverified AI answer", "The model answered from general knowledge. No citations were checked. Treat this answer as a starting point and verify important facts with sources.", jump("Read the answer", ".ai-answer-general"));
    case "research-empty":
      return need(9, results ? "Web pages found, but no saved evidence" : "No matching evidence", results
        ? `Proofline discovered ${plural(results,"web result")} but found no matching saved passages. Inspect a source to collect evidence before relying on its snippet.`
        : "Try a more specific or shorter question, or discover and inspect a relevant webpage first.",
        results ? jump("Find sources to inspect", ".research-web-heading") : route("Discover web sources", "/search"));
    case "research-ai-unavailable":
      return passages ? need(11, "Evidence is available; AI interpretation is not", `You have ${plural(passages,"saved passage")}.${facts.aiStatus ? ` The AI answer is not ready (${facts.aiStatus}).` : " The AI answer is unavailable."} Review the exact quotations. If needed, check the AI service before retrying.`, jump("Review saved evidence", ".research-passage")) : need(12, "AI provider unavailable", "The AI request failed. Read the provider diagnostic in the answer panel and check the configured free-tier provider.", statusAction);
    case "research-ready":
      return milestone(11, "Your evidence is ready", `${plural(passages,"saved passage")}, ${plural(results,"web result")}${facts.checked > 0 ? `, and ${plural(facts.checked,"checked citation")}` : ""}. Open a citation to verify the saved quotation; the interpretation is not proof by itself.${warningText}`, jump("Review the evidence", ".research-output"));
    case "web-idle":
      return quiet(4, "Discover useful sources", "Search the web for relevant pages. Inspect a result to collect exact matching passages rather than relying on a snippet.", searchInput);
    case "web-filter-idle":
      return quiet(5, "Refine your search", "Use role, publication date and number of results to narrow discovery. A date filter excludes known out-of-range dates; undated pages may still appear.", jump("Review date filter", "#freshness"));
    case "web-pending":
      return pending("Web search is still running", "Proofline is waiting for the discovery provider. Keep the current request open; there is no verified progress percentage.");
    case "web-invalid":
      return need(5, "Make your search more specific", "Enter at least three non-space characters before searching for sources.", searchInput);
    case "web-error":
      return need(12, "Web search could not finish", "Check the API and Produck connector, then retry. Your saved evidence remains available independently of web discovery.", statusAction);
    case "web-empty":
      return need(9, "No matching web results", facts.filtered
        ? "The date filter excludes pages with known dates outside its range. Undated candidates may still appear. Widen the date range, then try again."
        : "Try a shorter phrase or a different set of search terms.",
        facts.filtered ? jump("Change publication date", "#freshness") : searchInput);
    case "web-results":
      return milestone(6, "Web results are ready to inspect", `Found ${plural(results,"web result")}. A search snippet is only a lead. Inspect a result to retrieve and save supporting passages.`, jump("Inspect a result", ".search-results .inspect-button"));
    case "inspect-pending":
      return pending("Source extraction is still running", "Proofline is waiting for the selected source to return. Keep the current request open.");
    case "inspect-error":
      return need(12, "This source could not be inspected", "The page may be unavailable or extraction interrupted. Try Inspect Evidence again, or choose a different source.", jump("Return to the source", ".inspect-button", facts.targetId));
    case "inspect-empty":
      return need(9, "No matching passage in this source", "The extracted page did not contain a match for the question. Choose another result or use a more precise search term.", jump("Return to search", ".source-actions", facts.targetId));
    case "inspect-ready":
      return milestone(7, "The source has matching passages", `Extracted ${plural(passages,"matching passage")} from this source. Verify Citation compares an exact quotation with saved text.${warningText}`, jump("Review the extracted evidence", ".verify-button", facts.targetId));
    case "citation-pending":
      return pending("Citation comparison is still running", "Proofline is checking whether the quotation matches the saved extract. Wait for the verification result before treating it as verified.");
    case "citation-error":
      return need(12, "Citation could not be verified", "Do not treat the passage as verified. Its source may have been deleted or the comparison failed. Retry, or review the original source.", jump("Return to citation", ".verify-button", facts.targetId));
    case "citation-verified": {
      const range = Number.isFinite(facts.start) && Number.isFinite(facts.end) ? ` at characters ${facts.start.toLocaleString("en-US")}–${facts.end.toLocaleString("en-US")}` : "";
      return milestone(7, "Exact quotation verified", `This quotation matches the saved extract${range}. That confirms the stored text, not whether the claim is true or whether the live webpage has changed.`, jump("Review the verified citation", ".verified-citation", facts.targetId));
    }
    case "evidence-idle":
      return quiet(3, "Ask your evidence library", "Enter a focused question to search indexed passages from your saved sources. If there is no matching evidence, collect a relevant page first.", evidenceInput);
    case "evidence-pending":
      return pending("Evidence search is still running", "Proofline is waiting for matching passages from its indexed sources.");
    case "evidence-error":
      return need(12, "Evidence search could not finish", "Check the API connection and retry your question. The absence of a response is not evidence that the claim is false.", statusAction);
    case "evidence-empty":
      return need(9, "No matching saved passages", "Try a more focused question or add a relevant web source to your library.", route("Discover sources", "/search"));
    case "evidence-ready":
      return milestone(7, "Matching evidence found", `Found ${plural(passages,"matching passage")} in saved sources. Read the quotation, check the source, and verify its stored text.${warningText}`, jump("Review matching passages", ".evidence-list .verify-button"));
    case "library-idle":
      return quiet(8, "Your saved evidence library", `Manage ${plural(facts.sources,"saved source")}. Deleting a source also removes its indexed passages; historical reports may remain in your browser.`);
    case "library-pending":
      return pending("The library is still loading", "Proofline is waiting for saved sources. There is no confirmed completion estimate.");
    case "library-error":
      return need(12, "The library could not complete that action", "Check the backend and try refreshing your saved sources. Do not assume an unfinished deletion succeeded.", jump("Refresh your sources", ".library-refresh"));
    case "library-empty":
      return need(8, "Your evidence library is empty", "Discover a web page and use Inspect Evidence to save matching passages. You can then search those passages here.", route("Discover web sources", "/search"));
    case "status-offline":
      return need(12, "The backend is unreachable", "The health check failed. For local development, make sure Docker and Produck are running, then refresh the connection status.", jump("Refresh system status", ".backend-status-card .pl-primary"));
    case "status-pending":
      return pending("Checking your connection", "Proofline is waiting for the health response from the backend.");
    case "status-idle":
    default:
      return quiet(2, "Check Proofline’s connection", "System status checks whether the backend health endpoint responds. A healthy API does not prove every external provider is available.", jump("Refresh system status", ".backend-status-card .pl-primary"));
  }
}

export function novaHintKey(entry, advice) {
  if (!entry || advice.mode === "quiet" || advice.mode === "silent") return null;
  // Successful teachable moments occur only once per workflow in each app
  // session. A genuine new error / empty result can get its own prompt.
  return advice.mode === "milestone" ? `milestone:${entry.event}` : `${entry.token}:${entry.revision}:${entry.event}`;
}
