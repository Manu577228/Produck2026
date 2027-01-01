import AppIcon from "./AppIcon";
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import "./Navbar.css";
import { AwayHistory } from "./ResearchTools";
import { useLocation } from "react-router-dom";

function Navbar() {
  const { pathname } = useLocation();
  const [theme, setTheme] = useState<"light" | "dark">(() => document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.style.colorScheme = theme; try { localStorage.setItem("proofline-theme", theme); } catch { /* storage may be unavailable */ } }, [theme]);
  const links = [
    { path: "/", label: "Command", icon: "sparkle" as const },
    { path: "/research", label: "Research", icon: "shield" as const },
    { path: "/search", label: "Web search", icon: "globe" as const },
    { path: "/saved-sources", label: "Saved", icon: "book" as const },
  ];

  return (
    <nav className="main-navbar" aria-label="Main navigation">

      <div className="navbar-container">

        <NavLink to="/" className="navbar-logo">
          <span className="navbar-icon"><AppIcon name="shield" size={23} /></span>
          Proofline<span className="pl-brand-dot">.</span>
        </NavLink>

        <div className="navbar-links">
          {links.map((link) => (
            <NavLink
              key={link.path}
              to={link.path}
              end
              className={({ isActive }) =>
                isActive ? "nav-item nav-active" : "nav-item"
              }
            >
              <AppIcon name={link.icon} size={17} /><span>{link.label}</span>
            </NavLink>
          ))}
        </div>

        <button type="button" className="pl-theme-toggle" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} aria-pressed={theme === "dark"} onClick={() => setTheme(current => current === "dark" ? "light" : "dark")}><span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span><span>{theme === "dark" ? "Light" : "Dark"}</span></button>
        <div id="history-slot">{pathname !== "/research" && <AwayHistory />}</div>
      </div>

    </nav>
  );
}

export default Navbar;
