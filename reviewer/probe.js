import autocannon from "autocannon";

const LEVELS = [5, 15, 30, 60];

export async function probeCapacity(origin) {
  const samples = [];
  let supported = 1;
  let crossedAt = null;
  let percentileName = "p97.5";

  for (const connections of LEVELS) {
    const result = await autocannon({
      url: `${origin}/`,
      connections,
      duration: 2,
      timeout: 5,
    });
    const latency = result.latency;
    const value = latency.p95 ?? latency.p97_5;
    percentileName = latency.p95 == null ? "p97.5" : "p95";
    samples.push({ connections, latencyMs: value });
    console.log(`probe concurrency=${connections} ${percentileName}=${value}ms`);
    if (value > 2000) {
      crossedAt = connections;
      break;
    }
    supported = connections;
  }

  return { supported, crossedAt, samples, percentileName };
}

export function estimateCapacity(probe, signals) {
  let estimate = probe.supported;
  const reasons = [];
  if (signals.unboundedSelect) {
    estimate = Math.floor(estimate / 2);
    reasons.push("an unbounded SELECT");
  }
  if (signals.perRequestDb) {
    estimate = Math.floor(estimate / 2);
    reasons.push("a database opened on each request");
  }
  if (signals.memorySessions) {
    estimate = Math.min(estimate, 40);
    reasons.push("an in-memory session map");
  }
  if (signals.noCache) {
    estimate = Math.floor(estimate * 0.75);
    reasons.push("no cache on new responses");
  }
  estimate = Math.max(1, estimate);

  const crossed = probe.crossedAt
    ? `${probe.percentileName} latency crossed 2 seconds at ${probe.crossedAt} concurrent requests.`
    : `${probe.percentileName} latency stayed under 2 seconds through ${probe.supported} concurrent requests.`;
  const adjustment = reasons.length
    ? ` Ceiling lowered from ${probe.supported} to ${estimate} because the diff adds ${joinReasons(reasons)}.`
    : " No structural limits showed up in the diff. Higher concurrency was not probed.";
  const method = `Short local load probe of GET / (2 seconds at concurrency ${LEVELS.join(", ")}). ${crossed}${adjustment} This is an estimate, not a production capacity test.`;

  return {
    estimatedConcurrentUsers: estimate,
    breakpoint: probe.crossedAt
      ? `${probe.percentileName} latency crossed 2 seconds at ${probe.crossedAt} concurrent users`
      : `${probe.percentileName} latency stayed under 2 seconds through ${probe.supported} concurrent users`,
    confidence: "low",
    method,
    samples: probe.samples,
  };
}

function joinReasons(reasons) {
  if (reasons.length === 1) return reasons[0];
  return `${reasons.slice(0, -1).join(", ")} and ${reasons.at(-1)}`;
}
