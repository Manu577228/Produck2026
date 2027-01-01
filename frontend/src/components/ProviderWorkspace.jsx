import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL, apiFetch } from "../api";
import "./ProviderWorkspace.css";

const SERVICES = [
  { id: "tavily", name: "Tavily", purpose: "Web discovery and source extraction", route: "/search", label: "Open web search" },
  { id: "firecrawl", name: "Firecrawl", purpose: "Extract readable source content when supported", route: "/", label: "Open research" },
  { id: "github", name: "GitHub", purpose: "Inspect public repository metadata", fields: [["owner", "Owner", "facebook"], ["repo", "Repository", "react"]] },
  { id: "assemblyai", name: "AssemblyAI", purpose: "Transcribe publicly accessible audio", fields: [["audio_url", "Public HTTPS audio URL", "https://example.com/audio.mp3"]], billable: true },
  { id: "serper", name: "Serper", purpose: "Find web search leads", fields: [["query", "Search query", "FastAPI documentation"]] },
  { id: "coingecko", name: "CoinGecko", purpose: "Look up cryptocurrency market metadata", fields: [["coin_id", "Coin ID", "bitcoin"]] },
  { id: "exa", name: "Exa", purpose: "Semantic web discovery", fields: [["query", "Search query", "How do citation checks work?"]] },
  { id: "wikipedia", name: "Wikipedia", purpose: "Find encyclopedia summaries", fields: [["title", "Article title", "Python (programming language)"]] },
  { id: "crossref", name: "Crossref", purpose: "Discover scholarly publications and DOI links", fields: [["query", "Research topic", "retrieval augmented generation"]] },
];

export function providerRequest(id, values) {
  const q = encodeURIComponent;
  switch (id) {
    case "github":
      return { path: `/v1/produck/github/repositories/${q(values.owner)}/${q(values.repo)}` };
    case "assemblyai":
      return { path: "/v1/produck/assemblyai/transcripts", body: { audio_url: values.audio_url } };
    case "coingecko":
      return { path: `/v1/produck/coingecko/coins/${q(values.coin_id)}` };
    case "wikipedia":
      return { path: "/v1/produck/wikipedia/summary", body: { title: values.title } };
    case "serper":
    case "exa":
    case "crossref":
      return { path: `/v1/produck/${id}/search`, body: { query: values.query, limit: 5 } };
    default:
      throw new Error("Use the main research workflow for this service.");
  }
}

function cleanError(body, status) {
  const detail = body?.detail;
  if (typeof detail === "string") return detail.slice(0, 350);
  return `Request failed (HTTP ${status}).`;
}

