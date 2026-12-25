import { useEffect, useState } from "react";
import { dateOfWeek, formatShortDate } from "../../shared/timeline";
import type {
  CalendarMetricsRecord,
  CollaborationEdgeRecord,
  DeliveryMetricRecord,
  EmployeeRecord,
  MetricTrend,
  SurveyDimensionYear,
} from "../../shared/types";

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

interface BarColumn {
  title: string;
  values: number[];
  max: number;
  /** Comparison line: the team median, or an even split. */
  reference: { label: string; value: number };
  format: (v: number) => string;
  highlight: (v: number) => boolean;
}

/** Two aligned bar columns with one row per person, each with its own comparison line. */
function PairedBars({ names, columns, ariaLabel }: { names: string[]; columns: [BarColumn, BarColumn]; ariaLabel: string }) {
  const rowH = 32;
  const topPad = 28;
  const svgH = topPad + names.length * rowH + 20;
  const colX = [138, 378];
  const barW = 150;

  return (
    <svg viewBox={`0 0 580 ${svgH}`} width="100%" role="img" aria-label={ariaLabel}>
      {columns.map((col, c) => {
        const refX = colX[c] + (col.reference.value / col.max) * barW;
        return (
          <g key={col.title}>
            <text x={colX[c]} y="16" fontSize="12" fontWeight="600" fill="#44516A">
              {col.title}
            </text>
            {col.values.map((v, i) => {
              const y = topPad + i * rowH;
              const w = Math.max(2, (v / col.max) * barW);
              const hot = col.highlight(v);
              return (
                <g key={names[i]}>
                  <rect x={colX[c]} y={y + 7} width={w} height="15" rx="3" fill={hot ? "#C0392B" : "#7F9CC8"} />
                </g>
              );
            })}
            <line x1={refX} y1={topPad} x2={refX} y2={svgH - 18} stroke="#66728A" strokeDasharray="3 3" />
            <text x={refX} y={svgH - 5} textAnchor="middle" fontSize="11" fill="#66728A">
              {col.reference.label}
            </text>
            {/* Drawn last, so the white outline keeps the values readable over the line. */}
            {col.values.map((v, i) => {
              const hot = col.highlight(v);
              const w = Math.max(2, (v / col.max) * barW);
              const y = topPad + i * rowH;
              return (
                <text key={names[i]} x={colX[c] + w + 6} y={y + 19} fontSize="12" fontWeight={hot ? "600" : "400"} fill={hot ? "#C0392B" : "#44516A"} stroke="#FFFFFF" strokeWidth="4" paintOrder="stroke" strokeLinejoin="round">
                {col.format(v)}
              </text>
              );
            })}
          </g>
        );
      })}
      {names.map((name, i) => (
        <text key={name} x="0" y={topPad + i * rowH + 19} fontSize="12.5" fill="#14213d">
          {name}
        </text>
      ))}
    </svg>
  );
}

/** 1. Who carries the review work, and who is left with time to concentrate. */
export function CollaborativeLoadChart({
  delivery,
  calendar,
}: {
  delivery: DeliveryMetricRecord[];
  calendar: CalendarMetricsRecord[];
}) {
  const rows = delivery
    .map((d) => ({
      name: d.employeeName,
      share: d.shareOfTeamBlockingReviewsPct,
      focus: calendar.find((x) => x.employeeId === d.employeeId)!.dailyFocusBlockHours,
    }))
    .sort((a, b) => b.share - a.share);
  const even = 100 / rows.length;
  const focusMedian = median(rows.map((r) => r.focus));

  return (
    <PairedBars
      ariaLabel="Share of blocking reviews and hours of uninterrupted time a day, per person"
      names={rows.map((r) => r.name)}
      columns={[
        {
          title: "Blocking reviews, share of team",
          values: rows.map((r) => r.share),
          max: 55,
          reference: { label: `Even split ${even}%`, value: even },
          format: (v) => `${v}%`,
          highlight: (v) => v >= even * 2.5,
        },
        {
          title: "Uninterrupted time a day",
          values: rows.map((r) => r.focus),
          max: Math.max(6, ...rows.map((r) => r.focus)),
          reference: { label: `Median ${focusMedian.toFixed(1)} h`, value: focusMedian },
          format: (v) => `${v.toFixed(1)} h`,
          highlight: (v) => v <= focusMedian / 2,
        },
      ]}
    />
  );
}

