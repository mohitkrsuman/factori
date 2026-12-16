import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { lineIsAdded } from "./diff.js";

const TITLES = {
  "sql-string-built-from-request": "Search query is built from the request",
  "html-injection-from-query": "Sale banner HTML comes from the query string",
  "hardcoded-live-secret": "A live secret key is committed",
  "client-supplied-checkout-total": "Checkout trusts a client-supplied total",
  "admin-route-without-auth": "An admin route does not check auth",
};

export function findSemgrep(repoRoot) {
  const candidates = [
    process.env.SEMGREP_BIN,
    path.join(repoRoot, "reviewer/.venv/bin/semgrep"),
    "/tmp/factori-semgrep-venv/bin/semgrep",
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  const which = spawnSync("which", ["semgrep"], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
  throw new Error("Semgrep is not installed. Set SEMGREP_BIN or install it into reviewer/.venv.");
}

function snippet(filePath, line) {
  const rows = fs.readFileSync(filePath, "utf8").split("\n");
  const start = Math.max(0, line - 2);
  const end = Math.min(rows.length, line + 1);
  return rows.slice(start, end).join("\n").trim();
}

export function scanSecurity(repoRoot, worktree) {
  const bin = findSemgrep(repoRoot);
  const result = spawnSync(bin, [
    "scan",
    "--config", path.join(repoRoot, "reviewer/rules/security.yml"),
    "--json",
    "--quiet",
    "--metrics=off",
    "--disable-version-check",
    path.join(worktree, "store"),
  ], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  const stdout = result.stdout || "";
  if (!stdout.trim().startsWith("{")) {
    throw new Error((result.stderr || "Semgrep did not return JSON").trim());
  }
  const parsed = JSON.parse(stdout);
  if (parsed.errors?.length && !parsed.results) {
    throw new Error(parsed.errors.map((error) => error.message || JSON.stringify(error)).join("\n"));
  }
  return parsed.results || [];
}

export function securityAlerts(results, worktree, addedFiles) {
  const alerts = [];
  const seen = new Set();
  for (const result of results) {
    const relative = path.relative(worktree, result.path).split(path.sep).join("/");
    const pin = lineIsAdded(addedFiles, relative, result.start.line, result.end.line);
    if (!pin) continue;
    const ruleId = result.check_id.split(".").pop();
    const key = `${ruleId}:${relative}:${pin}`;
    if (seen.has(key)) continue;
    seen.add(key);
    alerts.push({
      id: `security-${ruleId}-${pin}`,
      kind: "security",
      severity: "critical",
      title: TITLES[ruleId] || ruleId,
      impact: result.extra.message,
      file: relative,
      line: pin,
      evidence: snippet(path.join(worktree, relative), pin),
      ruleId,
    });
  }
  return alerts;
}
