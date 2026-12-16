import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import {
  Breadcrumbs, CopyButton, EmptyState, ErrorState, KindBadge, PageSkeleton, SeverityBadge, useDocumentTitle,
} from "../components/ui";
import { kindMeta, severityMeta, sortAlerts } from "../meta";
import { lineAnchor, usePull } from "../review";

export default function AlertPage() {
  const { id, alertId } = useParams();
  const { data, error, reload } = usePull(id);
  const alerts = sortAlerts(data?.review?.alerts || []);
  const index = alerts.findIndex((item) => item.id === alertId);
  const alert = alerts[index];
  useDocumentTitle(alert ? alert.title : "Finding");

  if (error) return <ErrorState title="Could not load this finding" message={error} onRetry={reload} />;
  if (!data) return <PageSkeleton rows={1} />;

  if (!alert) {
    return (
      <EmptyState icon="alertCircle" title="Finding not found">
        This finding is not in the latest review. <Link to={`/reviews/${id}`}>Back to the review</Link>
      </EmptyState>
    );
  }

  const prev = alerts[index - 1];
  const next = alerts[index + 1];
  const location = alert.file ? `${alert.file}${alert.line ? `:${alert.line}` : ""}` : null;

  return (
    <section className="page">
      <Breadcrumbs items={[
        { label: "Pull requests", to: "/" },
        { label: `#${data.pull.number}`, to: `/reviews/${id}` },
        { label: "Finding" },
      ]} />

      <header className="page-header">
        <div className="page-title-block">
          <div className="meta-row">
            <SeverityBadge severity={alert.severity} />
            <KindBadge kind={alert.kind} />
          </div>
          <h1>{alert.title}</h1>
          <p className="lead">{alert.impact}</p>
        </div>
        <div className="pager" aria-label="Other findings">
          <span className="muted small num">{index + 1} of {alerts.length}</span>
          <Link
            className={`icon-btn ${prev ? "" : "disabled"}`}
            to={prev ? `/reviews/${id}/alerts/${prev.id}` : "#"}
            aria-label="Previous finding"
            aria-disabled={!prev}
            tabIndex={prev ? undefined : -1}
            onClick={(event) => { if (!prev) event.preventDefault(); }}
          >
            <Icon name="arrowLeft" size={15} />
          </Link>
          <Link
            className={`icon-btn ${next ? "" : "disabled"}`}
            to={next ? `/reviews/${id}/alerts/${next.id}` : "#"}
            aria-label="Next finding"
            aria-disabled={!next}
            tabIndex={next ? undefined : -1}
            onClick={(event) => { if (!next) event.preventDefault(); }}
          >
            <Icon name="arrowRight" size={15} />
          </Link>
        </div>
      </header>

      <div className="detail-layout">
        <div className="card code-card">
          <div className="code-head">
            <span className="code-file"><Icon name="file" size={14} />{location || "Evidence"}</span>
            <CopyButton text={alert.evidence || ""} />
          </div>
          <pre className="code-block"><code>{alert.evidence || "No evidence was recorded."}</code></pre>
        </div>

        <aside className="card side-card">
          <dl className="props">
            <div><dt>Severity</dt><dd><SeverityBadge severity={alert.severity} /></dd></div>
            <div><dt>Category</dt><dd>{kindMeta(alert.kind).label}</dd></div>
            <div><dt>File</dt><dd>{alert.file ? <code className="wrap">{alert.file}</code> : <span className="muted">No source file</span>}</dd></div>
            <div><dt>Line</dt><dd className="num">{alert.line || "—"}</dd></div>
            <div><dt>Rule</dt><dd><code className="wrap">{alert.ruleId}</code></dd></div>
            <div><dt>Pull request</dt><dd><Link to={`/reviews/${id}`}>#{data.pull.number} {data.pull.title}</Link></dd></div>
          </dl>
          <div className="side-actions">
            {alert.file && alert.line && (
              <Link className="btn btn-primary btn-block" to={`/reviews/${id}/diff#${lineAnchor(alert.file, alert.line)}`}>
                <Icon name="file" size={14} /> Show in diff
              </Link>
            )}
            <Link className="btn btn-secondary btn-block" to={`/reviews/${id}?kind=${alert.kind}`}>
              All {kindMeta(alert.kind).label.toLowerCase()} findings
            </Link>
          </div>
          <p className="side-foot">{severityMeta(alert.severity).label} severity. Findings come from Semgrep, Lighthouse, a load probe, and code checks on the diff.</p>
        </aside>
      </div>
    </section>
  );
}
