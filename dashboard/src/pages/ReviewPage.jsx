import { Link, useParams, useSearchParams } from "react-router-dom";
import { usePull, worstLcp } from "../review";

const FILTERS = ["all", "security", "performance", "scalability"];

export default function ReviewPage() {
  const { id } = useParams();
  const { data, error } = usePull(id);
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = FILTERS.includes(searchParams.get("kind")) ? searchParams.get("kind") : "all";

  if (error) return <p className="note bad">{error}</p>;
  if (!data) return <p className="note">Loading review…</p>;

  const { pull, review, status } = data;
  const alerts = review?.alerts || [];
  const visible = filter === "all" ? alerts : alerts.filter((alert) => alert.kind === filter);
  const lcp = worstLcp(review?.lighthouse?.routes);

  return (
    <section>
      <p className="crumb"><Link to="/">Pull requests</Link></p>
      <div className="page-head row">
        <div>
          <h1>{pull.title}</h1>
          <p className="branch">#{pull.number} {pull.branch} → {pull.base}</p>
        </div>
        <div className="actions">
          <Link className="button secondary" to={`/reviews/${id}/diff`}>Diff</Link>
          {pull.htmlUrl && <a className="button" href={pull.htmlUrl} target="_blank" rel="noreferrer">View on GitHub</a>}
        </div>
      </div>
      {status === "pending" && <p className="note">Waiting for the GitHub check. It runs when the pull request is opened or updated.</p>}
      {status === "error" && <p className="note bad">{data.error || "The review failed."}</p>}

      {review ? (
        <>
          <div className="tiles">
            <Tile
              kind="security"
              kicker="Security"
              value={countLabel(pull.counts.security)}
              detail={pull.counts.security ? "These can be a security breach." : "No security alerts on this diff."}
            />
            <Tile
              kind="performance"
              kicker="Performance"
              value={countLabel(pull.counts.performance)}
              detail={performanceDetail(pull.counts.performance, lcp)}
            />
            <Tile
              kind="scalability"
              kicker="Scalability"
              value={pull.estimatedConcurrentUsers == null ? "No estimate" : `About ${pull.estimatedConcurrentUsers} users`}
              detail={review.scalability.method}
            />
          </div>
          <div className="filters">
            {FILTERS.map((kind) => (
              <button
                key={kind}
                type="button"
                className={kind === filter ? "chip on" : "chip"}
                onClick={() => setSearchParams(kind === "all" ? {} : { kind })}
              >
                {kind === "all" ? `All ${alerts.length}` : `${label(kind)} ${alerts.filter((alert) => alert.kind === kind).length}`}
              </button>
            ))}
          </div>
          {visible.length === 0 ? (
            <p className="empty">No security, performance, or scalability alerts on this pull request.</p>
          ) : (
            <div className="alerts">
              {visible.map((alert) => (
                <Link key={alert.id} to={`/reviews/${id}/alerts/${alert.id}`} className={`alert alert-${alert.kind}`}>
                  <span className="tag">{alert.kind}</span>
                  <span className="sev">{alert.severity}</span>
                  <strong>{alert.title}</strong>
                  <span className="where">{alert.file}:{alert.line}</span>
                  <p>{alert.impact}</p>
                </Link>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="empty">This pull request has not been reviewed yet. A new push to the branch runs the check on GitHub.</p>
      )}
    </section>
  );
}

function Tile({ kind, kicker, value, detail }) {
  return (
    <article className={`tile tile-${kind}`}>
      <p className="kicker">{kicker}</p>
      <p className="tile-value">{value}</p>
      <p className="tile-detail">{detail}</p>
    </article>
  );
}

function countLabel(count) {
  if (!count) return "No issues";
  return `${count} warning${count === 1 ? "" : "s"}`;
}

function performanceDetail(count, lcp) {
  if (!count) {
    return lcp ? `Largest contentful paint on ${lcp.path} was ${lcp.lcpDisplay || `${Math.round(lcp.lcpMs)} ms`}.` : "No performance alerts on this diff.";
  }
  const late = lcp && lcp.lcpMs > 2500 ? ` Largest contentful paint was ${lcp.lcpDisplay || `${Math.round(lcp.lcpMs)} ms`} on ${lcp.path}.` : "";
  return `This page can load late, and that can affect SEO.${late}`;
}

function label(kind) {
  if (kind === "security") return "Security";
  if (kind === "performance") return "Performance";
  return "Scalability";
}
