import { useEffect, useState } from "react";
import { API_URL, ensureGuestSession, resetGuestBootstrap } from "../api";

/** Decorative particle palm. No camera, face tracking or biometric authentication. */
function ParticlePalm({ active }: { active: boolean }) {
  const dots = Array.from({ length: 96 }, (_, i) => {
    const finger = i % 5;
    const band = Math.floor(i / 5);
    const x = finger * 16 + 18 + Math.sin(i * 2.3) * 5;
    const height = [42, 66, 73, 64, 47][finger];
    const y = band < 11 ? 93 - (band / 11) * height : 72 + (band - 11) * 3.1;
    return { x, y, delay: (i % 19) * 28 };
  });
  return <div className={`pl-particle-palm ${active ? "is-active" : ""}`} aria-hidden="true">
    <div className="pl-palm-glow" />
    {dots.map((dot, i) => <i key={i} className="pl-palm-dot"
      style={{ left: `${dot.x}%`, top: `${dot.y}%`, animationDelay: `${dot.delay}ms` }} />)}
  </div>;
}

export default function GuestAccess() {
  const [session, setSession] = useState<string | null>(null);
  const [status, setStatus] = useState("Starting guest session…");
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    ensureGuestSession()
      .then(() => fetch(`${API_URL}/v1/session`, { method: "POST", credentials: "include" }))
      .then(async response => { if (!response.ok) throw new Error("Session unavailable"); return response.json(); })
      .then(data => { if (mounted) { setSession(data.session_id); setStatus("Guest session ready"); } })
      .catch(() => { if (mounted) setStatus("Guest session unavailable — saved data is not private"); });
    return () => { mounted = false; };
  }, []);

  function animateUnlock() {
    setUnlocked(value => !value);
    setStatus(unlocked ? "Particle palm locked" : "Particle palm activated");
  }

  async function reset() {
    if (busy) return;
    setBusy(true);
    try {
      const ended = await fetch(`${API_URL}/v1/session`, { method: "DELETE", credentials: "include" });
      if (!ended.ok) throw new Error("Could not end session");
      resetGuestBootstrap();
      await ensureGuestSession();
      const response = await fetch(`${API_URL}/v1/session`, { method: "POST", credentials: "include" });
      if (!response.ok) throw new Error("Could not restart session");
      const data = await response.json();
      setSession(data.session_id);
      setUnlocked(false);
      setStatus("New guest session ready");
      window.dispatchEvent(new Event("proofline:session-reset"));
    } catch {
      setStatus("Could not restart guest session");
    } finally {
      setBusy(false);
    }
  }

  return <section className="pl-guest-access" aria-label="Guest access">
    <ParticlePalm active={unlocked} />
    <span className="pl-guest-status" role="status">{status}</span>
    {session && <span title="Guest session, not an account">Guest · {session}</span>}
    <button type="button" onClick={animateUnlock} aria-pressed={unlocked}>
      {unlocked ? "Reset particle palm" : "Animate particle palm"}
    </button>
    {session && <button type="button" disabled={busy} onClick={reset}>New guest session</button>}
    <small>Particle animation only. No camera, face scanning or biometric verification. Guest session security is handled separately.</small>
  </section>;
}
