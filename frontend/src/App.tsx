import AppIcon from "./components/AppIcon";
import QuackLoader, { QuackMark } from "./components/QuackLoader";
import { API_URL, apiFetch } from "./api";
import EditorialHero from "./components/EditorialHero";
import CitationViewer from "./components/CitationViewer";
import { ScrollReveal, SourceDomain, EvidenceMetadata, EvidenceNotes, safeSourceUrl } from "./components/ResultPresentation";
import { Link } from "react-router-dom";
import { useNovaGuide } from "./components/Nova";
import { FormEvent, useState } from 'react'

type Evidence = {
  citation_id: string
  source_id: string
  title: string
  url: string
  published_at: string | null
  freshness: string
  passage: string
  score: number
  warnings: string[]
}

type Answer = {
  question: string
  summary: string
  evidence: Evidence[]
  warnings: string[]
}

export default function App() {
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useNovaGuide(busy ? "evidence-pending" : error ? "evidence-error" : answer ? (answer.evidence.length ? "evidence-ready" : "evidence-empty") : "evidence-idle", answer ? { passages: answer.evidence.length, warnings: answer.warnings.length } : {})

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim() || busy) return
    setBusy(true)
    setError('')
    setAnswer(null)
    try {
      const response = await apiFetch(`${API_URL}/v1/answer`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, limit: 8 }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(body.detail ?? `Request failed (${response.status})`)
      }
      setAnswer(await response.json())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reach the API')
      setAnswer(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="shell">
      

      <EditorialHero kind="evidence" eyebrow="Citation-backed research" title={<>Find the answer.<br /><span className="pl-highlight">Keep the evidence.</span></>} description="Ask across your indexed sources. See the exact passage, its origin, its freshness and relevance." />

      <form className="search-box" onSubmit={search}>
        <label htmlFor="question">What do you need to know?</label>
        <div className="search-row">
          <input id="question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a question about your sources…" />
          <button type="submit" disabled={busy || !question.trim()}>{busy ? <QuackMark /> : <AppIcon name="search" />} {busy ? 'Searching…' : 'Find evidence'} <AppIcon name="external" size={16} /></button>
        </div>
        <div className="search-foot"><span><AppIcon name="database" size={16} /> Evidence from indexed pages</span><span><AppIcon name="shield" size={16} /> Passage-level citations</span></div>
      </form>

      {error && <p className="notice error" role="alert">{error}</p>}
      {busy && <QuackLoader title="Quacking through your evidence…" detail="Matching the question against indexed passages." />}
      {!answer && !error && !busy && <section className="empty"><div className="empty-symbol"><AppIcon name="book" size={24} /></div><div><h2>Your evidence will show up here</h2><p>Find and inspect a web source first, then ask a question about your library.</p><Link className="pl-empty-link" to="/search">Discover sources <AppIcon name="next" size={16} /></Link></div></section>}

      {answer && <section className="results" aria-live="polite">
        <div className="result-heading"><div><p className="kicker">Evidence report</p><h2>{answer.question}</h2></div><span className="result-count">{answer.evidence.length} {answer.evidence.length === 1 ? "passage" : "passages"}</span></div>
        <p className="summary">{answer.summary}</p>
        <EvidenceNotes warnings={answer.warnings} title="Research limitations" />
        <div className="evidence-list">
          {answer.evidence.map((item) => <ScrollReveal className="evidence pl-result-card" key={item.citation_id}>
            <div className="pl-source-topline"><SourceDomain url={item.url}/><span className="score">Fit {Math.round(item.score * 100)}%</span></div>
            <h3>{item.title}</h3>
            <EvidenceMetadata id={item.citation_id} freshness={item.freshness}/>
            <p className="pl-quote-label">Exact source quotation</p><blockquote>{item.passage}</blockquote>
            <div className="source-row">{safeSourceUrl(item.url) && <a href={safeSourceUrl(item.url)} target="_blank" rel="noreferrer">Open original source <AppIcon name="external" size={15} /></a>}<span>{item.published_at ?? 'Publication date unknown'}</span></div>
            <CitationViewer url={item.url} citationId={item.citation_id} />
            <EvidenceNotes warnings={item.warnings}/>
          </ScrollReveal>)}
        </div>
      </section>}

    </main>
  )
}