function ProviderCard({ service, availability }) {
  const [values, setValues] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState("");
  const [transcript, setTranscript] = useState(null);
  const [confirmPaid, setConfirmPaid] = useState(false);
  const fields = service.fields || [];
  const unavailable = availability === false && service.id === "serper";
  const ready = fields.every(([key]) => typeof values[key] === "string" && values[key].trim().length > 0);
  async function run(event) {
    event.preventDefault();
    if (!ready || busy || unavailable || (service.billable && !confirmPaid)) return;
    setBusy(true); setError(""); setResult(null); setTranscript(null);
    try {
      const { path, body } = providerRequest(service.id, values);
      const response = await apiFetch(API_URL + path, body ? {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
      } : undefined);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(cleanError(data, response.status));
      setResult(data);
      if (service.id === "assemblyai") setReceipt(data.receipt || "");
    } catch (e) { setError(e instanceof Error ? e.message : "Provider unavailable."); }
    finally { setBusy(false); }
  }
  async function checkTranscript() {
    if (!result?.id || busy) return;
    setBusy(true); setError("");
    try {
      const response = await apiFetch(API_URL + `/v1/produck/assemblyai/transcripts/${encodeURIComponent(result.id)}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(cleanError(data, response.status));
      setTranscript(data);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not check transcript."); }
    finally { setBusy(false); }
  }
  return <article className="provider-card" data-provider={service.id}>
    <div className="provider-card-heading"><h2>{service.name}</h2><span className="provider-state">{availability === true ? "Listed in catalog" : availability === false ? "Not listed" : "Not verified"}</span></div>
    <p>{service.purpose}</p>
    {service.route ? <Link className="provider-link" to={service.route}>{service.label} →</Link> :
      <form onSubmit={run} className="provider-form">
        {fields.map(([key, label, placeholder]) => <label key={key}>{label}
          <input value={values[key] || ""} placeholder={placeholder} maxLength={key === "query" ? 300 : 2048}
            onChange={e => { setValues(old => ({ ...old, [key]: e.target.value })); setResult(null); setTranscript(null); setError(""); }} />
        </label>)}
        {service.billable && <label className="provider-consent"><input type="checkbox" checked={confirmPaid} onChange={e => setConfirmPaid(e.target.checked)} /> I understand transcription can incur provider charges.</label>}
        <button type="submit" disabled={!ready || busy || unavailable || (service.billable && !confirmPaid)}>{busy ? "Working…" : service.billable ? "Submit transcription" : "Try provider"}</button>
      </form>}
    {unavailable && <p className="provider-hint">Serper is not in the current Produck catalog. Use the main Tavily web search instead.</p>}
    {error && <p className="provider-error" role="alert">{error}</p>}
    {result && <section className="provider-result" aria-live="polite">
      <strong>Provider response</strong>
      {service.id === "assemblyai" ? <>
        <p>Transcript ID: {result.id} · Status: {result.status}</p>
        <button type="button" disabled={busy} onClick={checkTranscript}>Check transcript status</button>
        {transcript && <><p>Status: {transcript.status}</p>{transcript.text && <p className="provider-transcript">{transcript.text}</p>}</>}
        {receipt && <p className="provider-hint">Transcription receipt retained in this page only. Keep this tab open if you need to import the transcript later.</p>}
      </> : <pre>{JSON.stringify(result, null, 2)}</pre>}
    </section>}
  </article>;
}

export default function ProviderWorkspace() {
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  const [loading, setLoading] = useState(false);
  async function checkCatalog() {
    setLoading(true); setCatalogError("");
    try {
      const response = await apiFetch(API_URL + "/v1/produck/catalog");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(cleanError(data, response.status));
      if (!Array.isArray(data.services)) throw new Error("Unexpected provider catalog response.");
      setCatalog(data.services);
    } catch (e) { setCatalog(null); setCatalogError(e instanceof Error ? e.message : "Catalog unavailable."); }
    finally { setLoading(false); }
  }
  useEffect(() => { checkCatalog(); }, []);
  function listed(id) {
    if (!catalog) return null;
    return catalog.some(row => [row.slug, row.name].some(value => typeof value === "string" && value.toLowerCase() === id));
  }
  return <main className="shell provider-workspace">
    <header className="provider-intro"><p className="kicker">PROOFLINE · CONNECTED TOOLS</p><h1>Research providers</h1>
      <p>Explore nine provider adapters. Search and extraction belong to the main research flow; other tools can be tried here. Catalog listing is not proof of a working provider route.</p>
      <button type="button" onClick={checkCatalog} disabled={loading}>{loading ? "Checking…" : "Refresh catalog"}</button>
      {catalogError && <p role="status" className="provider-error">Catalog unavailable: {catalogError}. You can still try individual tools.</p>}
      {catalog && <p role="status">Catalog loaded: {catalog.length} indexed services. Provider availability and credentials must still be verified by a request.</p>}
    </header>
    <div className="provider-grid">{SERVICES.map(service => <ProviderCard key={service.id} service={service} availability={listed(service.id)} />)}</div>
    <p className="provider-hint">Results from provider searches and summaries are unverified leads, not independently verified citations. Use the main Research workflow to inspect and save source passages.</p>
  </main>;
}
