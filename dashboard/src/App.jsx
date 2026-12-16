import { useEffect, useState } from "react";
import { Link, NavLink, Route, Routes } from "react-router-dom";
import Icon from "./components/Icon";
import { EmptyState, useDocumentTitle } from "./components/ui";
import AlertPage from "./pages/AlertPage";
import DiffPage from "./pages/DiffPage";
import PullList from "./pages/PullList";
import ReviewPage from "./pages/ReviewPage";

export default function App() {
  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand" aria-label="Factori home">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 4h14v4H9v3h8v4H9v5H5z" fill="currentColor" /></svg>
            </span>
            <span className="brand-name">Factori</span>
            <span className="brand-tag">Review</span>
          </Link>
          <nav className="topnav" aria-label="Main">
            <NavLink to="/" end className={({ isActive }) => (isActive ? "topnav-link active" : "topnav-link")}>
              <Icon name="pull" size={15} />
              Pull requests
            </NavLink>
          </nav>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" className="shell">
        <Routes>
          <Route path="/" element={<PullList />} />
          <Route path="/reviews/:id" element={<ReviewPage />} />
          <Route path="/reviews/:id/diff" element={<DiffPage />} />
          <Route path="/reviews/:id/alerts/:alertId" element={<AlertPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="footer">
        <span>Factori checks each pull request for security, performance, and scalability issues.</span>
      </footer>
    </div>
  );
}

function NotFound() {
  useDocumentTitle("Not found");
  return (
    <EmptyState icon="alertCircle" title="Page not found">
      This page does not exist. <Link to="/">Back to pull requests</Link>
    </EmptyState>
  );
}

const THEMES = ["system", "light", "dark"];
const THEME_ICON = { system: "monitor", light: "sun", dark: "moon" };

function readTheme() {
  try {
    const saved = localStorage.getItem("factori-theme");
    return THEMES.includes(saved) ? saved : "system";
  } catch {
    return "system";
  }
}

function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") delete root.dataset.theme;
    else root.dataset.theme = theme;
    try {
      localStorage.setItem("factori-theme", theme);
    } catch {
      // storage can be unavailable; the theme still applies for this visit
    }
  }, [theme]);

  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={() => setTheme(next)}
      title={`Theme: ${theme}. Switch to ${next}.`}
      aria-label={`Theme: ${theme}. Switch to ${next}.`}
    >
      <Icon name={THEME_ICON[theme]} size={16} />
    </button>
  );
}
