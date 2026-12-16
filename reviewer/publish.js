import fs from "node:fs";

const token = process.env.GITHUB_TOKEN;
const repository = process.env.GITHUB_REPOSITORY;
const pullNumber = process.env.PR_NUMBER;
const file = process.argv[2];

if (!file) {
  console.error("Usage: node reviewer/publish.js <review.json>");
  process.exit(1);
}
if (!token || !repository || !pullNumber) {
  console.error("GITHUB_TOKEN, GITHUB_REPOSITORY, and PR_NUMBER are required");
  process.exit(1);
}

const review = JSON.parse(fs.readFileSync(file, "utf8"));
const comments = inlineComments(review.alerts);
const body = summary(review);
const commitId = process.env.REVIEW_HEAD || review.headSha;

try {
  const posted = await github(`/repos/${repository}/pulls/${pullNumber}/reviews`, {
    method: "POST",
    body: { commit_id: commitId, event: "COMMENT", body, comments },
  });
  console.log(`posted review ${posted.id} with ${comments.length} inline comments`);
} catch (error) {
  if (error.status !== 422) throw error;
  console.error(`inline review was rejected (${error.message}); posting the summary and comments separately`);
  const posted = await github(`/repos/${repository}/pulls/${pullNumber}/reviews`, {
    method: "POST",
    body: { commit_id: commitId, event: "COMMENT", body },
  });
  console.log(`posted summary review ${posted.id}`);
  for (const comment of comments) {
    try {
      await github(`/repos/${repository}/pulls/${pullNumber}/comments`, {
        method: "POST",
        body: { commit_id: commitId, ...comment },
      });
    } catch (commentError) {
      console.error(`skipped ${comment.path}:${comment.line}: ${commentError.message}`);
    }
  }
}

function summary(review) {
  const counts = countAlerts(review.alerts);
  const users = review.scalability?.estimatedConcurrentUsers;
  const securityLine = counts.security
    ? `**Security:** ${counts.security} warning${counts.security === 1 ? "" : "s"}. These can be a security breach.`
    : "**Security:** no alerts on this diff.";
  const performanceLine = counts.performance
    ? `**Performance:** ${counts.performance} warning${counts.performance === 1 ? "" : "s"}. This page can load late, and that can affect SEO.`
    : "**Performance:** no alerts on this diff.";
  const scaleLine = users == null
    ? `**Scalability:** no capacity number. ${review.scalability?.method || ""}`
    : `**Scalability:** about ${users} concurrent users. ${review.scalability?.method || ""}`;
  const rows = review.alerts.map((alert) => `| ${alert.kind} | ${alert.severity} | ${alert.file || "n/a"}:${alert.line || ""} | ${escapeCell(alert.title)} |`);
  const table = rows.length
    ? ["| Kind | Severity | Location | Finding |", "| --- | --- | --- | --- |", ...rows].join("\n")
    : "No security, performance, or scalability alerts on this pull request.";
  const payload = Buffer.from(JSON.stringify(review)).toString("base64");
  return ["## Factori review", "", securityLine, "", performanceLine, "", scaleLine, "", table, "", `<!-- factori-review ${payload} -->`].join("\n");
}

function inlineComments(alerts) {
  const groups = new Map();
  for (const alert of alerts) {
    if (!alert.file || !alert.line) continue;
    const key = `${alert.file}:${alert.line}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(alert);
  }
  return [...groups.values()].map((items) => ({
    path: items[0].file,
    line: items[0].line,
    side: "RIGHT",
    body: items.map(commentBody).join("\n\n"),
  }));
}

function commentBody(alert) {
  const kind = alert.kind.charAt(0).toUpperCase() + alert.kind.slice(1);
  const evidence = alert.evidence ? `\n\n\`\`\`\n${alert.evidence.replace(/```/g, "'''")}\n\`\`\`` : "";
  return `**${kind} · ${alert.severity}**\n\n${alert.title}\n\n${alert.impact}${evidence}`;
}

function countAlerts(alerts) {
  const counts = { security: 0, performance: 0, scalability: 0 };
  for (const alert of alerts) counts[alert.kind] += 1;
  return counts;
}

function escapeCell(value) {
  return String(value).replace(/\|/g, "\\|").replace(/\n/g, " ");
}

async function github(path, { method, body }) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "factori-review",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { message: text }; }
  if (!response.ok) {
    const error = new Error(json.message || text);
    error.status = response.status;
    throw error;
  }
  return json;
}
