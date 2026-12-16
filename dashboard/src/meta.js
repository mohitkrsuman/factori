export const KINDS = {
  security: { label: "Security", icon: "shield" },
  performance: { label: "Performance", icon: "zap" },
  scalability: { label: "Scalability", icon: "activity" },
};

export const KIND_ORDER = ["security", "performance", "scalability"];

export const SEVERITIES = {
  critical: { label: "Critical", icon: "octagon", rank: 0 },
  high: { label: "High", icon: "triangle", rank: 1 },
  medium: { label: "Medium", icon: "alertCircle", rank: 2 },
  low: { label: "Low", icon: "info", rank: 3 },
};

export const SEVERITY_ORDER = ["critical", "high", "medium", "low"];

export function severityMeta(severity) {
  return SEVERITIES[severity] || { label: severity || "Unknown", icon: "info", rank: 9 };
}

export function kindMeta(kind) {
  return KINDS[kind] || { label: kind || "Other", icon: "info" };
}

export function sortAlerts(alerts) {
  return [...alerts].sort((a, b) =>
    severityMeta(a.severity).rank - severityMeta(b.severity).rank
    || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
    || String(a.file).localeCompare(String(b.file))
    || (a.line || 0) - (b.line || 0));
}

export function countBySeverity(alerts) {
  const counts = {};
  for (const alert of alerts) counts[alert.severity] = (counts[alert.severity] || 0) + 1;
  return counts;
}

export function totalAlerts(counts) {
  return (counts?.security || 0) + (counts?.performance || 0) + (counts?.scalability || 0);
}

/** Overall state of a pull request, for status badges. */
export function pullHealth(pull) {
  if (!pull.reviewed) return { tone: "pending", label: "Awaiting review", icon: "clock" };
  const total = totalAlerts(pull.counts);
  if (pull.counts.security > 0) return { tone: "critical", label: "Action required", icon: "octagon" };
  if (total > 0) return { tone: "warning", label: "Needs attention", icon: "triangle" };
  return { tone: "good", label: "Passing", icon: "checkCircle" };
}

export function timeAgo(iso) {
  if (!iso) return "";
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (Number.isNaN(seconds)) return "";
  const units = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]];
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return format.format(-Math.round(seconds / size), unit);
  }
  return "just now";
}

export function fullDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function formatBytes(bytes) {
  if (bytes == null) return "—";
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1000) return `${Math.round(bytes / 1000)} KB`;
  return `${bytes} B`;
}

export function formatMs(ms) {
  if (ms == null) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.round(ms)} ms`;
}
