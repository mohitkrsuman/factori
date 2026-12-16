import fs from "node:fs";
import path from "node:path";

function formatBytes(bytes) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.round(bytes / 1000)} KB`;
}

export function staticFindings(diff, worktree) {
  const alerts = [];
  const signals = {
    unboundedSelect: false,
    perRequestDb: false,
    memorySessions: false,
    noCache: false,
  };

  for (const [file, rows] of diff.files) {
    const hasDoctype = rows.find((row) => /<!doctype html/i.test(row.text));
    const hasMeta = rows.some((row) => /name=["']description["']/i.test(row.text));
    const sendsResponse = rows.find((row) => /res\.(send|type)\b/.test(row.text));
    const setsCache = rows.some((row) => /Cache-Control/.test(row.text));

    if (hasDoctype && !hasMeta) {
      alerts.push(alert({
        kind: "performance",
        severity: "medium",
        ruleId: "missing-meta-description",
        title: "A new page has no meta description",
        impact: "Search results can omit a summary, and that can affect SEO.",
        file,
        line: hasDoctype.line,
        evidence: hasDoctype.text.trim(),
      }));
    }
    if (sendsResponse && !setsCache) {
      signals.noCache = true;
      alerts.push(alert({
        kind: "scalability",
        severity: "medium",
        ruleId: "no-cache",
        title: "New responses do not set a cache header",
        impact: "Browsers fetch those pages again on every view, so the capacity estimate is lower.",
        file,
        line: sendsResponse.line,
        evidence: sendsResponse.text.trim(),
      }));
    }

    for (const row of rows) {
      if (/\bSELECT\b/i.test(row.text) && /\bFROM\b/i.test(row.text) && !/\bLIMIT\b/i.test(row.text) && !/\bWHERE\b/i.test(row.text)) {
        signals.unboundedSelect = true;
        alerts.push(alert({
          kind: "scalability",
          severity: "high",
          ruleId: "unbounded-select",
          title: "A query reads an entire table",
          impact: "The response grows with every row. More shoppers make the page slower, so the capacity estimate is lower.",
          file,
          line: row.line,
          evidence: row.text.trim(),
        }));
      }
      if (/\bopenDb\(/.test(row.text)) {
        signals.perRequestDb = true;
        alerts.push(alert({
          kind: "scalability",
          severity: "high",
          ruleId: "per-request-db",
          title: "The database opens on every request",
          impact: "Each shopper pays to open a new database connection, so the capacity estimate is lower.",
          file,
          line: row.line,
          evidence: row.text.trim(),
        }));
      }
      if (/\bsessions\s*=\s*\{\s*\}/.test(row.text)) {
        signals.memorySessions = true;
        alerts.push(alert({
          kind: "scalability",
          severity: "high",
          ruleId: "memory-sessions",
          title: "Sessions are kept in one process",
          impact: "The session map is not shared across processes and is dropped on restart, so the capacity estimate is lower.",
          file,
          line: row.line,
          evidence: row.text.trim(),
        }));
      }
      if (/<script\b/i.test(row.text) && !/\bdefer\b/.test(row.text) && !/\basync\b/.test(row.text)) {
        alerts.push(alert({
          kind: "performance",
          severity: "high",
          ruleId: "render-blocking-script",
          title: "A script blocks the page while it loads",
          impact: "This page can load late, and that can affect SEO.",
          file,
          line: row.line,
          evidence: row.text.trim(),
        }));
      }
      if (/<title>\s*<\/title>/.test(row.text)) {
        alerts.push(alert({
          kind: "performance",
          severity: "medium",
          ruleId: "empty-document-title",
          title: "The page title is empty",
          impact: "Search results can show a blank title, and that can affect SEO.",
          file,
          line: row.line,
          evidence: row.text.trim(),
        }));
      }
    }
  }

  for (const file of diff.binary) {
    const absolute = path.join(worktree, file);
    if (!fs.existsSync(absolute)) continue;
    const bytes = fs.statSync(absolute).size;
    if (bytes < 500_000 || !/\.(bmp|png|jpe?g|gif|webp)$/i.test(file)) continue;
    const base = path.basename(file);
    const refs = [];
    for (const [source, rows] of diff.files) {
      if (diff.binary.includes(source)) continue;
      for (const row of rows) {
        if (row.text.includes(base)) refs.push({ file: source, line: row.line, text: row.text.trim() });
      }
    }
    const targets = refs.length ? refs : [{ file, line: 1, text: `${base} is ${formatBytes(bytes)}` }];
    for (const target of targets) {
      alerts.push(alert({
        kind: "performance",
        severity: "high",
        ruleId: "large-image",
        title: "A hero image is large enough to delay the page",
        impact: "This page can load late, and that can affect SEO.",
        file: target.file,
        line: target.line,
        evidence: `${file} is ${formatBytes(bytes)}. ${target.text}`.trim(),
      }));
    }
  }

  return { alerts, signals };
}

function alert(fields) {
  return {
    id: `${fields.kind}-${fields.ruleId}-${fields.line}`,
    ...fields,
  };
}