/** 2. The manager's own habits: presence in people's working meetings, and 1:1s held. */
export function ManagerMirrorChart({ calendar }: { calendar: CalendarMetricsRecord[] }) {
  const rows = [...calendar].sort((a, b) => b.managerAttendedRoutineMeetingsPct - a.managerAttendedRoutineMeetingsPct);
  const attendMedian = Math.round(median(rows.map((r) => r.managerAttendedRoutineMeetingsPct)));

  return (
    <PairedBars
      ariaLabel="Share of each person's working meetings you joined, and 1:1s held in the last four weeks"
      names={rows.map((r) => r.employeeName)}
      columns={[
        {
          title: "Their working meetings you joined",
          values: rows.map((r) => r.managerAttendedRoutineMeetingsPct),
          max: 100,
          reference: { label: `Median ${attendMedian}%`, value: attendMedian },
          format: (v) => `${v}%`,
          highlight: (v) => v >= attendMedian * 2,
        },
        {
          title: "1:1s held, last 4 weeks",
          values: rows.map((r) => r.oneOnOnesCompletedLast4Weeks),
          max: 4.6,
          reference: { label: "Planned 4", value: 4 },
          format: (v) => `${v}`,
          highlight: (v) => v <= 2,
        },
      ]}
    />
  );
}

