import AppIcon from "./AppIcon";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import "./Nova.css";

const root = import.meta.env.BASE_URL + "nova/";
const guides = {
  1: ["welcome", "Meet Nova", "Start with a question or take a quick tour of Proofline."],
  2: ["tour", "Take a tour", "Explore research, web search and your saved library."],
  3: ["ask-evidence", "Ask your sources", "Ask a specific question about material you’ve saved."],
  4: ["web-search", "Search the web", "Discover pages, then inspect a result for evidence."],
  5: ["filters", "Narrow your search", "Choose a role and date range to refine the results."],
  6: ["inspect", "Inspect a result", "Open a result to find passages that match your question."],
  7: ["citation", "Verify a citation", "Compare the original quotation with the saved source text."],
  8: ["saved-sources", "Your saved sources", "Find and manage the pages in your library."],
  9: ["no-evidence", "No matching evidence", "Try a shorter question or add a relevant source."],
  10: ["searching", "Research in progress", "Wait for results before submitting another question."],
  11: ["success", "Review the evidence", "Read the passages before relying on the answer."],
  12: ["error", "Troubleshooting", "Read the message on the page and check your connection."],
  13: ["listening", "Voice input", "Use the microphone, then submit your finished question."],
  14: ["goodbye", "Finish your session", "Check your research history before you go."],
  16: ["report", "Save a report", "Use Print / Save as PDF at the end of a report."],
  17: ["goodbye", "Wrap up with Nova", "Come back to your saved sources for your next question."],
  18: ["demo-intro-judge", "Demo · Introduction", "Part 1 of 3 · Meet Proofline."],
  19: ["demo-features", "Demo · Features", "Part 2 of 3 · Explore the workflow."],
  20: ["demo-outro", "Demo · Closing", "Part 3 of 3 · Finish the demo."]
};
const next = {1:2,2:3,3:4,4:5,5:6,6:7,7:8,8:16,9:3,10:6,11:6,12:2,13:3,14:1,16:17,17:1,18:19,19:20,20:1};
const paths = {"/":1,"/search":4,"/evidence":3,"/saved-sources":8,"/backend-status":12};
export function useNovaGuide(id) {
  useEffect(() => {
    if (id) window.dispatchEvent(new CustomEvent("proofline:guide", {detail:id}));
  }, [id]);
}
export default function Nova() {
  const {pathname} = useLocation();
  return <Guide key={pathname} initial={paths[pathname] || 2} />;
}
function Guide({initial}) {
  const [cue,setCue] = useState(initial);
  const [clip,setClip] = useState(0);
  const [muted,setMuted] = useState(false);
  const [failed,setFailed] = useState(false);
  const [mic,setMic] = useState(false);
  const launch = useRef(null);
  const close = useRef(null);
  const video = useRef(null);
  const info = guides[clip || cue];
  const reduced = useReducedMotion();
  const [topics,setTopics] = useState(false);
  const trigger = useRef(null);
  const panel = useRef(null);
  useEffect(()=>{
    if (!topics) return;
    function outside(e) {
      if (!panel.current?.contains(e.target)) setTopics(false);
    }
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[topics]);
  function show(id) {
    setTopics(false);
    setFailed(false);
    if (id === clip && video.current) {
      video.current.currentTime = 0;
      video.current.play().catch(() => {});
    }
    setClip(id);
  }
  function dismiss() {
    setTopics(false);
    video.current?.pause();
    setClip(0);
    requestAnimationFrame(()=>launch.current?.focus({preventScroll:true}));
  }
  useLayoutEffect(() => {
    function suggest(e) {
      if (!guides[e.detail]) return;
      setCue(e.detail);
      setMic(e.detail === 13);
      if (e.detail === 13) {
        video.current?.pause();
        setClip(0);
      }
    }
    window.addEventListener("proofline:guide",suggest);
    return () => window.removeEventListener("proofline:guide",suggest);
  },[]);
  const opened = !!clip;
  useEffect(() => {
    if (!opened) return;
    if (!topics && !panel.current?.contains(document.activeElement)) close.current?.focus({preventScroll:true});
    function escape(e) {
      if (e.key === "Escape" && topics) {
        setTopics(false);
        trigger.current?.focus();
        return;
      }
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) dismiss();
    }
    window.addEventListener("keydown",escape);
    return () => window.removeEventListener("keydown",escape);
  },[opened,topics]);
  const [paused,setPaused] = useState(true);
  function toggle() {
    const el = video.current;
    if (!el) return;
    if (el.paused) el.play().catch(()=>setPaused(true));
    else el.pause();
  }
  return <aside className="nv" aria-label="Nova assistant">
    <motion.button whileHover={reduced ? {} : {y:-3}} whileTap={reduced ? {} : {scale:.95}} type="button" className="nv-launch" ref={launch} hidden={opened}
      disabled={mic}
      aria-label={mic ? "Nova paused during dictation" : "Nova · "+guides[cue][1]}
      title={"NOVA — " + guides[cue][1]} onClick={()=>show(cue)}>
      <img src={root+"portrait.jpg"} alt="" />
      <span className="nv-orbit" aria-hidden="true">
        {Array.from({length: 12}, (_, i) => (
          <i key={i} className="nv-drop" style={{
            left: 14 + i * 4,
            "--delay": -(i * 7 % 12) * .3 + "s",
            "--drift": (i - 5.5) * .75 + "px",
            "--lift": -(8 + i * 5 % 6) + "px"
          }} />
        ))}
      </span>
    </motion.button>
    {opened && <motion.section ref={panel} initial={reduced ? false : {opacity:0,scale:.72,y:16}}
      animate={{opacity:1,scale:1,y:0}} transition={{type:"spring",stiffness:340,damping:25}}
      className="nv-panel" role="dialog" aria-label="Nova guide">
      <button type="button" className="nv-close" ref={close} aria-label="Close Nova" onClick={dismiss}><AppIcon name="close" size={20} /></button>
      <span className="nv-aura" aria-hidden="true"/>
      <span className="nv-sparks" aria-hidden="true"><AppIcon name="sparkle" size={19} /></span>
      {failed ? <button className="nv-retry" type="button" onClick={()=>setFailed(false)}><AppIcon name="refresh" /> Retry NOVA</button> :
      <button type="button" className="nv-face" onClick={toggle}
        title={paused ? "Resume Nova" : "Pause Nova"} aria-label={paused ? "Resume Nova" : "Pause Nova"}>
        <video key={clip} ref={video} autoPlay playsInline muted={muted} disablePictureInPicture
          aria-hidden="true" poster={root+"portrait.jpg"} tabIndex={-1}
          src={root+"nova-"+info[0]+"-"+clip+".mp4"}
          onPlaying={()=>setPaused(false)} onPause={()=>setPaused(true)}
          onError={()=>setFailed(true)}
          onEnded={()=>{if (clip===18 || clip===19) show(clip+1);else setPaused(true)}} />
      </button>}
      <div className="nv-tools">
        <span className="nv-wave" data-active={!paused && !failed && !muted} aria-hidden="true">
          {[5,10,16,8,13,6,11,5,8].map((h,i)=><i key={i} style={{height:h,animationDelay:(-i*.14)+"s"}}/>)}
        </span>
        <button type="button" aria-label={muted ? "Unmute Nova" : "Mute Nova"}
          title={muted ? "Unmute" : "Mute"} onClick={()=>setMuted(!muted)}>
          <AppIcon name={muted ? "mute" : "volume"} size={17} />
        </button>
        <button type="button" className="nv-topics" ref={trigger} aria-expanded={topics}
          aria-label="Nova topics" title="Choose a topic" onClick={()=>setTopics(v=>!v)}>
          Nova <AppIcon name="chevronUp" size={14} />
        </button>
        <button type="button" aria-label={"Next · "+guides[next[clip]][1]} title={guides[next[clip]][1]} onClick={()=>show(next[clip])}><AppIcon name="next" size={18} /></button>
      </div>
      <div className="nv-caption" aria-live="polite">
        <strong>{info[1]}</strong>
        <p>{info[2]}</p>
      </div>
      {topics && <motion.div className="nv-list" initial={reduced ? false : {opacity:0,y:6}}
        animate={{opacity:1,y:0}} role="group" aria-label="Guide topics">
        <strong>Explore with NOVA</strong>
        <button type="button" onClick={()=>{show(cue);trigger.current?.focus()}}>Here · {guides[cue][1]}</button>
        <button type="button" className="nv-demo" onClick={()=>{show(18);trigger.current?.focus()}}><AppIcon name="play" size={16} /> Start the demo</button>
        <div>{Object.entries(guides).map(([id,g])=>
          <button key={id} type="button" aria-current={Number(id)===clip ? "true" : undefined}
            onClick={()=>{show(Number(id));trigger.current?.focus()}}>{g[1]}</button>)}</div>
      </motion.div>}
    </motion.section>}
  </aside>;
}
