import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import LatencyChart from "../components/LatencyChart";
import {
  BranchFlow, Breadcrumbs, Callout, EmptyState, ErrorState, KindBadge, PageSkeleton,
  SeverityBadge, StatusBadge, TimeAgo, useDocumentTitle,
} from "../components/ui";
import {
  KIND_ORDER, SEVERITY_ORDER, countBySeverity, formatBytes, formatMs, kindMeta,
  pullHealth, severityMeta, sortAlerts,
} from "../meta";
import { usePull, worstLcp } from "../review";

const FILTERS = ["all", ...KIND_ORDER];

export default function ReviewPage() {
  const { id } = useParams();
  const { data, error, reload } = usePull(id);
  const [searchParams, setSearchParams] = useSearchParams();
  const [severity, setSeverity] = useState("all");
  const [query, setQuery] = useState("");
  const filter = FILTERS.includes(searchParams.get("kind")) ? searchParams.get("kind") : "all";
  useDocumentTitle(data ? `#${data.pull.number} ${data.pull.title}` : "Review");

  const alerts = useMemo(() => sortAlerts(data?.review?.alerts || []), [data]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (filter !== "all" && alert.kind !== filter) return false;
      if (severity !== "all" && alert.severity !== severity) return false;
      if (!needle) return true;
      return `${alert.title} ${alert.file} ${alert.ruleId}`.toLowerCase().includes(needle);
    });
  }, [alerts, filter, severity, query]);

  if (error) return <ErrorState title="Could not load this review" message={error} onRetry={reload} />;
  if (!data) return <PageSkeleton />;

  const { pull, review, status } = data;
  const health = pullHealth(pull);
  const lcp = worstLcp(review?.lighthouse?.routes);
  const severities = SEVERITY_ORDER.filter((level) => alerts.some((alert) => alert.severity === level));

  return (
    <section className="page">
      <Breadcrumbs items={[{ label: "Pull requests", to: "/" }, { label: `#${pull.number}` }]} />

      <header className="page-header">
        <div className="page-title-block">
          <h1>{pull.title} <span className="title-number">#{pull.number}</span></h1>
          <div className="meta-row">
            <StatusBadge tone={health.tone} icon={health.icon}>{health.label}</StatusBadge>
            <BranchFlow branch={pull.branch} base={pull.base} />
            {review?.headSha && <code className="sha" title={review.headSha}>{review.headSha.slice(0, 7)}</code>}
            {pull.generatedAt && <span className="muted meta-time"><Icon name="clock" size={13} /> Reviewed <TimeAgo iso={pull.generatedAt} /></span>}
          </div>
        </div>
        <div className="page-actions">
          <Link className="btn btn-secondary" to={`/reviews/${id}/diff`}><Icon name="file" size={14} />Files changed</Link>
          {pull.htmlUrl && (
            <a className="btn btn-primary" href={pull.htmlUrl} target="_blank" rel="noreferrer">
              Open on GitHub <Icon name="external" size={14} />
            </a>
          )}
        </div>
      </header>

      {status === "pending" && (
        <Callout tone="info" icon="clock" title="Waiting for the GitHub check">
          The check runs when the pull request is opened or updated. This page refreshes on its own.
        </Callout>
      )}
      {status === "error" && <Callout tone="critical" icon="xCircle" title="The review failed">{data.error || "The check did not finish."}</Callout>}

      {!review ? (
        <EmptyState icon="clock" title="Not reviewed yet">Push a new commit to the branch to run the check on GitHub.</EmptyState>
      ) : (
        <>
          <div className="summary-grid">
            <SecurityCard alerts={alerts.filter((alert) => alert.kind === "security")} />
            <PerformanceCard count={pull.counts.performance} lcp={lcp} routes={review.lighthouse?.routes || []} />
            <ScalabilityCard users={pull.estimatedConcurrentUsers} scalability={review.scalability} count={pull.counts.scalability} />
          </div>

          <div className="review-layout">
            <div className="card alerts-card">
              <div className="card-header">
                <h2>Findings <span className="count-pill">{alerts.length}</span></h2>
              </div>
              <div className="toolbar">
                <div className="segmented" role="tablist" aria-label="Filter by category">
                  {FILTERS.map((kind) => {
                    const count = kind === "all" ? alerts.length : alerts.filter((alert) => alert.kind === kind).length;
                    return (
                      <button
                        key={kind}
                        type="button"
                        role="tab"
                        aria-selected={kind === filter}
                        className={kind === filter ? "segment active" : "segment"}
                        onClick={() => setSearchParams(kind === "all" ? {} : { kind }, { replace: true })}
                      >
                        {kind === "all" ? "All" : kindMeta(kind).label}
                        <span className="segment-count">{count}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="toolbar-right">
                  <label className="select">
                    <span className="sr-only">Severity</span>
                    <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
                      <option value="all">All severities</option>
                      {severities.map((level) => <option key={level} value={level}>{severityMeta(level).label}</option>)}
                    </select>
                    <Icon name="chevronDown" size={14} />
                  </label>
                  <label className="search search-sm">
                    <Icon name="search" size={14} />
                    <span className="sr-only">Search findings</span>
                    <input type="search" placeholder="Search findings" value={query} onChange={(event) => setQuery(event.target.value)} />
                  </label>
                </div>
              </div>

              {alerts.length === 0 ? (
                <EmptyState icon="checkCircle" tone="good" title="No issues found">This pull request has no security, performance, or scalability findings.</EmptyState>
              ) : visible.length === 0 ? (
                <EmptyState icon="search" title="No findings match">Try a different filter or search.</EmptyState>
              ) : (
                <ul className="alert-list">
                  {visible.map((alert) => (
                    <li key={alert.id}>
                      <Link to={`/reviews/${id}/alerts/${alert.id}`} className={`alert-row sev-edge-${alert.severity}`}>
                        <div className="alert-row-top">
                          <SeverityBadge severity={alert.severity} />
                          <KindBadge kind={alert.kind} />
                          {alert.file && <code className="alert-loc">{alert.file}{alert.line ? `:${alert.line}` : ""}</code>}
                        </div>
                        <div className="alert-row-title">{alert.title}</div>
                        <p className="alert-row-impact">{alert.impact}</p>
                        <Icon name="chevronRight" size={16} className="alert-row-chevron" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <aside className="side-stack">
              <LighthouseCard routes={review.lighthouse?.routes || []} error={review.lighthouse?.error} />
              <ProbeCard scalability={review.scalability} />
            </aside>
          </div>
        </>
      )}
    </section>
  );
}

function SummaryCard({ kind, value, tone, children }) {
  const meta = kindMeta(kind);
  return (
    <article className={`card summary summary-${kind}`}>
      <div className="summary-head">
        <span className={`summary-icon kind-${kind}`}><Icon name={meta.icon} size={16} /></span>
        <span className="summary-label">{meta.label}</span>
        {tone && <StatusBadge tone={tone.tone} icon={tone.icon}>{tone.label}</StatusBadge>}
      </div>
      <div className="summary-value num">{value}</div>
      <div className="summary-body">{children}</div>
    </article>
  );
}

function SecurityCard({ alerts }) {
  const bySeverity = countBySeverity(alerts);
  const tone = alerts.length
    ? { tone: "critical", icon: "octagon", label: "Blocking" }
    : { tone: "good", icon: "checkCircle", label: "Clear" };
  return (
    <SummaryCard kind="security" value={alerts.length ? `${alerts.length} ${alerts.length === 1 ? "issue" : "issues"}` : "No issues"} tone={tone}>
      {alerts.length ? (
        <ul className="sev-breakdown">
          {SEVERITY_ORDER.filter((level) => bySeverity[level]).map((level) => (
            <li key={level}><SeverityBadge severity={level} /><span className="num">{bySeverity[level]}</span></li>
          ))}
        </ul>
      ) : <p>Semgrep found nothing in the changed code.</p>}
    </SummaryCard>
  );
}

function PerformanceCard({ count, lcp, routes }) {
  const perf = routes.map((route) => route.performanceScore).filter((score) => score != null);
  const worstScore = perf.length ? Math.min(...perf) : null;
  const tone = count
    ? { tone: "warning", icon: "triangle", label: "Review" }
    : { tone: "good", icon: "checkCircle", label: "Clear" };
  return (
    <SummaryCard kind="performance" value={count ? `${count} ${count === 1 ? "issue" : "issues"}` : "No issues"} tone={tone}>
      <dl className="mini-metrics">
        <div><dt>Slowest LCP</dt><dd className="num">{lcp ? formatMs(lcp.lcpMs) : "—"}</dd></div>
        <div><dt>Lowest score</dt><dd className="num">{worstScore == null ? "—" : Math.round(worstScore * 100)}</dd></div>
      </dl>
      {lcp && <p className="small muted">Slowest page: <code>{lcp.path}</code></p>}
    </SummaryCard>
  );
}

function ScalabilityCard({ users, scalability, count }) {
  const tone = users == null
    ? null
    : users < 40
      ? { tone: "warning", icon: "triangle", label: "Low" }
      : { tone: "good", icon: "checkCircle", label: "Healthy" };
  return (
    <SummaryCard kind="scalability" value={users == null ? "No estimate" : `~${users} users`} tone={tone}>
      <p>{scalability?.breakpoint || "The load probe did not finish."}</p>
      <p className="small muted">
        {count ? `${count} ${count === 1 ? "finding" : "findings"} · ` : ""}Confidence: {scalability?.confidence || "unknown"}
      </p>
    </SummaryCard>
  );
}

function scoreTone(score) {
  if (score == null) return null;
  if (score >= 0.9) return { tone: "good", icon: "checkCircle" };
  if (score >= 0.5) return { tone: "warning", icon: "triangle" };
  return { tone: "critical", icon: "octagon" };
}

function Score({ value }) {
  const tone = scoreTone(value);
  if (!tone) return <span className="muted">—</span>;
  return (
    <span className={`score tone-${tone.tone}`}>
      <Icon name={tone.icon} size={12} />
      <span className="num">{Math.round(value * 100)}</span>
    </span>
  );
}

function LighthouseCard({ routes, error }) {
  return (
    <section className="card side-card">
      <div className="card-header">
        <h2><Icon name="zap" size={15} /> Lighthouse</h2>
        <span className="muted small">{routes.length} pages</span>
      </div>
      {error && <p className="side-note bad">{error}</p>}
      {routes.length === 0 ? <p className="side-note">No Lighthouse results for this review.</p> : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Page</th>
                <th scope="col" className="right">Perf</th>
                <th scope="col" className="right">SEO</th>
                <th scope="col" className="right">LCP</th>
                <th scope="col" className="right">Size</th>
              </tr>
            </thead>
            <tbody>
              {routes.map((route) => (
                <tr key={route.path}>
                  <th scope="row"><code title={route.path}>{route.path}</code></th>
                  <td className="right"><Score value={route.performanceScore} /></td>
                  <td className="right"><Score value={route.seoScore} /></td>
                  <td className={`right num ${route.lcpMs > 2500 ? "text-bad" : ""}`}>{formatMs(route.lcpMs)}</td>
                  <td className="right num muted">{formatBytes(route.bytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="side-foot">Scores 90+ pass. LCP above 2.5 s is slow.</p>
    </section>
  );
}

function ProbeCard({ scalability }) {
  const percentile = /^(p[\d.]+)/.exec(scalability?.breakpoint || "")?.[1] || "p95";
  return (
    <section className="card side-card">
      <div className="card-header">
        <h2><Icon name="activity" size={15} /> Load probe</h2>
        <span className="muted small">autocannon · GET /</span>
      </div>
      {scalability?.samples?.length ? <LatencyChart samples={scalability.samples} percentile={percentile} /> : <p className="side-note">No load samples were recorded.</p>}
      <details className="method">
        <summary>How this estimate is made</summary>
        <p>{scalability?.method}</p>
      </details>
    </section>
  );
}