/** 3. Pay against time in role. Shape shows the latest rating, so colour never carries meaning alone. */
export function PayEquityScatterChart({ employees, highlightId }: { employees: EmployeeRecord[]; highlightId?: string }) {
  const width = 560;
  const height = 285;
  const padL = 56;
  const padR = 26;
  const padT = 22;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const minX = 0;
  const maxX = 45; // months in role, with room for labels
  const minY = 0.84;
  const maxY = 1.08;

  const sx = (m: number) => padL + ((m - minX) / (maxX - minX)) * plotW;
  const sy = (c: number) => padT + plotH - ((c - minY) / (maxY - minY)) * plotH;

  return (
    <div style={{ width: "100%", overflowX: "auto" }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        role="img"
        aria-label={`Pay as a share of the band midpoint against months in role. ${employees.map((e) => `${e.name}: ${Math.round(e.compaRatio * 100)}%, ${e.positionTenureMonths} months`).join("; ")}.`}
      >
        {/* Y gridlines */}
        {[0.85, 0.9, 0.95, 1.0, 1.05].map((tick) => (
          <g key={tick}>
            <line
              x1={padL}
              y1={sy(tick)}
              x2={width - padR}
              y2={sy(tick)}
              stroke={tick === 1.0 ? "#2160C4" : "#E6EBF2"}
              strokeDasharray={tick === 1.0 ? "4 3" : undefined}
              strokeWidth={tick === 1.0 ? "1.2" : "1"}
            />
            <text
              x={padL - 8}
              y={sy(tick) + 4}
              textAnchor="end"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
              fill={tick === 1.0 ? "#2160C4" : "#66728A"}
            >
              {Math.round(tick * 100)}%
            </text>
          </g>
        ))}

        {/* Band midpoint annotation */}
        <text x={width - padR} y={sy(1.0) - 5} textAnchor="end" fontSize="10.5" fill="#2160C4" fontWeight="600">
          Band midpoint
        </text>

        {/* X gridlines */}
        {[0, 10, 20, 30, 40].map((m) => (
          <g key={m}>
            <line x1={sx(m)} y1={padT} x2={sx(m)} y2={padT + plotH} stroke="#F2F5FA" />
            <text
              x={sx(m)}
              y={padT + plotH + 16}
              textAnchor="middle"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
              fill="#66728A"
            >
              {m}
            </text>
          </g>
        ))}

        {/* Axis labels */}
        <text x={padL + plotW / 2} y={height - 8} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#44516A">
          Months in the current role
        </text>
        <text
          x="15"
          y={padT + plotH / 2}
          textAnchor="middle"
          fontSize="11.5"
          fontWeight="600"
          fill="#44516A"
          transform={`rotate(-90 15 ${padT + plotH / 2})`}
        >
          Pay, % of band midpoint
        </text>

        {/* Points */}
        {employees.map((e) => {
          const cx = sx(e.positionTenureMonths);
          const cy = sy(e.compaRatio);
          const latest = e.evalHistory[e.evalHistory.length - 1]?.rating ?? "Meets";
          const isExceeds = latest === "Exceeds";
          const isRaised = e.id === highlightId;
          const fill = isRaised ? "#C0392B" : isExceeds ? "#2160C4" : "#66728A";
          const firstName = e.name.split(" ")[0];

          // Hand-placed so that no two labels touch.
          const labelLayout: Record<string, { dx: number; dy: number; anchor: "start" | "end" | "middle" }> = {
            hannah: { dx: 0, dy: -12, anchor: "middle" },
            samir: { dx: -10, dy: 4, anchor: "end" },
          };
          const placement = labelLayout[e.id] ?? { dx: 10, dy: 4, anchor: "start" };

          return (
            <g key={e.id}>
              {isExceeds ? (
                <polygon
                  points={`${cx},${cy - 7} ${cx + 7},${cy} ${cx},${cy + 7} ${cx - 7},${cy}`}
                  fill={fill}
                  stroke="#fff"
                  strokeWidth="1.5"
                />
              ) : (
                <circle cx={cx} cy={cy} r="5.5" fill={fill} stroke="#fff" strokeWidth="1.5" />
              )}
              <text
                x={cx + placement.dx}
                y={cy + placement.dy}
                textAnchor={placement.anchor}
                fontSize="11.5"
                fontWeight={isRaised ? "700" : "500"}
                fill={isRaised ? "#C0392B" : "#14213d"}
                stroke="#FFFFFF"
                strokeWidth="3.5"
                paintOrder="stroke"
                strokeLinejoin="round"
              >
                {firstName} {Math.round(e.compaRatio * 100)}%
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#44516A", marginTop: 4, flexWrap: "wrap" }}>
        <span>◆ Latest rating “Exceeds”</span>
        <span>● Any other rating, or new</span>
        {highlightId && <span style={{ color: "#C0392B", fontWeight: 600 }}>◆ Raised in Week 6</span>}
      </div>
    </div>
  );
}

/** 4. Who works with whom, including the partner teams. */
export function CollaborationNetworkChart({
  employees,
  edges,
}: {
  employees: EmployeeRecord[];
  edges: CollaborationEdgeRecord[];
}) {
  const width = 560;
  const height = 300;

  // Deliberate, legible semantic coordinates (external stakeholders on left/right, team in center ring)
  const positions: Record<string, { x: number; y: number; external?: boolean }> = {
    "ext-eng": { x: 64, y: 65, external: true },
    "ext-clin": { x: 64, y: 155, external: true },
    "ext-prod": { x: 64, y: 245, external: true },
    "ext-fin": { x: 496, y: 155, external: true },

    priya: { x: 205, y: 95 },
    meiling: { x: 255, y: 42 },
    tomas: { x: 230, y: 225 },
    david: { x: 165, y: 268 },
    marcus: { x: 325, y: 252 },
    samir: { x: 410, y: 232 },
    elena: { x: 385, y: 155 },
    hannah: { x: 355, y: 65 },
  };

  const extLabels: Record<string, string> = {
    "ext-eng": "Platform Eng",
    "ext-clin": "Clinical Ops",
    "ext-prod": "Product Mgmt",
    "ext-fin": "Finance",
  };

  const inboundCounts: Record<string, number> = {};
  for (const edge of edges) {
    inboundCounts[edge.toId] = (inboundCounts[edge.toId] ?? 0) + edge.weight;
  }

  const davidCross = edges.filter(
    (e) => (e.fromId === "david" || e.toId === "david") && Boolean(e.toExternalTeam)
  ).length;

  return (
    <div style={{ width: "100%", overflowX: "auto" }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        role="img"
        aria-label="Network of regular working contacts within the team and with four partner teams"
      >
        {/* Edges */}
        {edges.map((e, idx) => {
          const p1 = positions[e.fromId];
          const p2 = positions[e.toId];
          if (!p1 || !p2) return null;
          const isHeavyInbound = e.toId === "priya" && e.weight >= 7;
          const isNewDavidBridge = (e.fromId === "david" || e.toId === "david") && Boolean(e.toExternalTeam);
          return (
            <line
              key={`${e.fromId}-${e.toId}-${idx}`}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={isHeavyInbound ? "#C0392B" : isNewDavidBridge ? "#0B7A2B" : "#B8C4D6"}
              strokeWidth={Math.max(1.2, e.weight * 0.42)}
              strokeOpacity={isHeavyInbound ? 0.78 : 0.7}
            />
          );
        })}

        {/* External team square nodes */}
        {Object.entries(extLabels).map(([id, label]) => {
          const p = positions[id];
          return (
            <g key={id}>
              <rect
                x={p.x - 46}
                y={p.y - 14}
                width="92"
                height="28"
                rx="5"
                fill="#EEF2F8"
                stroke="#AEB8C8"
                strokeWidth="1"
              />
              <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="#44516A">
                {label}
              </text>
            </g>
          );
        })}

        {/* Team member circular nodes */}
        {employees.map((e) => {
          const p = positions[e.id];
          if (!p) return null;
          const inW = inboundCounts[e.id] ?? 0;
          const isBottleneck = e.id === "priya" && inW >= 30;
          const isIsolated = e.id === "david" && davidCross === 0;
          const r = isBottleneck ? 16 : 11;
          const fill = isBottleneck ? "#C0392B" : isIsolated ? "#B45309" : "#2160C4";
          const first = e.name.split(" ")[0];

          return (
            <g key={e.id}>
              <circle cx={p.x} cy={p.y} r={r} fill={fill} stroke="#fff" strokeWidth="2" />
              <text
                x={p.x}
                y={p.y + r + 13}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight={isBottleneck || isIsolated ? "700" : "500"}
                fill={isBottleneck ? "#C0392B" : isIsolated ? "#B45309" : "#14213d"}
                stroke="#FFFFFF"
                strokeWidth="4"
                paintOrder="stroke"
                strokeLinejoin="round"
              >
                {first}
                {e.workMode === "Remote" ? " (R)" : ""}
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#44516A", marginTop: 4, flexWrap: "wrap" }}>
        <span>Boxes: partner teams</span>
        <span>(R): fully remote</span>
        <span>Thicker line: more contact each week</span>
      </div>
    </div>
  );
}

/**
 * 5. Five-year survey trend: team average against the company.
 * How far answers are spread is not kept or shown: with 7 people it hints at one person's answer.
 */
export function SurveyTrendChart({
  rows,
  dimension,
}: {
  rows: SurveyDimensionYear[];
  dimension: string;
}) {
  const series = rows.filter((r) => r.dimension === dimension).sort((a, b) => a.year - b.year);
  if (series.length === 0) return null;

  const width = 600;
  const height = 250;
  const padL = 36;
  const padR = 96;
  const padT = 16;
  const padB = 40;
  const innerPadX = 18;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const minY = 2.0;
  const maxY = 5.0;
  const sx = (idx: number) => padL + innerPadX + (idx / Math.max(1, series.length - 1)) * (plotW - innerPadX * 2);
  const sy = (val: number) => padT + plotH - ((Math.min(maxY, Math.max(minY, val)) - minY) / (maxY - minY)) * plotH;

  const meanPath = series.map((s, i) => `${i === 0 ? "M" : "L"} ${sx(i)} ${sy(s.teamMean)}`).join(" ");
  const benchPath = series.map((s, i) => `${i === 0 ? "M" : "L"} ${sx(i)} ${sy(s.companyBenchmark)}`).join(" ");

  const last = series[series.length - 1];
  const lastX = sx(series.length - 1);
  // Keep the two end labels from colliding.
  let teamLabelY = sy(last.teamMean) + 4;
  let benchLabelY = sy(last.companyBenchmark) + 4;
  if (Math.abs(teamLabelY - benchLabelY) < 16) {
    if (last.teamMean <= last.companyBenchmark) teamLabelY = benchLabelY + 16;
    else benchLabelY = teamLabelY + 16;
  }

  return (
    <svg
      className="chart-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${dimension}, 2022 to 2026: team average ${series.map((s) => s.teamMean.toFixed(1)).join(", ")}; company average ${last.companyBenchmark.toFixed(1)} in ${last.year}.`}
    >
      {[2, 3, 4, 5].map((v) => (
        <g key={v}>
          <line x1={padL} y1={sy(v)} x2={width - padR} y2={sy(v)} stroke="#E6EBF2" />
          <text x={padL - 8} y={sy(v) + 4} textAnchor="end" fontSize="12" fill="#66728A">
            {v}
          </text>
        </g>
      ))}

      <path d={benchPath} fill="none" stroke="#8290A6" strokeWidth="2" strokeDasharray="5 4" />
      <path d={meanPath} fill="none" stroke="#2160C4" strokeWidth="2.5" />

      {series.map((s, i) => (
        <g key={s.year}>
          <circle cx={sx(i)} cy={sy(s.teamMean)} r="4" fill="#2160C4" stroke="#fff" strokeWidth="1.5" />
          <text x={sx(i)} y={sy(s.teamMean) - 10} textAnchor="middle" fontSize="12" fontWeight="600" fill="#14213d">
            {s.teamMean.toFixed(1)}
          </text>
          <text x={sx(i)} y={padT + plotH + 18} textAnchor="middle" fontSize="12" fill="#44516A">
            {s.year}
          </text>
          <text x={sx(i)} y={padT + plotH + 33} textAnchor="middle" fontSize="11" fill="#66728A">
            n={s.respondents}
          </text>
        </g>
      ))}

      <text x={lastX + 12} y={teamLabelY} fontSize="12" fontWeight="600" fill="#2160C4">
        Your team
      </text>
      <text x={lastX + 12} y={benchLabelY} fontSize="12" fill="#66728A">
        Company
      </text>
    </svg>
  );
}

/**
 * 6. Weekly trend for one signal's key number: the weeks before the quarter for context,
 * the quarter so far, a recessive reference line, and a marker where your step took effect.
 * Single series, so no legend: the label above the chart names it. Hover snaps to the nearest week.
 * In the quarter review a dashed line adds what would have happened without the step.
 */
export function TrendChart({
  trend,
  currentWeek,
  showWithoutStep = false,
  small = false,
}: {
  trend: MetricTrend;
  currentWeek: number;
  showWithoutStep?: boolean;
  /** Set when the chart takes only part of the page width. */
  small?: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const pts = trend.points;

  // Phones and small charts get a narrower drawing with larger type, so labels stay readable once scaled down.
  const phone = useNarrowScreen();
  const narrow = phone || small;
  if (pts.length < 2) return null;

  const without = showWithoutStep ? (trend.withoutStep ?? []) : [];
  const fs = (size: number) => (narrow ? size * 1.25 : size);
  const width = narrow ? 380 : 560;
  const height = narrow ? 180 : 150;
  const padL = 34;
  const padR = narrow ? 158 : 132;
  const padT = 22;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const firstWeek = pts[0].week;
  const lastWeek = pts[pts.length - 1].week;
  const maxVal = Math.max(...pts.map((p) => p.value), ...without.map((p) => p.value), trend.reference?.value ?? 0);
  const step = maxVal > 40 ? 20 : maxVal > 10 ? 5 : maxVal > 4 ? 2 : 1;
  const yMax = Math.ceil((maxVal * 1.1) / (2 * step)) * 2 * step; // so the middle tick is round too
  const sx = (week: number) => padL + ((week - firstWeek) / Math.max(1, lastWeek - firstWeek)) * plotW;
  const sy = (v: number) => padT + plotH - (v / yMax) * plotH;
  const fmt = (v: number) => `${v.toFixed(trend.decimals)}${trend.unit === "%" ? "%" : trend.unit === "h" ? " h" : ""}`;
  const weekLabel = (week: number) => (week >= 1 ? `Week ${week}` : `${formatShortDate(dateOfWeek(week))}`);

  const toPath = (line: MetricTrend["points"]) =>
    line.map((p, i) => `${i === 0 ? "M" : "L"} ${sx(p.week).toFixed(1)} ${sy(p.value).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  const first = pts[0];
  const hovered = hoverIdx !== null ? pts[hoverIdx] : null;
  const ticks = [0, yMax / 2, yMax];
  // Labels in the right margin, pushed apart so they never overlap.
  const margin: Array<{ id: "now" | "ref" | "without"; text: string; y: number }> = [{ id: "now", text: fmt(last.value), y: sy(last.value) + 4 }];
  if (trend.reference) margin.push({ id: "ref", text: `${trend.reference.label} ${fmt(trend.reference.value)}`, y: sy(trend.reference.value) + 4 });
  if (without.length > 1) {
    const end = without[without.length - 1].value;
    margin.push({ id: "without", text: `Without it ${fmt(end)}`, y: sy(end) + 4 });
  }
  margin.sort((a, b) => a.y - b.y);
  const gap = fs(13);
  for (let i = 1; i < margin.length; i++) margin[i].y = Math.max(margin[i].y, margin[i - 1].y + gap);
  const overflow = margin[margin.length - 1].y - (padT + plotH + 4);
  if (overflow > 0) {
    for (let i = margin.length - 1, floor = padT + plotH + 4; i >= 0; i--, floor -= gap) margin[i].y = Math.min(margin[i].y, floor);
  }
  // Where the line climbs quickly, the first label goes under it instead of over it.
  const steepStart = pts.length > 3 && sy(first.value) - sy(pts[3].value) > 10;
  // First week, start of the quarter and now; drop the quarter-start tick when it would crowd a neighbour.
  const stepLabelLeft = trend.decisionWeek !== undefined && sx(trend.decisionWeek) > padL + plotW - 60;
  const xTicks = Array.from(new Set([firstWeek, firstWeek < 1 ? 1 : firstWeek, lastWeek])).filter(
    (wk) => wk === firstWeek || wk === lastWeek || (sx(wk) - sx(firstWeek) > fs(60) && sx(lastWeek) - sx(wk) > fs(90))
  );

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = (e.currentTarget.ownerSVGElement ?? e.currentTarget).getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * width;
    const week = firstWeek + ((x - padL) / plotW) * (lastWeek - firstWeek);
    const idx = Math.max(0, Math.min(pts.length - 1, Math.round(week - firstWeek)));
    setHoverIdx(idx);
  };

  const summary = `${trend.label}, weekly: ${pts.map((p) => `${weekLabel(p.week)} ${fmt(p.value)}`).join("; ")}.`;

  return (
    <div className="trend-chart">
      <svg
        className="chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={summary}
        tabIndex={0}
        onFocus={() => setHoverIdx(pts.length - 1)}
        onBlur={() => setHoverIdx(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setHoverIdx((i) => Math.max(0, (i ?? pts.length - 1) - 1));
          if (e.key === "ArrowRight") setHoverIdx((i) => Math.min(pts.length - 1, (i ?? 0) + 1));
        }}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={padL} y1={sy(v)} x2={padL + plotW} y2={sy(v)} stroke="#E6EBF2" />
            <text x={padL - 6} y={sy(v) + 4} textAnchor="end" fontSize={fs(10.5)} fill="#66728A">
              {Number(v.toFixed(1))}
            </text>
          </g>
        ))}

        {/* Weeks before the quarter are context: shaded lightly. */}
        {firstWeek < 1 && (
          <>
            <rect x={padL} y={padT} width={sx(1) - padL} height={plotH} fill="#F4F7FB" />
            <text x={padL + 4} y={padT - 8} fontSize={fs(10.5)} fill="#66728A">
              {narrow ? "Before" : "Before the quarter"}
            </text>
            {sx(1) < padL + plotW - 70 && (
              <text x={sx(1) + 4} y={padT - 8} fontSize={fs(10.5)} fill="#66728A">
                This quarter
              </text>
            )}
          </>
        )}

        {trend.reference && trend.reference.value <= yMax && (
          <>
            <line
              x1={padL}
              y1={sy(trend.reference.value)}
              x2={padL + plotW}
              y2={sy(trend.reference.value)}
              stroke="#9AA6B8"
              strokeDasharray="3 3"
            />
          </>
        )}

        {trend.decisionWeek !== undefined && trend.decisionWeek <= lastWeek && (
          <>
            <line x1={sx(trend.decisionWeek)} y1={padT} x2={sx(trend.decisionWeek)} y2={padT + plotH} stroke="#0B7A2B" strokeWidth="1.5" />
            <text
              x={sx(trend.decisionWeek) + (stepLabelLeft ? -4 : 4)}
              y={padT + 11}
              textAnchor={stepLabelLeft ? "end" : "start"}
              fontSize={fs(10.5)}
              fontWeight="600"
              fill="#0B7A2B"
            >
              Your step
            </text>
          </>
        )}

        {without.length > 1 && (
          <path d={toPath(without)} fill="none" stroke="#B45309" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />
        )}
        <path d={toPath(pts)} fill="none" stroke="#2160C4" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={sx(first.week)} cy={sy(first.value)} r="3" fill="#2160C4" />
        <circle cx={sx(last.week)} cy={sy(last.value)} r="4.5" fill="#2160C4" stroke="#fff" strokeWidth="2" />
        <text
          x={sx(first.week) + (steepStart ? 7 : 0)}
          y={sy(first.value) + (steepStart ? fs(9) : -8)}
          fontSize={fs(11)}
          fill="#44516A"
          stroke={steepStart ? "#fff" : "none"}
          strokeWidth="3"
          paintOrder="stroke"
        >
          {fmt(first.value)}
        </text>
        {margin.map((m) => (
          <text
            key={m.id}
            x={padL + plotW + 8}
            y={m.y}
            fontSize={m.id === "now" ? fs(12) : fs(10.5)}
            fontWeight={m.id === "now" ? "600" : "400"}
            fill={m.id === "now" ? "#14213d" : m.id === "without" ? "#B45309" : "#66728A"}
          >
            {m.text}
          </text>
        ))}

        {xTicks.map((wk) => (
          <text
            key={wk}
            x={sx(wk)}
            y={height - 8}
            textAnchor={wk === firstWeek ? "start" : wk === lastWeek ? "end" : "middle"}
            fontSize={fs(10.5)}
            fill="#66728A"
          >
            {wk === currentWeek ? `Week ${wk} (now)` : weekLabel(wk)}
          </text>
        ))}

        {hovered && (
          <g pointerEvents="none">
            <line x1={sx(hovered.week)} y1={padT} x2={sx(hovered.week)} y2={padT + plotH} stroke="#44516A" strokeWidth="1" />
            <circle cx={sx(hovered.week)} cy={sy(hovered.value)} r="4" fill="#2160C4" stroke="#fff" strokeWidth="2" />
          </g>
        )}

        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="transparent"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setHoverIdx(null);
          }}
        />
      </svg>
      <p className="trend-readout" aria-live="polite">
        {hovered
          ? `${weekLabel(hovered.week)}${hovered.week >= 1 ? ` (${formatShortDate(dateOfWeek(hovered.week))})` : ""}: ${fmt(hovered.value)}`
          : ""}
      </p>
    </div>
  );
}

/** True on phone-width screens; follows rotation and window resizes. */
function useNarrowScreen(maxWidth = 600): boolean {
  const query = `(max-width: ${maxWidth}px)`;
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return narrow;
}
