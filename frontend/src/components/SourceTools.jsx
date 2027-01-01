import { VideoSource } from "./MediaTools";
import { useState } from "react";
import { Link } from "react-router-dom";
import { lookup, request } from "./sourceLookup";
import "./SourceTools.css";

const modes = {
  Papers: ["Crossref","retrieval augmented generation"],
  Studies: ["OpenAlex","retrieval augmented generation"],
  Discussions: ["Hacker News","https://news.ycombinator.com/item?id=8863"],
  Video: ["Supadata",""],
  Background: ["Wikipedia","Machine learning"],
  "Similar pages": ["Exa","How do vector databases work?"],
  "Web leads": ["Serper","vector databases"],
  Code: ["GitHub","facebook/react"],
  Markets: ["CoinGecko","bitcoin"]
};

export function SourceTools({query, expanded=false}) {
  const [kind,setKind] = useState("Papers");
  const [custom,setCustom] = useState(null);
  const [direct,setDirect] = useState(true);
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState(null);
  const [name,example] = modes[kind];
  const term = custom ?? (["Code","Markets","Discussions","Video"].includes(kind) ? "" : query.trim().replace(/^(what (is|are)|who (is|was)) /i,"").replace(/\?$/,"").slice(0,300));
  async function compare() {
    if (busy) return;
    const topic = term.trim();
    setBusy(true);
    setResult(null);
    try {
      const groups = await Promise.all(["Papers","Background","Similar pages"].map(async mode=>{
        try {
          const data = await lookup(mode,topic,direct);
          return {...data,rows:data.rows.slice(0,2)};
        } catch {
          return {via:modes[mode][0]+" unavailable",rows:[]};
        }
      }));
      setResult({term:topic, via:"Source comparison", groups,
        rows:groups.flatMap(group=>group.rows.map(row=>({...row,via:group.via})))});
    } finally { setBusy(false); }
  }
  async function run(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult(null);
    try { setResult({...await lookup(kind,term.trim(),direct),term}); }
    catch (error) { setResult({error:error.message}); }
    finally { setBusy(false); }
  }
  return <details className="pl-sources" open={expanded}>
    <summary>Explore related sources <span>Papers · Discussions · Video · Web · Code · Markets</span></summary>
    <div className="pl-source-types" style={{marginTop:14}}>{Object.keys(modes).map(key=>
        <button type="button" key={key} disabled={busy} aria-pressed={key===kind}
          onClick={()=>{setKind(key);setResult(null);setCustom(null);}}>{key}</button>)}</div>
      {kind==="Video" ? <VideoSource/> : <form onSubmit={run}>
      <div className="pl-source-entry">
        <input aria-label={name+" lookup"} placeholder={example} disabled={busy} value={term}
          onChange={e=>{setCustom(e.target.value);setResult(null);}} maxLength={300} required />
        <button disabled={busy || !term.trim()}>{busy ? "Looking up…" : "Find with "+name}</button>
      </div>
      <small>Via Produck{kind==="Papers" && " · OpenAlex can substitute for Crossref"} · <button className="pl-example" type="button" disabled={busy} onClick={()=>{setCustom(example);setResult(null);}}>Use “{example}”</button></small>
      {["Serper","Exa"].includes(name) ? <small>Web search may retry with Tavily if {name} is unavailable.</small> :
        <label><input type="checkbox" checked={direct} disabled={busy} onChange={e=>setDirect(e.target.checked)} /> Allow direct {kind==="Papers" ? "Crossref and Wikipedia lookups" : name+" lookup"} if Produck has no results</label>}
      {kind==="Papers" && <div className="pl-compare">
        <button type="button" disabled={busy || term.trim().length<3} onClick={compare}>Compare sources</button>
        <small>Search Crossref, Wikipedia and Exa together. OpenAlex can supply papers if Crossref is unavailable. Tavily can fill in if Exa is unavailable.</small>
      </div>}
    </form>}
    <div aria-live="polite">
      {result?.error && <p role="alert">{result.error}</p>}
      {result?.rows && <>
        <p><b>{result.via}</b> · {result.rows.length ? "Unverified leads for “"+result.term+"”" : "No matches. Try a broader term."}</p>
        {result.groups && <ul>{result.groups.map(g=><li key={g.via}>{g.via} · {g.rows.length} shown</li>)}</ul>}
        {result.rows.map((row,i)=><article key={i}>
          {row.via && <small>{row.via}</small>}
          <a href={row.url} target="_blank" rel="noopener noreferrer">{row.title} ↗</a>
          <p>{row.snippet}</p>
          <Link to="/search" state={{lead:row.title.slice(0,350)}}>Find supporting passages →</Link>
        </article>)}
      </>}
    </div>
  </details>;
}

const transcripts = "/v1/produck/assemblyai/transcripts";
export function AudioSource({refresh}) {
  const [job,setJob] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [consent,setConsent] = useState(false);
  async function run(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (!job && consent) {
        const check = await request("/v1/produck/assemblyai/availability", undefined, 30000).catch(()=>null);
        if (!check?.routes_found) throw new Error("No transcription submitted");
        setJob(await request(transcripts,{audio_url:fields.get("url")},65000));
      } else if (job) {
        const path = transcripts+"/"+encodeURIComponent(job.id);
        if (!job.text) setJob({...job,...await request(path,undefined,65000)});
        else {
          await request(path+"/evidence",{receipt:job.receipt,question:fields.get("question")},65000);
          setJob({...job,saved:true});
          refresh();
        }
      }
    } catch (err) { setError(err.message==="No transcription submitted" ? "Produck could not find both audio routes. No recording submitted." : job ? "Could not update this transcript. Try again." : "Submission unconfirmed. Check AssemblyAI before retrying to avoid duplicate charges."); }
    finally { setBusy(false); }
  }
  return <details className="pl-sources">
    <summary>Add audio evidence <span>Transcribe a public recording with AssemblyAI via Produck</span></summary>
    <form onSubmit={run}>
      {!job && <small>Produck checks both transcription routes before submission. A listed route can still require provider access.</small>}
      {!job ? <>
        <input type="url" pattern="https://.+" name="url" aria-label="Public audio URL" placeholder="https://example.com/interview.mp3" required disabled={busy} maxLength={2048}/>
        <label><input type="checkbox" required checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> I have permission to share this recording and accept possible transcription charges.</label>
      </> : <div aria-live="polite">
        <strong>{job.saved ? "Transcript saved" : "AssemblyAI · "+job.status}</strong>
        {!job.saved && <p>Keep this page open until saved. Review the transcript against the original audio.</p>}
        {job.text && !job.saved && <><p className="pl-transcript">{job.text}</p><input required minLength={3} name="question" aria-label="Research question for transcript" placeholder="What should we look for in this transcript?" /></>}
      </div>}
      {!job?.saved && job?.status !== "error" && <button disabled={busy || (!job && !consent)}>{busy ? "Working…" : !job ? "Submit recording" : job.text ? "Save transcript as evidence" : "Check transcription"}</button>}
      {(job?.saved || job?.status==="error") && <button type="button" onClick={()=>{setJob(null);setConsent(false);}}>Add another recording</button>}
      {error && <p role="alert">{error}</p>}
    </form>
  </details>;
}
