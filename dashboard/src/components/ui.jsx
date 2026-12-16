import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fullDate, kindMeta, severityMeta, timeAgo } from "../meta";
import Icon from "./Icon";

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Factori` : "Factori";
  }, [title]);
}

export function KindBadge({ kind, compact = false }) {
  const meta = kindMeta(kind);
  return (
    <span className={`badge kind kind-${kind}`}>
      <Icon name={meta.icon} size={12} />
      {!compact && meta.label}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const meta = severityMeta(severity);
  return (
    <span className={`badge sev sev-${severity}`}>
      <Icon name={meta.icon} size={12} />
      {meta.label}
    </span>
  );
}

export function StatusBadge({ tone, icon, children }) {
  return (
    <span className={`badge status status-${tone}`}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

export function BranchFlow({ branch, base }) {
  return (
    <span className="branch-flow">
      <code className="branch-chip" title={branch}><Icon name="branch" size={12} />{branch}</code>
      <Icon name="arrowRight" size={12} className="muted-icon" />
      <code className="branch-chip" title={base}>{base}</code>
    </span>
  );
}

export function TimeAgo({ iso }) {
  if (!iso) return null;
  return <time dateTime={iso} title={fullDate(iso)}>{timeAgo(iso)}</time>;
}

export function Breadcrumbs({ items }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <ol>
        {items.map((item, index) => (
          <li key={item.label + index}>
            {item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
            {index < items.length - 1 && <Icon name="chevronRight" size={12} className="muted-icon" />}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Skeleton({ width = "100%", height = 14, radius = 6, style }) {
  return <span className="skeleton" style={{ width, height, borderRadius: radius, ...style }} aria-hidden="true" />;
}

export function PageSkeleton({ rows = 4 }) {
  return (
    <div className="page-skeleton" role="status" aria-label="Loading">
      <Skeleton width={120} height={12} />
      <Skeleton width="45%" height={28} style={{ marginTop: 14 }} />
      <Skeleton width="30%" height={14} style={{ marginTop: 10 }} />
      <div className="skeleton-grid">
        {[0, 1, 2].map((key) => <div key={key} className="card skeleton-card"><Skeleton width="40%" /><Skeleton width="60%" height={26} /><Skeleton width="90%" /></div>)}
      </div>
      {Array.from({ length: rows }, (_, key) => (
        <div key={key} className="card skeleton-row"><Skeleton width={70} height={20} radius={999} /><Skeleton width="50%" /></div>
      ))}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, onRetry }) {
  return (
    <div className="state state-error" role="alert">
      <span className="state-icon"><Icon name="xCircle" size={22} /></span>
      <h2>{title}</h2>
      {message && <p>{message}</p>}
      <div className="state-actions">
        {onRetry && <button type="button" className="btn btn-primary" onClick={onRetry}><Icon name="refresh" size={14} />Try again</button>}
        <Link className="btn btn-ghost" to="/">Go to pull requests</Link>
      </div>
    </div>
  );
}

export function EmptyState({ icon = "inbox", title, children, tone = "neutral" }) {
  return (
    <div className={`state state-${tone}`}>
      <span className="state-icon"><Icon name={icon} size={22} /></span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Callout({ tone = "info", icon = "info", title, children }) {
  return (
    <div className={`callout callout-${tone}`} role={tone === "critical" ? "alert" : "status"}>
      <Icon name={icon} size={16} />
      <div>
        {title && <strong>{title}</strong>}
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // clipboard can be blocked; nothing else to do
    }
  }

  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={copy} aria-live="polite">
      <Icon name={copied ? "check" : "copy"} size={13} />
      {copied ? "Copied" : label}
    </button>
  );
}
