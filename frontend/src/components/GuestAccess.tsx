import { useEffect, useRef, useState } from "react";
import { API_URL, ensureGuestSession, resetGuestBootstrap } from "../api";

type Point = { x: number; y: number; z: number };
type HandsInstance = {
  setOptions: (options: Record<string, unknown>) => void;
  onResults: (cb: (results: { multiHandLandmarks?: Point[][] }) => void) => void;
  send: (input: { image: HTMLVideoElement }) => Promise<void>;
  close: () => void;
};
declare global { interface Window { Hands?: new (options: { locateFile: (file: string) => string }) => HandsInstance } }
const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/";
let loadingHands: Promise<void> | null = null;
function loadHands() {
  if (window.Hands) return Promise.resolve();
  if (!loadingHands) loadingHands = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CDN + "hands.js";
    script.onload = () => window.Hands ? resolve() : reject(new Error("Hand tracking could not start"));
    script.onerror = () => reject(new Error("Hand tracking library unavailable"));
    document.head.appendChild(script);
  }).catch(error => { loadingHands = null; throw error; });
  return loadingHands;
}
function extendedPalm(p: Point[]) {
  if (p.length !== 21) return false;
  // Compare distance from wrist instead of image y so rotated palms can work.
  const dist = (a: number, b: number) => Math.hypot(p[a].x-p[b].x, p[a].y-p[b].y);
  return [[8,6],[12,10],[16,14],[20,18]].every(([tip,pip]) => dist(tip,0) > dist(pip,0) * 1.12)
    && dist(4,17) > dist(3,17) * 1.08;
}
const HAND_CONNECTIONS: [number, number][] = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function ParticleHand({ points }: { points: Point[] }) {
  return <div className="pl-hand-field" role="img" aria-label="Live hand landmark particles">
    {points.length === 21 && <svg className="pl-hand-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{HAND_CONNECTIONS.map(([a,b])=><line key={a+"-"+b} x1={points[a].x*100} y1={points[a].y*100} x2={points[b].x*100} y2={points[b].y*100} stroke="#7ef3dc" strokeWidth=".45" opacity=".55" />)}</svg>}
    {points.map((p, i) => <i className="pl-hand-point" key={i}
      style={{left:`${p.x*100}%`,top:`${p.y*100}%`,opacity:0.65+Math.min(.35,Math.abs(p.z))}} />)}
    {!points.length && <span className="pl-hand-hint">Your hand appears here as particles</span>}
  </div>;
}
export default function GuestAccess() {
  const [session,setSession] = useState<string | null>(null);
  const [status,setStatus] = useState("Starting guest session…");
  const [camera,setCamera] = useState(false);
  const [unlocked,setUnlocked] = useState(false);
  const [points,setPoints] = useState<Point[]>([]);
  const [busy,setBusy] = useState(false);
  const [modal,setModal] = useState(false);
  const [verified,setVerified] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream|null>(null);
  const tracker = useRef<HandsInstance|null>(null);
  const running = useRef(false);
  const streak = useRef(0);
  const unlockedRef = useRef(false);

  useEffect(() => {
    let active = true;
    ensureGuestSession().then(() => fetch(`${API_URL}/v1/session`, {method:"POST",credentials:"include"}))
      .then(async r => { if (!r.ok) throw new Error("Guest session unavailable"); return r.json(); })
      .then(data => {
        if (!active) return;
        setSession(data.session_id);
        const stored = sessionStorage.getItem("proofline-gesture-session") === data.session_id;
        setUnlocked(stored); unlockedRef.current = stored;
        setStatus(stored ? "Gesture session unlocked" : "Guest session ready — scan your palm");
      }).catch(() => { if(active) setStatus("Guest session unavailable"); });
    return () => {active=false;};
  }, []);

  function stopCamera() {
    running.current=false;
    stream.current?.getTracks().forEach(t=>t.stop()); stream.current=null;
    tracker.current?.close(); tracker.current=null;
    setCamera(false); setPoints([]);
  }
  useEffect(() => () => {
    running.current=false;
    stream.current?.getTracks().forEach(t=>t.stop());
    tracker.current?.close();
  }, []);

  async function startCamera() {
    if (!session || running.current) return;
    setModal(true);setVerified(false);streak.current=0;
    setStatus("Requesting camera permission for hand landmarks…");
    try {
      await loadHands();
      const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false});
      stream.current=media;
      if(!video.current){media.getTracks().forEach(t=>t.stop());return;}
      video.current.srcObject=media;
      await video.current.play();
      const Hands=window.Hands;
      if(!Hands) throw new Error("Hand tracking unavailable");
      const hands=new Hands({locateFile:file=>CDN+file});
      tracker.current=hands;
      hands.setOptions({maxNumHands:1,modelComplexity:0,minDetectionConfidence:.7,minTrackingConfidence:.7});
      hands.onResults(result=>{
        if(!running.current) return;
        const detected=result.multiHandLandmarks?.[0] || [];
        setPoints(detected);
        streak.current=extendedPalm(detected)?streak.current+1:0;
        if(streak.current>=10 && !unlockedRef.current){
          unlockedRef.current=true;
          setUnlocked(true);setVerified(true);
          sessionStorage.setItem("proofline-gesture-session",session);
          setStatus("Verified — private guest session ready");
          // Close on the next frame, after the tracker has completed its callback.
          requestAnimationFrame(()=>stopCamera());
        }
      });
      running.current=true;setCamera(true);
      setStatus("Hold your open palm steady for a moment");
      const tick=async()=>{
        if(!running.current||!video.current)return;
        try{await hands.send({image:video.current});}
        catch{if(running.current){setStatus("Hand tracking stopped");stopCamera();}return;}
        if(running.current)requestAnimationFrame(tick);
      };
      void tick();
    } catch(e) {stopCamera();setStatus(e instanceof Error?e.message:"Camera unavailable");}
  }
  async function reset(){
    if(busy)return;setBusy(true);stopCamera();
    try{
      const ended=await fetch(`${API_URL}/v1/session`,{method:"DELETE",credentials:"include"});
      if(!ended.ok)throw new Error("Could not end session");
      resetGuestBootstrap();await ensureGuestSession();
      const response=await fetch(`${API_URL}/v1/session`,{method:"POST",credentials:"include"});
      if(!response.ok)throw new Error("Could not restart session");
      const data=await response.json();
      sessionStorage.removeItem("proofline-gesture-session");
      unlockedRef.current=false;setUnlocked(false);setSession(data.session_id);
      setStatus("New guest session — scan your palm");
      setModal(false);setVerified(false);
      window.dispatchEvent(new Event("proofline:session-reset"));
    }catch{setStatus("Could not restart guest session");}
    finally{setBusy(false);}
  }
  return <section className="pl-guest-access" aria-label="Guest gesture access">
    <span className="pl-guest-status" role="status">{status}</span>
    {session&&<span>Guest · {session}</span>}
    {unlocked?<span className="pl-gesture-unlocked">Palm verified for this tab ✓</span>
      :<button type="button" onClick={startCamera} disabled={!session}>{camera?"Stop hand scan":"Scan palm to unlock"}</button>}
    {session&&<button type="button" disabled={busy} onClick={reset}>New guest session</button>}
    <video ref={video} muted playsInline autoPlay className="pl-hidden-camera" aria-hidden="true" />

    <small>Your research stays linked to this browser's private guest cookie. Palm scanning is a gesture, not biometric identity verification.</small>
    {modal && <div className="pl-scan-backdrop" role="presentation"><div className="pl-scan-dialog" role="dialog" aria-modal="true" aria-labelledby="pl-scan-title">
      <button className="pl-scan-close" type="button" aria-label="Close palm scanner" onClick={()=>{stopCamera();setModal(false);}}>×</button>
      <div className="pl-scan-eyebrow">PROOFLINE · PRIVATE ACCESS</div>
      <h2 id="pl-scan-title">{verified ? "Verified" : "Palm gesture verification"}</h2>
      <p>{verified ? "Your existing private guest session is ready." : "Hold one open palm steady in front of your camera."}</p>
      <div className={"pl-scan-stage"+(verified?" is-verified":"")}>
        {verified ? <div className="pl-scan-success"><span aria-hidden="true">✓</span><strong>Verified</strong><small>Session unlocked</small></div> : <ParticleHand points={points}/>}
        {!verified && <span className="pl-scan-progress">{points.length===21 ? "Palm detected · hold steady" : camera ? "Looking for your hand…" : "Starting camera…"}</span>}
      </div>
      <p className="pl-scan-privacy">Camera frames are processed in your browser; hand landmarks are not saved. This gesture does not identify a returning person.</p>
      {verified ? <button className="pl-scan-primary" type="button" onClick={()=>setModal(false)}>Continue to Proofline</button> : <button className="pl-scan-primary" type="button" onClick={()=>{stopCamera();setModal(false);}}>Cancel scan</button>}
    </div></div>}
  </section>;
}
