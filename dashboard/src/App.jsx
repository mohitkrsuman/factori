import { Link, NavLink, Route, Routes } from "react-router-dom";
import AlertPage from "./pages/AlertPage";
import DiffPage from "./pages/DiffPage";
import PullList from "./pages/PullList";
import ReviewPage from "./pages/ReviewPage";

export default function App() {
  return (
    <div className="app">
      <header className="top">
        <NavLink to="/" className="wordmark">Factori</NavLink>
        <p className="top-note">Pull request review</p>
      </header>
      <main className="shell">
        <Routes>
          <Route path="/" element={<PullList />} />
          <Route path="/reviews/:id" element={<ReviewPage />} />
          <Route path="/reviews/:id/diff" element={<DiffPage />} />
          <Route path="/reviews/:id/alerts/:alertId" element={<AlertPage />} />
          <Route path="*" element={<p className="empty">That page is not in this review. <Link to="/">Back to pull requests</Link></p>} />
        </Routes>
      </main>
    </div>
  );
}
