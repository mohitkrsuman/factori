import express from "express";

const repository = process.env.GITHUB_REPOSITORY || "mohitkrsuman/factori";
const cache = { at: 0, pulls: null, details: new Map() };
const ttlMs = 5000;

const app = express();

app.get("/api/pulls", async (req, res) => {
  try {
    res.json(await listPulls());
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.get("/api/pulls/:id", async (req, res) => {
  try {
    const detail = await loadPull(req.params.id);
    if (!detail) {
      res.status(404).json({ error: "No pull request with that id" });
      return;
    }
    res.json(detail);
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.listen(8787, "127.0.0.1", () => {
  console.log("api-listening port=8787");
});

async function listPulls() {
  if (cache.pulls && Date.now() - cache.at < ttlMs) return cache.pulls;
  const pulls = await github(`/repos/${repository}/pulls?state=open&per_page=30`);
  const summaries = [];
  for (const pull of pulls) {
    const reviews = await github(`/repos/${repository}/pulls/${pull.number}/reviews`);
    summaries.push(presentPull(pull, parseFactoriReview(reviews)));
  }
  cache.at = Date.now();
  cache.pulls = summaries;
  return summaries;
}

async function loadPull(id) {
  const cached = cache.details.get(id);
  if (cached && Date.now() - cached.at < ttlMs) return cached.value;
  const pull = await github(`/repos/${repository}/pulls/${id}`);
  if (!pull?.number) return null;
  const reviews = await github(`/repos/${repository}/pulls/${pull.number}/reviews`);
  const review = parseFactoriReview(reviews);
  const diff = await github(`/repos/${repository}/pulls/${pull.number}`, "application/vnd.github.diff");
  const value = {
    pull: presentPull(pull, review),
    review,
    diff,
    status: review ? "done" : "pending",
    error: null,
  };
  cache.details.set(id, { at: Date.now(), value });
  return value;
}

function presentPull(pull, review) {
  const counts = { security: 0, performance: 0, scalability: 0 };
  for (const alert of review?.alerts || []) counts[alert.kind] += 1;
  return {
    id: String(pull.number),
    number: pull.number,
    branch: pull.head.ref,
    base: pull.base.ref,
    title: review?.title || pull.title,
    htmlUrl: pull.html_url,
    generatedAt: review?.generatedAt || null,
    reviewed: Boolean(review),
    counts,
    estimatedConcurrentUsers: review?.scalability?.estimatedConcurrentUsers ?? null,
    status: review ? "done" : "pending",
  };
}

function parseFactoriReview(reviews) {
  const matches = [...reviews].reverse().filter((review) => review.body?.includes("factori-review"));
  for (const review of matches) {
    const match = review.body.match(/<!-- factori-review\s+([A-Za-z0-9+/=]+) -->/);
    if (!match) continue;
    try {
      return JSON.parse(Buffer.from(match[1], "base64").toString("utf8"));
    } catch {
      // try the next review if this payload is not JSON
    }
  }
  return null;
}

async function github(path, accept = "application/vnd.github+json") {
  const headers = {
    Accept: accept,
    "User-Agent": "factori-dashboard",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(`https://api.github.com${path}`, { headers });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GitHub ${response.status}: ${text.slice(0, 180)}`);
  }
  if (accept.includes("diff")) return response.text();
  return response.json();
}
