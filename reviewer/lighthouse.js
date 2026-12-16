import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";

export async function measureRoutes(origin, routePaths) {
  const chrome = await launch({
    chromeFlags: ["--headless=new", "--disable-gpu", "--no-sandbox"],
  });
  const routes = [];
  try {
    for (const routePath of routePaths) {
      const url = new URL(routePath, origin).toString();
      const result = await lighthouse(url, {
        port: chrome.port,
        logLevel: "error",
        output: "json",
        onlyCategories: ["performance", "seo"],
        disableStorageReset: true,
      });
      const lhr = result.lhr;
      const audit = (id) => lhr.audits[id] || {};
      const route = {
        path: routePath,
        lcpMs: audit("largest-contentful-paint").numericValue ?? null,
        lcpDisplay: audit("largest-contentful-paint").displayValue || "",
        blockingScore: audit("render-blocking-resources").score,
        blockingDisplay: audit("render-blocking-resources").displayValue || "",
        titleScore: audit("document-title").score,
        metaScore: audit("meta-description").score,
        bytes: audit("total-byte-weight").numericValue ?? null,
        performanceScore: lhr.categories?.performance?.score ?? null,
        seoScore: lhr.categories?.seo?.score ?? null,
      };
      routes.push(route);
      console.log(`lighthouse ${routePath} lcp=${route.lcpDisplay || route.lcpMs} seo=${route.seoScore} bytes=${route.bytes}`);
    }
  } finally {
    await chrome.kill();
  }
  return routes;
}

export function attachLighthouse(alerts, routes) {
  const withLcp = routes.filter((route) => route.lcpMs > 2500);
  const worstLcp = withLcp.sort((a, b) => b.lcpMs - a.lcpMs)[0];
  const blocking = routes.filter((route) => route.blockingScore != null && route.blockingScore < 1);
  const untitled = routes.filter((route) => route.titleScore === 0);
  const undescribed = routes.filter((route) => route.metaScore === 0);
  const heaviest = routes.filter((route) => route.bytes > 1_000_000).sort((a, b) => b.bytes - a.bytes)[0];

  for (const item of alerts) {
    if (item.ruleId === "large-image" && worstLcp) {
      item.evidence += `\nLighthouse largest contentful paint on ${worstLcp.path} was ${worstLcp.lcpDisplay || `${Math.round(worstLcp.lcpMs)} ms`}.`;
      if (heaviest) item.evidence += ` Heaviest route weight was ${formatBytes(heaviest.bytes)}.`;
    }
    if (item.ruleId === "render-blocking-script" && blocking.length) {
      item.evidence += `\nLighthouse flagged render-blocking resources on ${blocking.map((route) => route.path).join(", ")}.`;
    }
    if (item.ruleId === "empty-document-title" && untitled.length) {
      item.evidence += `\nLighthouse audit document-title failed on ${untitled.map((route) => route.path).join(", ")}.`;
    }
    if (item.ruleId === "missing-meta-description" && undescribed.length) {
      item.evidence += `\nLighthouse audit meta-description failed on ${undescribed.map((route) => route.path).join(", ")}.`;
    }
  }
}

function formatBytes(bytes) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.round(bytes / 1000)} KB`;
}
