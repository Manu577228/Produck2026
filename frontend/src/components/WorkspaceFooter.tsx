import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import AppIcon from "./AppIcon";
import "./WorkspaceFooter.css";

const team = [
  { name: "Manu", art: "manu.svg", tone: "yellow" },
  { name: "Abhiram", art: "abhiram.svg", tone: "lavender" },
  { name: "Gowri", art: "gowri.svg", tone: "mint" }
] as const;

/** The characters are playful, licensed illustrations, not member portraits. */
function TeamCupcake({ open }: { open: boolean }) {
  const reduced = useReducedMotion();
  return (
    <div className="tc-members">
      {team.map((member, index) =>
        <motion.article
          key={member.name}
          className={`tc-member tc-${member.tone}`}
          style={{ transformPerspective: 850 }}
          initial={reduced || !open ? false : { opacity: 0, y: 32, scale: .88, rotateX: 13 }}
          animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 235, damping: 23, delay: index * .11 }}
          whileHover={reduced ? undefined : { y: -5, rotateY: index === 1 ? 0 : index === 0 ? -4 : 4 }}>
          <div className="tc-member-art">
            <span className="tc-art-disc" aria-hidden="true" />
            <span className="tc-art-orbit" aria-hidden="true" />
            <img src={import.meta.env.BASE_URL + "illustrations/team/" + member.art} alt="" decoding="async" draggable={false} />
            <span className="tc-art-spark" aria-hidden="true"><AppIcon name="sparkle" size={21} /></span>
          </div>
          <div className="tc-name">
            <h3>{member.name}</h3>
            <span className="tc-member-mark" aria-hidden="true"><AppIcon name="cupcake" size={22} /></span>
          </div>
        </motion.article>
      )}
    </div>
  );
}

export default function WorkspaceFooter() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();

  function showTeam() {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    setOpen(true);
    requestAnimationFrame(() => close.current?.focus({ preventScroll: true }));
  }
  function dismiss() {
    dialog.current?.close();
  }
  function onClose() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  return (
    <footer className="pl-workspace-footer tc-footer">
      <div className="tc-footer-rail">
        <div className="tc-footer-brand">
          <Link className="tc-brand-link" to="/" aria-label="Proofline home">
            <span className="tc-brand-badge"><AppIcon name="shield" size={23} /></span>
            <span>Proofline<span className="tc-brand-period">.</span></span>
          </Link>
          <span className="tc-brand-description">Research with evidence.</span>
        </div>
        <motion.button
          className="tc-team-trigger"
          ref={trigger}
          type="button"
          aria-haspopup="dialog"
          aria-controls="tc-team-dialog"
          aria-expanded={open}
          onClick={showTeam}
          whileHover={reduced ? undefined : { y: -3, rotate: -.5 }}
          whileTap={reduced ? undefined : { y: 2, rotate: 0 }}>
          <span className="tc-cupcake-icon"><AppIcon name="cupcake" size={29} /></span>
          <span className="tc-team-label"><small>Made by</small><strong>Team Cupcake</strong></span>
          <span className="tc-trigger-arrow"><AppIcon name="next" size={24} /></span>
        </motion.button>
        <Link className="tc-status-link" to="/backend-status">
          <span className="tc-status-icon"><AppIcon name="database" size={20} /></span>
          <span>System status</span><AppIcon name="external" size={16} />
        </Link>
      </div>
      <dialog
        id="tc-team-dialog"
        className="tc-dialog"
        ref={dialog}
        aria-labelledby="tc-team-title"
        onClose={onClose}
        onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
        {open && <motion.div
          className="tc-dialog-content"
          initial={reduced ? false : { opacity: 0, scale: .97, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 330, damping: 28 }}>
          <header className="tc-dialog-header">
            <span className="tc-dialog-cupcake" aria-hidden="true"><AppIcon name="cupcake" size={40} /></span>
            <div><p>Meet the makers of Proofline</p><h2 id="tc-team-title">Team <span>Cupcake.</span></h2></div>
            <button ref={close} type="button" className="tc-close" onClick={dismiss} aria-label="Close Team Cupcake">
              <AppIcon name="close" size={24} />
            </button>
          </header>
          <TeamCupcake open={open} />
        </motion.div>}
      </dialog>
    </footer>
  );
}
