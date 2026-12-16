import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { BranchFlow, EmptyState, ErrorState, PageSkeleton, StatusBadge, TimeAgo, useDocumentTitle } from "../components/ui";
import { KIND_ORDER, kindMeta, pullHealth, totalAlerts } from "../meta";
import { usePulls } from "../review";

const VIEWS = [
  { id: "all", label: "All" },
  { id: "attention", label: "Needs attention" },
  { id: "passing", label: "Passing" },
  { id: "pending", label: "Awaiting review" },
];

export default function PullList() {
  useDocumentTitle("Pull requests");
  const { pulls, error, refreshing, reload } = usePulls();
  const [query, setQuery] = useState("");
  const [view, setView] = useState("all");

  const filtered = useMemo(() => {
    if (!pulls) return [];
    const needle = query.trim().toLowerCase();
    return pulls.filter((pull) => {
      const health = pullHealth(pull).tone;
      if (view === "attention" && health !== "critical" && health !== "warning") return false;
      if (view === "passing" && health !== "good") return false;
      if (view === "pending" && health !== "pending") return false;
      if (!needle) return true;
      return `${pull.title} #${pull.number} ${pull.branch}`.toLowerCase().includes(needle);
    });
  }, [pulls, query, view]);

  if (error && !pulls) return <ErrorState title="Could not load pull requests" message={error} onRetry={reload} />;
  if (!pulls) return <PageSkeleton rows={3} />;

  const reviewed = pulls.filter((pull) => pull.reviewed);
  const totals = pulls.reduce((acc, pull) => {
    for (const kind of KIND_ORDER) acc[kind] += pull.counts[kind] || 0;
    return acc;
  }, { security: 0, performance: 0, scalability: 0 });
  const capacities = reviewed.map((pull) => pull.estimatedConcurrentUsers).filter((value) => value != null);
  const lowestCapacity = capacities.length ? Math.min(...capacities) : null;

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1>Pull requests</h1>
          <p className="page-sub">Every open pull request is checked when it is opened or updated. The results are posted on GitHub and shown here.</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={reload} disabled={refreshing}>
            <Icon name="refresh" size={14} className={refreshing ? "spin" : ""} />
            {refreshing ? "Refreshing" : "Refresh"}
          </button>
        </div>
      </header>

      {error && <p className="inline-error" role="alert"><Icon name="xCircle" size={14} /> Refresh failed: {error}</p>}

      <div className="stat-grid">
        <Stat label="Open pull requests" value={pulls.length} hint={`${reviewed.length} reviewed`} icon="pull" />
        <Stat label="Security issues" value={totals.security} hint="Across all open pull requests" icon="shield" tone={totals.security ? "critical" : "good"} />
        <Stat label="Performance issues" value={totals.performance} hint="Lighthouse and code checks" icon="zap" tone={totals.performance ? "warning" : "good"} />
        <Stat
          label="Lowest capacity"
          value={lowestCapacity == null ? "—" : `~${lowestCapacity}`}
          hint={lowestCapacity == null ? "No estimate yet" : "Estimated concurrent users"}
          icon="activity"
        />
      </div>

      <div className="card table-card">
        <div className="toolbar">
          <div className="segmented" role="tablist" aria-label="Filter pull requests">
            {VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={view === item.id}
                className={view === item.id ? "segment active" : "segment"}
                onClick={() => setView(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="search">
            <Icon name="search" size={14} />
            <span className="sr-only">Search pull requests</span>
            <input type="search" placeholder="Search by title, number, or branch" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
        </div>

        {pulls.length === 0 ? (
          <EmptyState icon="pull" title="No open pull requests">Open a pull request on GitHub to check it here.</EmptyState>
        ) : filtered.length === 0 ? (
          <EmptyState icon="search" title="No pull requests match">Try a different search or filter.</EmptyState>
        ) : (
          <div className="pull-table">
            <div className="pull-row pull-head" aria-hidden="true">
              <span>Pull request</span>
              <span>Status</span>
              <span>Findings</span>
              <span>Capacity</span>
              <span>Reviewed</span>
              <span aria-hidden="true" />
            </div>
            {filtered.map((pull) => <PullRow key={pull.id} pull={pull} />)}
          </div>
        )}
      </div>
    </section>
  );
}

function PullRow({ pull }) {
  const health = pullHealth(pull);
  const total = totalAlerts(pull.counts);
  return (
    <Link to={`/reviews/${pull.id}`} className="pull-row">
      <span className="pull-main">
        <span className={`pull-icon tone-${health.tone}`}><Icon name="pull" size={16} /></span>
        <span className="pull-text">
          <span className="pull-title">{pull.title}</span>
          <span className="pull-meta">
            <span className="mono">#{pull.number}</span>
            <BranchFlow branch={pull.branch} base={pull.base} />
          </span>
        </span>
      </span>
      <span className="cell-status">
        <StatusBadge tone={health.tone} icon={health.icon}>{health.label}</StatusBadge>
      </span>
      <span className="cell-findings">
        {!pull.reviewed ? <span className="muted">—</span> : total === 0 ? <span className="muted">None</span> : (
          <span className="count-group">
            {KIND_ORDER.map((kind) => (
              <span key={kind} className={`count kind-${kind} ${pull.counts[kind] ? "" : "zero"}`} title={`${pull.counts[kind]} ${kindMeta(kind).label.toLowerCase()}`}>
                <Icon name={kindMeta(kind).icon} size={12} />
                {pull.counts[kind]}
                <span className="sr-only"> {kindMeta(kind).label}</span>
              </span>
            ))}
          </span>
        )}
      </span>
      <span className="cell-capacity">
        {pull.estimatedConcurrentUsers == null ? <span className="muted">—</span> : (
          <span><strong className="num">~{pull.estimatedConcurrentUsers}</strong> <span className="muted">users</span></span>
        )}
      </span>
      <span className="cell-time muted">
        {pull.generatedAt ? <TimeAgo iso={pull.generatedAt} /> : "—"}
      </span>
      <span className="cell-chevron" aria-hidden="true"><Icon name="chevronRight" size={16} /></span>
    </Link>
  );
}

function Stat({ label, value, hint, icon, tone }) {
  return (
    <div className="card stat">
      <div className="stat-head">
        <span>{label}</span>
        <span className={`stat-icon ${tone ? `tone-${tone}` : ""}`}><Icon name={icon} size={15} /></span>
      </div>
      <div className="stat-value num">{value}</div>
      <div className="stat-hint">{hint}</div>
    </div>
  );
}
