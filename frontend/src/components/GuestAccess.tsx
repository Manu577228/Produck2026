import { useEffect, useRef, useState } from "react";
import { API_URL, ensureGuestSession, resetGuestBootstrap } from "../api";

type HandsInstance = {
  setOptions: (options: Record<string, unknown>) => void;
  onResults: (cb: (results: { multiHandLandmarks?: Array<Array<{x:number;y:number;z:number}>> }) => void) => void;
  send: (input: {image: HTMLVideoElement}) => Promise<void>;
  close: () => void;
};
declare global { interface Window { Hands?: new (options: {locateFile: (file:string)=>string}) => HandsInstance } }

const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/";
function loadHands() {
  if (window.Hands) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CDN + "hands.js";
    script.crossOrigin = "anonymous";
    script.onload = () => window.Hands ? resolve() : reject(new Error("Hand tracking unavailable"));
    script.onerror = () => reject(new Error("Unable to load hand tracking"));
    document.head.appendChild(script);
  });
}
function openPalm(points: Array<{x:number;y:number;z:number}>) {
  if (points.length !== 21) return false;
  // Four fingers extended relative to their middle joints; thumb spread from index.
  const fingers = [[8,6],[12,10],[16,14],[20,18]];
  return fingers.every(([tip,pip]) => points[tip].y < points[pip].y - 0.025)
    && Math.hypot(points[4].x-points[8].x,points[4].y-points[8].y) > 0.16;
}

export default function GuestAccess() {
  const [session, setSession] = useState<string | null>(null);
  const [status, setStatus] = useState("Starting guest session…");
  const [camera, setCamera] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const tracker = useRef<HandsInstance | null>(null);
  const running = useRef(false);
  const streak = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    ensureGuestSession().then(() => fetch(`${API_URL}/v1/session`, {method:"POST",credentials:"include",signal:controller.signal}))
      .then(async r => { if (!r.ok) throw new Error("Session API unavailable"); return r.json(); })
      .then(data => { setSession(data.session_id); setStatus("Guest session ready"); })
      .catch(e => { if (e.name !== "AbortError") setStatus("Guest session unavailable — saved data is not private"); });
    return () => controller.abort();
  }, []);

  function stopCamera() {
    running.current = false;
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
    tracker.current?.close();
    tracker.current = null;
    setCamera(false);
  }
  useEffect(() => () => {
    running.current = false;
    stream.current?.getTracks().forEach(t => t.stop());
    tracker.current?.close();
  }, []);

  async function startCamera() {
    setStatus("Requesting camera permission…");
    try {
      await loadHands();
      const media = await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false});
      stream.current = media;
      if (!video.current) { media.getTracks().forEach(t => t.stop()); return; }
      video.current.srcObject = media;
      await video.current.play();
      const Hands = window.Hands;
      if (!Hands) throw new Error("Hand tracking unavailable");
      const hands = new Hands({locateFile:file=>CDN+file});
      tracker.current = hands;
      hands.setOptions({maxNumHands:1,modelComplexity:0,minDetectionConfidence:0.7,minTrackingConfidence:0.7});
      hands.onResults(results => {
        const detected = results.multiHandLandmarks?.some(openPalm) ?? false;
        streak.current = detected ? streak.current + 1 : 0;
        if (streak.current >= 8) { setUnlocked(true); setStatus("Open-palm gesture recognized"); stopCamera(); }
      });
      running.current = true;
      setCamera(true);
      setStatus("Hold an open palm toward the camera");
      const tick = async () => {
        if (!running.current || !video.current) return;
        try { await hands.send({image:video.current}); }
        catch { setStatus("Hand tracking stopped"); stopCamera(); return; }
        if (running.current) requestAnimationFrame(tick);
      };
      void tick();
    } catch(e) {
      stopCamera();
      setStatus(e instanceof Error ? e.message : "Camera unavailable");
    }
  }

  async function reset() {
    stopCamera();
    try {
      await fetch(`${API_URL}/v1/session`,{method:"DELETE",credentials:"include"});
      resetGuestBootstrap();
      await ensureGuestSession();
      const response = await fetch(`${API_URL}/v1/session`,{method:"POST",credentials:"include"});
      if (!response.ok) throw new Error("Could not restart guest session");
      const data = await response.json();
      setSession(data.session_id);
      setUnlocked(false);
      setStatus("New guest session ready");
    } catch { setStatus("Could not restart guest session"); }
  }

  return <section className="pl-guest-access" aria-label="Guest access">
    <span className="pl-guest-status" role="status">{status}</span>
    {session && <span title="Session identifier (not a login)">Guest · {session}</span>}
    {unlocked ? <span>Gesture unlocked ✓</span> : <button type="button" onClick={camera ? stopCamera : startCamera}>{camera ? "Stop camera" : "Open-palm unlock"}</button>}
    {session && <button type="button" onClick={reset}>New guest session</button>}
    <video ref={video} autoPlay playsInline muted className="pl-gesture-video" style={{display: camera ? "block" : "none"}} aria-label="Camera preview" />
    <small>Gesture unlock is a convenience demo, not identity verification. Camera frames are processed locally by the hand-tracking library.</small>
  </section>;
}
