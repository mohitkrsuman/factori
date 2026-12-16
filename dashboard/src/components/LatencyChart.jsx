import { useState } from "react";

const WIDTH = 320;
const HEIGHT = 150;
const PAD = { top: 20, right: 8, bottom: 24, left: 8 };

/** Bar chart of load-probe latency at each concurrency level (one series). */
export default function LatencyChart({ samples, percentile = "p95" }) {
  const [active, setActive] = useState(null);
  if (!samples?.length) return null;

  const max = Math.max(...samples.map((sample) => sample.latencyMs || 0), 1) * 1.15;
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / samples.length;
  const barW = Math.min(36, slot * 0.5);
  const y = (value) => PAD.top + plotH - (value / max) * plotH;

  return (
    <figure className="chart">
      <div className="chart-plot">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${percentile} latency by concurrent connections`}>
          {[0.5, 1].map((tick) => (
            <line key={tick} className="chart-grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(max * tick / 1.15)} y2={y(max * tick / 1.15)} />
          ))}
          <line className="chart-axis" x1={PAD.left} x2={WIDTH - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} />
          {samples.map((sample, index) => {
            const cx = PAD.left + slot * index + slot / 2;
            const top = y(sample.latencyMs || 0);
            const h = Math.max(2, PAD.top + plotH - top);
            const radius = Math.min(4, barW / 2, h);
            const x = cx - barW / 2;
            const base = PAD.top + plotH;
            const path = `M${x},${base} V${base - h + radius} Q${x},${base - h} ${x + radius},${base - h} H${x + barW - radius} Q${x + barW},${base - h} ${x + barW},${base - h + radius} V${base} Z`;
            return (
              <g
                key={sample.connections}
                className={active === index ? "chart-bar active" : "chart-bar"}
                tabIndex={0}
                onPointerEnter={() => setActive(index)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                aria-label={`${sample.connections} connections: ${sample.latencyMs} milliseconds`}
              >
                <rect className="chart-hit" x={cx - slot / 2} y={PAD.top} width={slot} height={plotH} />
                <path className="chart-mark" d={path} />
                <text className="chart-value" x={cx} y={base - h - 6} textAnchor="middle">{sample.latencyMs} ms</text>
                <text className="chart-label" x={cx} y={HEIGHT - 6} textAnchor="middle">{sample.connections}</text>
              </g>
            );
          })}
        </svg>
        {active != null && (
          <div className="chart-tooltip" style={{ left: `${((PAD.left + slot * active + slot / 2) / WIDTH) * 100}%` }}>
            <strong>{samples[active].latencyMs} ms</strong>
            <span>{percentile} at {samples[active].connections} connections</span>
          </div>
        )}
      </div>
      <figcaption>{percentile} latency (ms) by concurrent connections</figcaption>
    </figure>
  );
}
