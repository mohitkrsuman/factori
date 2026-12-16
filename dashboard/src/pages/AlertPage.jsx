import { Link, useParams } from "react-router-dom";
import { lineAnchor, usePull } from "../review";

export default function AlertPage() {
  const { id, alertId } = useParams();
  const { data, error } = usePull(id);

  if (error) return <p className="note bad">{error}</p>;
  if (!data) return <p className="note">Loading alert…</p>;

  const alert = data.review?.alerts.find((item) => item.id === alertId);
  if (!alert) {
    return <p className="empty">That alert is not on this review. <Link to={`/reviews/${id}`}>Back to the review</Link></p>;
  }

  return (
    <section>
      <p className="crumb">
        <Link to="/">Pull requests</Link>
        <span> / </span>
        <Link to={`/reviews/${id}`}>{data.pull.title}</Link>
      </p>
      <article className={`detail detail-${alert.kind}`}>
        <p className="kicker">{alert.kind} · {alert.severity}</p>
        <h1>{alert.title}</h1>
        <p className="impact">{alert.impact}</p>
        <dl>
          <div>
            <dt>File</dt>
            <dd>{alert.file ? `${alert.file}:${alert.line}` : "No source line"}</dd>
          </div>
          <div>
            <dt>Rule</dt>
            <dd><code>{alert.ruleId}</code></dd>
          </div>
        </dl>
        <h2>Evidence</h2>
        <pre className="evidence">{alert.evidence}</pre>
        <div className="actions">
          <Link className="button secondary" to={`/reviews/${id}?kind=${alert.kind}`}>Back to alerts</Link>
          {alert.file && alert.line && (
            <Link className="button" to={`/reviews/${id}/diff#${lineAnchor(alert.file, alert.line)}`}>Show in diff</Link>
          )}
        </div>
      </article>
    </section>
  );
}
