import express from "express";

const repository = process.env.GITHUB_REPOSITORY || "mohitkrsuman/factori";
const cache = { at: 0, pulls: null, details: new Map() };
const ttlMs = 30000;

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
  const summaries = await withPublicFallback(listPullsFromApi, listPullsFromPages);
  cache.at = Date.now();
  cache.pulls = summaries;
  return summaries;
}

async function loadPull(id) {
  const cached = cache.details.get(id);
  if (cached && Date.now() - cached.at < ttlMs) return cached.value;
  const value = await withPublicFallback(() => loadPullFromApi(id), () => loadPullFromPages(id));
  cache.details.set(id, { at: Date.now(), value });
  return value;
}

async function listPullsFromApi() {
  const pulls = await github(`/repos/${repository}/pulls?state=open&per_page=30`);
  const summaries = [];
  for (const pull of pulls) {
    const reviews = await github(`/repos/${repository}/pulls/${pull.number}/reviews`);
    summaries.push(presentPull(pull, parseFactoriReview(reviews)));
  }
  return summaries;
}

async function loadPullFromApi(id) {
  const pull = await github(`/repos/${repository}/pulls/${id}`);
  if (!pull?.number) return null;
  const reviews = await github(`/repos/${repository}/pulls/${pull.number}/reviews`);
  const review = parseFactoriReview(reviews);
  const diff = await github(`/repos/${repository}/pulls/${pull.number}`, "application/vnd.github.diff");
  return detail(pull, review, diff);
}

async function listPullsFromPages() {
  const html = await page(`https://github.com/${repository}/pulls`);
  const results = openPulls(html);
  const summaries = [];
  for (const item of results) {
    const pullPage = await page(item.permalink);
    summaries.push(presentPull(pullFromPage(item.number, item.title, item.permalink, pullPage), parseFactoriReviewHtml(pullPage)));
  }
  return summaries;
}

async function loadPullFromPages(id) {
  const permalink = `https://github.com/${repository}/pull/${id}`;
  const pullPage = await page(permalink);
  const pull = pullFromPage(Number(id), documentTitle(pullPage), permalink, pullPage);
  if (!pull.head.ref) return null;
  const review = parseFactoriReviewHtml(pullPage);
  const diff = await page(`https://patch-diff.githubusercontent.com/raw/${repository}/pull/${id}.diff`);
  return detail(pull, review, diff);
}

function detail(pull, review, diff) {
  return {
    pull: presentPull(pull, review),
    review,
    diff,
    status: review ? "done" : "pending",
    error: null,
  };
}

async function withPublicFallback(fromApi, fromPages) {
  try {
    return await fromApi();
  } catch (error) {
    if (!/GitHub (403|429)/.test(error.message)) throw error;
    return fromPages();
  }
}

function openPulls(html) {
  const match = html.match(/<script type="application\/json" data-target="react-app\.embeddedData">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("GitHub pulls page had no pull list");
  const data = JSON.parse(match[1]);
  const results = data?.payload?.repoPullsDashboardContentRoute?.results;
  if (!Array.isArray(results)) throw new Error("GitHub pulls page had no pull list");
  return results.filter((item) => String(item.displayState || item.state || "").includes("OPEN"));
}

function pullFromPage(number, title, permalink, html) {
  return {
    number: Number(number),
    title: title || documentTitle(html),
    html_url: permalink,
    head: { ref: quoted(html, "headBranch") },
    base: { ref: quoted(html, "baseBranch") || "main" },
  };
}

function quoted(html, key) {
  const match = html.match(new RegExp(`"${key}":"([^"]*)"`));
  return match ? match[1] : "";
}

function documentTitle(html) {
  const match = html.match(/<title>([^<]*)<\/title>/);
  if (!match) return "";
  return match[1].replace(/ · Pull Request #\d+.*$/, "").replace(/ by [\w-]+$/, "").trim();
}

function parseFactoriReviewHtml(html) {
  const decoded = html.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
  return parseFactoriReview([{ body: decoded }]);
}

async function page(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "factori-dashboard", Accept: "text/html, text/plain" },
    redirect: "follow",
  });
  if (!response.ok) throw new Error(`GitHub page ${response.status}`);
  return response.text();
}

function presentPull(pull, review) {
  const counts = { security: 0, performance: 0, scalability: 0 };
  for (const alert of review?.alerts || []) counts[alert.kind] += 1;
  return {
    id: String(pull.number),
    number: pull.number,
    branch: pull.head.ref,
    base: pull.base.ref,
    title: pull.title,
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
