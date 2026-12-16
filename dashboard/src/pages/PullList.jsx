import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

export default function PullList() {
  const [pulls, setPulls] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/pulls")
      .then((response) => {
        if (!response.ok) throw new Error("Could not load pull requests");
        return response.json();
      })
      .then(setPulls)
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="note bad">{error}</p>;
  if (!pulls) return <p className="note">Loading pull requests…</p>;

  return (
    <section>
      <div className="page-head">
        <h1>Open pull requests</h1>
        <p>Reviews are posted on GitHub when a pull request is opened or updated. The same alerts show up here.</p>
      </div>
      {pulls.length === 0 ? <p className="empty">No open pull requests.</p> : (
      <div className="pull-list">
        {pulls.map((pull) => (
          <Link key={pull.id} to={`/reviews/${pull.id}`} className="pull-card">
            <div>
              <h2>{pull.title}</h2>
              <p className="branch">#{pull.number} {pull.branch} → {pull.base}</p>
            </div>
            <div className="pills">
              <span className="pill security">{pull.counts.security} security</span>
              <span className="pill performance">{pull.counts.performance} performance</span>
              <span className="pill scalability">
                {!pull.reviewed ? "Not reviewed" : pull.estimatedConcurrentUsers == null ? "No estimate" : `About ${pull.estimatedConcurrentUsers} users`}
              </span>
            </div>
          </Link>
        ))}
      </div>
      )}
    </section>
  );
}
