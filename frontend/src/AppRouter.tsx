import Nova from "./components/Nova";
import AppIcon from "./components/AppIcon";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Link,
  useLocation
} from "react-router-dom";

import App from "./App";
import AutoResearch from "./components/AutoResearch";
import CommandCenter from "./components/CommandCenter";
import Navbar from "./components/Navbar";
import GuestAccess from "./components/GuestAccess";
import "./guest-access.css";
import SearchBar from "./components/SearchBar";
import SavedSources from "./components/SavedSources";
import BackendStatus from "./components/BackendStatus";
import WorkspaceFooter from "./components/WorkspaceFooter";

function NotFound() {
  return (
    <main className="route-not-found">
      <h1>404</h1>
      <p>The page you requested does not exist.</p>
      <Link to="/" className="route-home-link">
        <AppIcon name="home" /> Return home
      </Link>
    </main>
  );
}

function AnimatedRoutes() {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="pl-route"
      key={pathname}
      initial={reduceMotion ? false : { opacity: 1, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
    >
      <Routes>

        <Route path="/" element={<CommandCenter />} />
        <Route path="/command" element={<CommandCenter />} />
        <Route path="/research" element={<AutoResearch />} />

        <Route path="/evidence" element={<App />} />
        <Route path="/providers" element={<Navigate to="/search" replace />} />

        <Route
          path="/search"
          element={<SearchBar />}
        />

        <Route
          path="/saved-sources"
          element={<SavedSources />}
        />

        <Route
          path="/backend-status"
          element={<BackendStatus />}
        />

        <Route
          path="/search.html"
          element={<Navigate to="/search" replace />}
        />

        <Route
          path="/saved-sources.html"
          element={<Navigate to="/saved-sources" replace />}
        />

        <Route
          path="/backend-status.html"
          element={<Navigate to="/backend-status" replace />}
        />

        <Route path="*" element={<NotFound />} />

      </Routes>
    </motion.div>
  );
}

function AppRouter() {
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <Navbar />
        <GuestAccess />
        <Nova />
        <AnimatedRoutes />
        <WorkspaceFooter />
      </MotionConfig>
    </BrowserRouter>
  );
}

export default AppRouter;
