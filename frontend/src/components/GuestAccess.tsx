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
  const scanActive = useRef(false);
  const scanAttempt = useRef(0);
  const holdStarted = useRef<number|null>(null);
  const scanStarted = useRef(0);
  const [progress,setProgress] = useState(0);
  const [toast,setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout>|null>(null);
  const quack = useRef<HTMLAudioElement|null>(null);
  const SCAN_TIMEOUT_MS = 15000;
  const HOLD_MS = 3000;
  function fail(message:string){
    stopCamera();setModal(false);setStatus("Palm verification failed");setToast(message);
    if(toastTimer.current)clearTimeout(toastTimer.current);
    toastTimer.current=setTimeout(()=>setToast(""),4500);
  }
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

  function releaseCamera() {
    scanActive.current=false;
    scanAttempt.current++;
    running.current=false;
    stream.current?.getTracks().forEach(t=>t.stop()); stream.current=null;
    if(video.current) video.current.srcObject=null;
    const currentTracker=tracker.current; tracker.current=null;
    if(currentTracker){try{void Promise.resolve(currentTracker.close()).catch(()=>{});}catch{/* already closed */}}
  }
  function stopCamera() {
    releaseCamera();
    setCamera(false); setPoints([]);
  }
  function cancelScan() {
    stopCamera(); setModal(false);
    setStatus(unlockedRef.current ? "Verified — private guest session ready" : "Guest session ready — scan your palm");
  }
  useEffect(() => () => {
    if(toastTimer.current)clearTimeout(toastTimer.current);
    releaseCamera();
  }, []);

  async function startCamera() {
    if (!session || scanActive.current || busy) return;
    scanActive.current=true;
    const attempt=++scanAttempt.current;
    const isActive=()=>scanActive.current && scanAttempt.current===attempt;
    setModal(true);setVerified(false);setProgress(0);holdStarted.current=null;
    setStatus("Requesting camera permission for hand landmarks…");
    try {
      if(!navigator.mediaDevices?.getUserMedia) throw new Error("Camera is unavailable. You can still use Proofline research.");
      await loadHands();
      if(!isActive())return;
      const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false});
      // A delayed permission response must never reactivate a cancelled scan.
      if(!isActive() || !video.current){
        media.getTracks().forEach(t=>t.stop());
        if(isActive())throw new Error("Camera preview is unavailable");
        return;
      }
      stream.current=media;
      video.current.srcObject=media;
      await video.current.play();
      if(!isActive())return;
      const Hands=window.Hands;
      if(!Hands) throw new Error("Hand tracking unavailable");
      const hands=new Hands({locateFile:file=>CDN+file});
      tracker.current=hands;
      hands.setOptions({maxNumHands:1,modelComplexity:0,minDetectionConfidence:.7,minTrackingConfidence:.7});
      hands.onResults(result=>{
        if(!isActive() || !running.current) return;
        const detected=result.multiHandLandmarks?.[0] || [];
        setPoints(detected);
        const now=performance.now();
        if(extendedPalm(detected)){
          if(holdStarted.current===null)holdStarted.current=now;
          setProgress(Math.min(100,Math.floor((now-holdStarted.current)/HOLD_MS*100)));
        } else {holdStarted.current=null;setProgress(0);}
        if(now-scanStarted.current>SCAN_TIMEOUT_MS && !unlockedRef.current){
          fail("Palm not verified. Keep your open palm visible and try again.");
          return;
        }
        if(holdStarted.current!==null && now-holdStarted.current>=HOLD_MS && !unlockedRef.current){
          unlockedRef.current=true;
          setUnlocked(true);setVerified(true);
          sessionStorage.setItem("proofline-gesture-session",session);
          setStatus("Verified — private guest session ready");
          if(quack.current){quack.current.currentTime=0;void quack.current.play().catch(()=>{});}
          // Close on the next frame, after the tracker has completed its callback.
          requestAnimationFrame(()=>{if(isActive())stopCamera();});
        }
      });
      scanStarted.current=performance.now();
      running.current=true;setCamera(true);
      setStatus("Hold your open palm steady for a moment");
      const tick=async()=>{
        if(!isActive()||!running.current||!video.current)return;
        try{await hands.send({image:video.current});}
        catch{if(isActive()&&running.current)fail("Hand tracking failed. Please try again.");return;}
        if(isActive()&&running.current)requestAnimationFrame(tick);
      };
      void tick();
    } catch(e) {if(isActive())fail(e instanceof Error?e.message:"Camera unavailable");}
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
      :<button type="button" onClick={camera?cancelScan:startCamera} disabled={!session||busy}>{camera?"Stop hand scan":"Scan palm to unlock"}</button>}
    {session&&<button type="button" disabled={busy} onClick={reset}>New guest session</button>}
    <video ref={video} muted playsInline autoPlay className="pl-hidden-camera" aria-hidden="true" />
    <audio ref={quack} preload="auto" src={`${import.meta.env.BASE_URL}quack_5.mp3`} />
    {toast && <div className="pl-scan-toast" role="alert">{toast}</div>}

    <small>Your research stays linked to this browser's private guest cookie. Palm scanning is a gesture, not biometric identity verification.</small>
    {modal && <div className="pl-scan-backdrop" role="presentation"><div className="pl-scan-dialog" role="dialog" aria-modal="true" aria-labelledby="pl-scan-title">
      <button className="pl-scan-close" type="button" aria-label="Close palm scanner" onClick={cancelScan}>×</button>
      <div className="pl-scan-eyebrow">PROOFLINE · PRIVATE ACCESS</div>
      <h2 id="pl-scan-title">{verified ? "Verified" : "Palm gesture verification"}</h2>
      <p>{verified ? "Your existing private guest session is ready." : "Hold one open palm steady in front of your camera."}</p>
      <div className={"pl-scan-stage"+(verified?" is-verified":"")}>
        {verified ? <div className="pl-scan-success"><span aria-hidden="true">✓</span><strong>Verified</strong><small>Session unlocked</small></div> : <ParticleHand points={points}/>}
        {!verified && <div className="pl-scan-progress"><span>{progress>0 ? `Verifying palm · ${Math.ceil((100-progress)*3/100)}s` : camera ? "Show your open palm to begin" : "Starting camera…"}</span><div className="pl-scan-progress-track"><div style={{width:`${progress}%`}} /></div></div>}
      </div>
      <p className="pl-scan-privacy">Camera frames are processed in your browser; hand landmarks are not saved. This gesture does not identify a returning person.</p>
      {verified ? <button className="pl-scan-primary" type="button" onClick={()=>setModal(false)}>Continue to Proofline</button> : <button className="pl-scan-primary" type="button" onClick={cancelScan}>Cancel scan</button>}
    </div></div>}
  </section>;
}
