import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDiff } from "./diff.js";
import { attachLighthouse, measureRoutes } from "./lighthouse.js";
import { estimateCapacity, probeCapacity } from "./probe.js";
import { scanSecurity, securityAlerts } from "./security.js";
import { staticFindings } from "./static.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const head = process.env.REVIEW_HEAD || process.argv[2];
const base = process.env.REVIEW_BASE || "main";

if (!head) {
  console.error("Usage: node reviewer/run.js <branch>");
  process.exit(1);
}

const review = await runReview(head, base);
const outputPath = process.env.REVIEW_OUTPUT
  ? path.resolve(repoRoot, process.env.REVIEW_OUTPUT)
  : path.join(repoRoot, "reviews", `${review.id}.json`);
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(review, null, 2)}\n`);
console.log(`wrote ${path.relative(repoRoot, outputPath)} (${review.alerts.length} alerts, about ${review.scalability.estimatedConcurrentUsers ?? "n/a"} users)`);

async function runReview(target, baseRef) {
  const headSha = git(["rev-parse", "--verify", target]).trim();
  const baseSha = git(["rev-parse", "--verify", baseRef]).trim();
  const title = git(["log", "-1", "--format=%s", headSha]).trim();
  const diffText = git(["diff", "--unified=3", `${baseSha}...${headSha}`]);
  const diff = parseDiff(diffText);
  const checkoutIsHead = git(["rev-parse", "HEAD"]).trim() === headSha;
  const scanRoot = checkoutIsHead ? repoRoot : path.join(os.tmpdir(), `factori-wt-${headSha.slice(0, 12)}`);
  if (!checkoutIsHead) resetWorktree(scanRoot, headSha);

  let shop = null;
  const alerts = [];
  let routes = [];
  let lighthouseError = null;
  let scalability = {
    estimatedConcurrentUsers: null,
    breakpoint: "The load probe did not finish",
    confidence: "low",
    method: "The shop did not stay up long enough for a load probe. This is an estimate, not a production capacity test.",
    samples: [],
  };

  try {
    linkModules(scanRoot);
    alerts.push(...securityAlerts(scanSecurity(repoRoot, scanRoot), scanRoot, diff.files));
    const structural = staticFindings(diff, scanRoot);
    alerts.push(...structural.alerts);

    try {
      const port = await freePort();
      shop = startShop(scanRoot, port);
      const origin = `http://127.0.0.1:${port}`;
      await waitForHealth(origin, shop.child);
      const routePaths = ["/", "/search?q=lamp", "/product/1"];
      if (await routeExists(origin, "/sale")) routePaths.push("/sale");
      try {
        routes = await measureRoutes(origin, routePaths);
        attachLighthouse(alerts, routes);
      } catch (error) {
        lighthouseError = error.message;
        console.error(`lighthouse skipped: ${error.message}`);
      }
      try {
        const probe = await probeCapacity(origin);
        scalability = estimateCapacity(probe, structural.signals);
        if (structural.signals.unboundedSelect || structural.signals.perRequestDb || structural.signals.memorySessions || structural.signals.noCache || probe.crossedAt) {
          const anchor = alerts.find((item) => item.kind === "scalability") || { file: null, line: null };
          alerts.push({
            id: "scalability-capacity-estimate",
            kind: "scalability",
            severity: scalability.estimatedConcurrentUsers < 40 ? "high" : "medium",
            title: `Estimated capacity is about ${scalability.estimatedConcurrentUsers} concurrent users`,
            impact: `The probe and the structural limits say the shop holds about ${scalability.estimatedConcurrentUsers} concurrent users before latency passes 2 seconds.`,
            file: anchor.file,
            line: anchor.line,
            evidence: scalability.method,
            ruleId: "capacity-estimate",
          });
        }
      } catch (error) {
        scalability = {
          ...scalability,
          method: `The load probe failed (${error.message}). Structural findings are still listed. This is an estimate, not a production capacity test.`,
        };
        console.error(`probe skipped: ${error.message}`);
      }
    } catch (error) {
      scalability = {
        ...scalability,
        method: `The shop did not start (${error.message}). Structural findings are still listed. This is an estimate, not a production capacity test.`,
      };
      console.error(`shop skipped: ${error.message}`);
    }

    const order = { security: 0, performance: 1, scalability: 2 };
    alerts.sort((a, b) => order[a.kind] - order[b.kind] || (a.line || 0) - (b.line || 0));
    const id = process.env.REVIEW_OUTPUT ? "pull" : target.replaceAll("/", "-");
    return {
      id,
      branch: target,
      base: baseRef,
      headSha,
      baseSha,
      title,
      generatedAt: new Date().toISOString(),
      alerts,
      scalability,
      lighthouse: { routes, error: lighthouseError },
    };
  } finally {
    if (shop) stopShop(shop);
    if (!checkoutIsHead) {
      spawnSync("git", ["worktree", "remove", "--force", scanRoot], { cwd: repoRoot });
      fs.rmSync(scanRoot, { recursive: true, force: true });
    }
  }
}

function git(args) {
  const result = spawnSync("git", args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new Error((result.stderr || `git ${args.join(" ")} failed`).trim());
  }
  return result.stdout;
}

function resetWorktree(worktree, target) {
  spawnSync("git", ["worktree", "remove", "--force", worktree], { cwd: repoRoot });
  fs.rmSync(worktree, { recursive: true, force: true });
  git(["worktree", "add", "--detach", worktree, target]);
}

function linkModules(worktree) {
  const source = path.join(repoRoot, "store/node_modules");
  const dest = path.join(worktree, "store/node_modules");
  if (worktree === repoRoot || fs.existsSync(dest) || !fs.existsSync(source)) return;
  fs.symlinkSync(source, dest, "dir");
}

function startShop(worktree, port) {
  const dbFile = path.join(os.tmpdir(), `factori-review-${path.basename(worktree)}.sqlite`);
  fs.rmSync(dbFile, { force: true });
  const child = spawn(process.execPath, ["server.js"], {
    cwd: path.join(worktree, "store"),
    env: { ...process.env, PORT: String(port), SHOP_DB: dbFile, NODE_NO_WARNINGS: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  child.stdout.on("data", (chunk) => { logs += chunk; });
  child.stderr.on("data", (chunk) => { logs += chunk; });
  return { child, dbFile, logs: () => logs };
}

function stopShop(shop) {
  if (shop.child.exitCode == null) shop.child.kill("SIGTERM");
  fs.rmSync(shop.dbFile, { force: true });
  fs.rmSync(`${shop.dbFile}-shm`, { force: true });
  fs.rmSync(`${shop.dbFile}-wal`, { force: true });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

async function waitForHealth(origin, child) {
  const started = Date.now();
  while (Date.now() - started < 10000) {
    if (child.exitCode != null) throw new Error("Shop exited before it was ready");
    try {
      const response = await fetch(`${origin}/health`);
      if (response.ok) return;
    } catch {
      // retry until the shop listens
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error("Shop did not start");
}

async function routeExists(origin, routePath) {
  const response = await fetch(new URL(routePath, origin));
  return response.status === 200;
}
