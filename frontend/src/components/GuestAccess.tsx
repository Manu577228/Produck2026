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
function ParticleHand({ points }: { points: Point[] }) {
  return <div className="pl-hand-field" role="img" aria-label="Live hand landmark particles">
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
          setUnlocked(true);
          sessionStorage.setItem("proofline-gesture-session",session);
          setStatus("Palm recognized — session interface unlocked");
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
      window.dispatchEvent(new Event("proofline:session-reset"));
    }catch{setStatus("Could not restart guest session");}
    finally{setBusy(false);}
  }
  return <section className="pl-guest-access" aria-label="Guest gesture access">
    <span className="pl-guest-status" role="status">{status}</span>
    {session&&<span>Guest · {session}</span>}
    {unlocked?<span className="pl-gesture-unlocked">Palm verified for this tab ✓</span>
      :<button type="button" onClick={camera?stopCamera:startCamera} disabled={!session}>{camera?"Stop hand scan":"Scan palm to unlock"}</button>}
    {session&&<button type="button" disabled={busy} onClick={reset}>New guest session</button>}
    <video ref={video} muted playsInline autoPlay className="pl-hidden-camera" aria-hidden="true" />
    {camera&&<ParticleHand points={points}/>}
    <small>Only hand landmarks are shown as particles; no face recognition or camera preview. This is a gesture-based interface unlock, not secure identity authentication.</small>
  </section>;
}
