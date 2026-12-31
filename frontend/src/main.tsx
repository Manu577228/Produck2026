import React from "react";
try { const saved = localStorage.getItem("proofline-theme"); document.documentElement.dataset.theme = saved === "light" || saved === "dark" ? saved : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); } catch { document.documentElement.dataset.theme = "light"; }
import ReactDOM from "react-dom/client";
import AppRouter from "./AppRouter";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/dm-sans";
import "./styles.css";
import "./design.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppRouter />
  </React.StrictMode>
);

import "./theme.css";
