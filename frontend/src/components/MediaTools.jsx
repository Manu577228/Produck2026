import { useEffect, useState } from "react";
import { API_URL, apiFetch } from "../api";
import { request } from "./sourceLookup";
import "./SourceTools.css";

function videoId(value) {
  const raw=value.trim();
  if (/^[\w-]{11}$/.test(raw)) return raw;
  try {
    const u=new URL(raw);
    if (u.protocol!=="https:") return null;
    const id=u.hostname==="youtu.be" ? u.pathname.slice(1) :
      ["www.youtube.com","youtube.com","m.youtube.com"].includes(u.hostname) ?
        (u.pathname==="/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)$/)?.[1]) : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

export function VideoSource() {
  const [url,setUrl]=useState("");
  const [record,setRecord]=useState(null);
  const [busy,setBusy]=useState(false);
  const [consent,setConsent]=useState(false);
  const [message,setMessage]=useState("");
  const [saved,setSaved]=useState(false);
  async function run(e) {
    e.preventDefault();
    if (!consent || busy || saved || !videoId(url)) return;
    setMessage("");setBusy(true);
    try {
      if (!record) {
        const data=await request("/v1/produck/supadata/transcript",{video_id:videoId(url),consent},65000);
        setRecord({title:data.title,content:data.content,url:data.url});
      } else {
        await request("/v1/sources",record,30000);
        setSaved(true);setMessage("Captions saved. Search your evidence to check quotations.");
      }
    } catch {
      setMessage(record?"Could not save the captions.":"No captions received. Check video access, existing captions and provider availability before retrying.");
    } finally {setBusy(false);}
  }
  return <form onSubmit={run}>
    <label>Public YouTube link or video ID
      <input type="text" placeholder="https://www.youtube.com/watch?v=…" value={url} disabled={busy} maxLength={512}
        onChange={e=>{setUrl(e.target.value);setSaved(false);setRecord(null);setConsent(false);setMessage("");}}/>
    </label>
    {url && !videoId(url) && <small>Enter a valid YouTube link or 11-character video ID.</small>}
    {!record && <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> I can share this video with Supadata via Produck and accept possible usage charges. Request existing captions only.</label>}
    {record && <><b>Produck / Supadata · Check captions against the original recording</b><p className="pl-transcript">{record.content}</p></>}
    {!saved && <button disabled={!consent || busy || !videoId(url)}>{busy?"Working…":record?"Save captions to library":"Get captions with Supadata"}</button>}
    <span role="status">{message}</span>
  </form>;
}

export function Narration({text}) {
  const [src,setSrc]=useState("");
  const [busy,setBusy]=useState(false);
  const [consent,setConsent]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>()=>{if(src) URL.revokeObjectURL(src);},[src]);
  async function speak(){
    if(!consent || busy || src)return;
    setBusy(true);setError("");
    try {
      const res=await apiFetch(API_URL+"/v1/produck/elevenlabs/speech",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({text:text.slice(0,800),consent}),signal:AbortSignal.timeout(65000)
      });
      if(!res.ok || !res.headers.get("content-type")?.startsWith("audio/mpeg"))throw Error();
      setSrc(URL.createObjectURL(await res.blob()));
    } catch {setError("No audio received. Check provider usage before retrying.");}
    finally {setBusy(false);}
  }
  return <details className="pl-sources"><summary>Listen to {text.length>800?"an answer preview":"the answer"} · ElevenLabs</summary>
    {src ? <audio controls src={src} style={{maxWidth:"100%"}} onError={()=>setError("Audio playback unavailable.")}/> :
      <><label><input type="checkbox" disabled={busy} checked={consent} onChange={e=>setConsent(e.target.checked)}/> Send up to 800 characters to ElevenLabs via Produck. I accept possible usage charges.</label>
      <button type="button" disabled={!consent || busy || text.length<3} onClick={speak}>{busy?"Preparing audio…":"Generate narration"}</button></>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
