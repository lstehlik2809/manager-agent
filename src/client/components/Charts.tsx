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

/**
 * 1. Zero-Baseline Sorted Horizontal Bar Chart — Collaborative Load & Focus Time
 * Follows Stephen Few & Berinato principles: aligned zero-baseline magnitude bars,
 * direct data labels, explicit reference line, semantic emphasis only on overload threshold.
 */
export function CollaborativeLoadChart({
  delivery,
  calendar,
}: {
  delivery: DeliveryMetricRecord[];
  calendar: CalendarMetricsRecord[];
}) {
  const rows = delivery
    .map((d) => {
      const cal = calendar.find((x) => x.employeeId === d.employeeId)!;
      return {
        id: d.employeeId,
        name: d.employeeName,
        prShare: d.shareOfTeamBlockingReviewsPct,
        focusHours: cal.dailyFocusBlockHours,
        b2bHours: cal.backToBackHoursPerWeek,
      };
    })
    .sort((a, b) => b.prShare - a.prShare);

  const maxPr = Math.max(55, ...rows.map((r) => r.prShare));
  const maxB2b = Math.max(20, ...rows.map((r) => r.b2bHours));
  const rowH = 34;
  const topPad = 34;
  const svgH = topPad + rows.length * rowH + 22;

  return (
    <div style={{ width: "100%", overflowX: "auto" }}>
      <svg
        viewBox={`0 0 620 ${svgH}`}
        width="100%"
        role="img"
        aria-label="Sorted horizontal comparison of blocking review share and back-to-back meeting hours across 8 direct reports"
      >
        {/* Column headings */}
        <text x="145" y="16" fontSize="11" fontWeight="600" fill="#44516A">
          Share of blocking PR reviews (%) — zero baseline
        </text>
        <text x="415" y="16" fontSize="11" fontWeight="600" fill="#44516A">
          Back-to-back (hrs/wk)
        </text>
        <text x="552" y="16" fontSize="11" fontWeight="600" fill="#44516A">
          Focus/day
        </text>

        {/* Reference line: equal share 12.5% */}
        <line
          x1={145 + (12.5 / maxPr) * 210}
          y1={topPad - 6}
          x2={145 + (12.5 / maxPr) * 210}
          y2={svgH - 16}
          stroke="#9AA6B8"
          strokeOpacity="0.55"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <text
          x={145 + (12.5 / maxPr) * 210 + 3}
          y={svgH - 5}
          fontSize="10"
          fill="#66728A"
        >
          12.5% equal split
        </text>

        {/* Reference line: 10h/wk back-to-back watch line */}
        <line
          x1={415 + (10 / maxB2b) * 105}
          y1={topPad - 6}
          x2={415 + (10 / maxB2b) * 105}
          y2={svgH - 16}
          stroke="#9AA6B8"
          strokeOpacity="0.55"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <text
          x={415 + (10 / maxB2b) * 105 + 3}
          y={svgH - 5}
          fontSize="10"
          fill="#66728A"
        >
          10h watch
        </text>

        {rows.map((r, i) => {
          const y = topPad + i * rowH;
          const isHot = r.prShare >= 35 || r.b2bHours >= 12;
          const prWidth = (r.prShare / maxPr) * 210;
          const ahWidth = (r.b2bHours / maxB2b) * 105;
          const barColor = isHot ? "#C0392B" : "#2160C4";
          const ahColor = r.b2bHours >= 10 ? "#C0392B" : r.b2bHours >= 6 ? "#B45309" : "#7F9CC8";

          return (
            <g key={r.id}>
              <line x1="0" y1={y + rowH - 2} x2="620" y2={y + rowH - 2} stroke="#EEF2F8" strokeWidth="1" />
              <text
                x="4"
                y={y + 18}
                fontSize="12.5"
                fontWeight={isHot ? "600" : "400"}
                fill={isHot ? "#14213d" : "#3A4760"}
              >
                {r.name}
              </text>

              {/* PR bar */}
              <rect x="145" y={y + 6} width={Math.max(2, prWidth)} height="15" rx="3" fill={barColor} />
              <text
                x={145 + Math.max(2, prWidth) + 6}
                y={y + 18}
                fontSize="11.5"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={isHot ? "600" : "400"}
                fill={isHot ? "#C0392B" : "#44516A"}
                stroke="#FFFFFF"
                strokeWidth="4"
                paintOrder="stroke"
                strokeLinejoin="round"
              >
                {r.prShare}%
              </text>

              {/* Back-to-back meetings bar */}
              <rect x="415" y={y + 6} width={Math.max(2, ahWidth)} height="15" rx="3" fill={ahColor} />
              <text
                x={415 + Math.max(2, ahWidth) + 6}
                y={y + 18}
                fontSize="11.5"
                fontFamily="IBM Plex Mono, monospace"
                fill={r.b2bHours >= 10 ? "#C0392B" : "#44516A"}
                stroke="#FFFFFF"
                strokeWidth="4"
                paintOrder="stroke"
                strokeLinejoin="round"
              >
                {r.b2bHours.toFixed(1)}h
              </text>

              {/* Daily focus readout */}
              <text
                x="555"
                y={y + 18}
                fontSize="12"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={r.focusHours < 2 ? "600" : "400"}
                fill={r.focusHours < 2 ? "#C0392B" : "#0B7A2B"}
              >
                {r.focusHours.toFixed(1)}h/d
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * 2. Manager Mirror Chart — Empowerment (Routine Meeting Attendance % & CC %) vs. 1:1 Completion
 */
export function ManagerMirrorChart({ calendar }: { calendar: CalendarMetricsRecord[] }) {
  const rows = [...calendar].sort(
    (a, b) => b.managerAttendedRoutineMeetingsPct - a.managerAttendedRoutineMeetingsPct
  );
  const rowH = 34;
  const topPad = 32;
  const svgH = topPad + rows.length * rowH + 22;

  return (
    <div style={{ width: "100%", overflowX: "auto" }}>
      <svg
        viewBox={`0 0 560 ${svgH}`}
        width="100%"
        role="img"
        aria-label="Manager attendance in routine meetings, email CC rate, and 1:1 completion per direct report"
      >
        <text x="145" y="16" fontSize="11" fontWeight="600" fill="#44516A">
          Manager in routine syncs (%)
        </text>
        <text x="360" y="16" fontSize="11" fontWeight="600" fill="#44516A">
          Email CC %
        </text>
        <text x="455" y="16" fontSize="11" fontWeight="600" fill="#44516A">
          1:1s (last 4w)
        </text>

        {/* Reference line at 35% */}
        <line
          x1={145 + 0.35 * 175}
          y1={topPad - 6}
          x2={145 + 0.35 * 175}
          y2={svgH - 16}
          stroke="#9AA6B8"
          strokeOpacity="0.55"
          strokeDasharray="3 3"
        />
        <text x={145 + 0.35 * 175 + 3} y={svgH - 5} fontSize="10" fill="#66728A">
          35% autonomy guide
        </text>

        {rows.map((r, i) => {
          const y = topPad + i * rowH;
          const micro = r.managerAttendedRoutineMeetingsPct >= 55;
          const neglected = r.oneOnOnesCancelledByManager >= 2;
          const barW = (r.managerAttendedRoutineMeetingsPct / 100) * 175;
          return (
            <g key={r.employeeId}>
              <line x1="0" y1={y + rowH - 2} x2="560" y2={y + rowH - 2} stroke="#EEF2F8" />
              <text x="4" y={y + 18} fontSize="12.5" fontWeight={micro || neglected ? "600" : "400"} fill="#14213d">
                {r.employeeName}
              </text>
              <rect
                x="145"
                y={y + 6}
                width={barW}
                height="15"
                rx="3"
                fill={micro ? "#B45309" : "#6F97DD"}
              />
              <text
                x={145 + barW + 6}
                y={y + 18}
                fontSize="11.5"
                fontFamily="IBM Plex Mono, monospace"
                fill={micro ? "#B45309" : "#44516A"}
                fontWeight={micro ? "600" : "400"}
                stroke="#FFFFFF"
                strokeWidth="4"
                paintOrder="stroke"
                strokeLinejoin="round"
              >
                {r.managerAttendedRoutineMeetingsPct}%
              </text>

              <text
                x="365"
                y={y + 18}
                fontSize="12"
                fontFamily="IBM Plex Mono, monospace"
                fill={r.managerCcOutboundEmailsPct >= 50 ? "#B45309" : "#44516A"}
                fontWeight={r.managerCcOutboundEmailsPct >= 50 ? "600" : "400"}
              >
                {r.managerCcOutboundEmailsPct}%
              </text>

              <text
                x="455"
                y={y + 18}
                fontSize="12"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={neglected ? "600" : "400"}
                fill={neglected ? "#C0392B" : "#0B7A2B"}
              >
                {r.oneOnOnesCompletedLast4Weeks}/{r.oneOnOnesScheduledLast4Weeks}
                {neglected ? " (!)" : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * 3. Pay Equity & Career Progression Scatterplot (Compa-Ratio vs. Position Tenure Months)
 * Shape + color encodes performance rating so hue is never sole carrier of meaning.
 */
export function PayEquityScatterChart({ employees }: { employees: EmployeeRecord[] }) {
  const width = 560;
  const height = 285;
  const padL = 56;
  const padR = 26;
  const padT = 22;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const minX = 0;
  const maxX = 40; // months in role
  const minY = 0.82;
  const maxY = 1.08;

  const sx = (m: number) => padL + ((m - minX) / (maxX - minX)) * plotW;
  const sy = (c: number) => padT + plotH - ((c - minY) / (maxY - minY)) * plotH;

  return (
    <div style={{ width: "100%", overflowX: "auto" }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        role="img"
        aria-label="Scatterplot of Compa-Ratio versus Months in Current Role across all 8 direct reports"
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
              {tick.toFixed(2)}
            </text>
          </g>
        ))}

        {/* Band midpoint annotation */}
        <text x={width - padR} y={sy(1.0) - 5} textAnchor="end" fontSize="10.5" fill="#2160C4" fontWeight="600">
          1.00 Band Midpoint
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
              {m}m
            </text>
          </g>
        ))}

        {/* Axis labels */}
        <text x={padL + plotW / 2} y={height - 8} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#44516A">
          Position tenure (months without promotion)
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
          Compa-ratio (Salary / Band Mid)
        </text>

        {/* Watch zone box: >24mo tenure & <0.92 compa */}
        <rect
          x={sx(24)}
          y={sy(0.92)}
          width={sx(40) - sx(24)}
          height={sy(0.82) - sy(0.92)}
          fill="#FDF0EE"
          opacity="0.7"
        />
        <text x={sx(39.2)} y={sy(0.832)} textAnchor="end" fontSize="10" fill="#C0392B" fontWeight="600">
          Pay compression &amp; stagnation zone
        </text>

        {/* Points */}
        {employees.map((e) => {
          const cx = sx(e.positionTenureMonths);
          const cy = sy(e.compaRatio);
          const latest = e.evalHistory[e.evalHistory.length - 1]?.rating ?? "Meets";
          const isExceeds = latest === "Exceeds";
          const isElena = e.id === "elena";
          const fill = isElena ? "#C0392B" : isExceeds ? "#2160C4" : "#66728A";
          const firstName = e.name.split(" ")[0];

          // Explicit collision-free label placements for all 8 points
          const labelLayout: Record<string, { dx: number; dy: number; anchor: "start" | "end" | "middle" }> = {
            priya: { dx: 10, dy: 4, anchor: "start" },
            elena: { dx: -10, dy: 4, anchor: "end" },
            hannah: { dx: 0, dy: -12, anchor: "middle" },
            meiling: { dx: 10, dy: -7, anchor: "start" },
            marcus: { dx: 10, dy: 13, anchor: "start" },
            tomas: { dx: -10, dy: 11, anchor: "end" },
            samir: { dx: -10, dy: 12, anchor: "end" },
            david: { dx: 9, dy: 4, anchor: "start" },
          };
          const placement = labelLayout[e.id] ?? { dx: 9, dy: 4, anchor: "start" };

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
                fontWeight={isElena ? "700" : "500"}
                fill={isElena ? "#C0392B" : "#14213d"}
                stroke="#FFFFFF"
                strokeWidth="3.5"
                paintOrder="stroke"
                strokeLinejoin="round"
              >
                {firstName} ({e.compaRatio.toFixed(2)})
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#44516A", marginTop: 4, flexWrap: "wrap" }}>
        <span>◆ Diamond = Latest rating "Exceeds"</span>
        <span>● Circle = "Meets" / "Meets+" / "New Hire"</span>
        <span style={{ color: "#C0392B", fontWeight: 600 }}>◆ Highlighted = 3× Exceeds below 0.90 compa-ratio</span>
      </div>
    </div>
  );
}

/**
 * 4. Collaboration Network (ONA) Graph — Highlights Priya Hub Bottleneck & David Isolation
 */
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
        aria-label="Organizational Network Analysis graph showing internal and cross-team collaboration ties"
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
              >
                {first}
                {e.workMode === "Remote" ? " (R)" : ""}
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#44516A", marginTop: 4, flexWrap: "wrap" }}>
        <span>■ Rounded boxes = External stakeholder teams</span>
        <span>(R) = Fully remote</span>
        <span>Line thickness = weekly interaction intensity</span>
      </div>
    </div>
  );
}

/**
 * 5. Five-Year Engagement Survey trend: team mean vs. company, with a ±1 SD band.
 * Individual min/max are deliberately not shown: with n ≈ 7 they would expose one person's answer.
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
  const upper = series.map((s, i) => `${sx(i)},${sy(s.teamMean + s.teamSd)}`).join(" ");
  const lower = [...series]
    .map((s, i) => `${sx(i)},${sy(s.teamMean - s.teamSd)}`)
    .reverse()
    .join(" ");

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

      <polygon points={`${upper} ${lower}`} fill="#2160C4" fillOpacity="0.10" />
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
 */
export function TrendChart({ trend, currentWeek }: { trend: MetricTrend; currentWeek: number }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const pts = trend.points;
  if (pts.length < 2) return null;

  // Phones get a narrower drawing with larger type, so labels stay readable once scaled down.
  const narrow = useNarrowScreen();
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
  const maxVal = Math.max(...pts.map((p) => p.value), trend.reference?.value ?? 0);
  const step = maxVal > 40 ? 20 : maxVal > 10 ? 5 : maxVal > 4 ? 2 : 1;
  const yMax = Math.ceil((maxVal * 1.1) / step) * step;
  const sx = (week: number) => padL + ((week - firstWeek) / Math.max(1, lastWeek - firstWeek)) * plotW;
  const sy = (v: number) => padT + plotH - (v / yMax) * plotH;
  const fmt = (v: number) => (trend.unit === "%" ? `${v.toFixed(trend.decimals)}%` : `${v.toFixed(trend.decimals)} ${trend.unit}`);
  const weekLabel = (week: number) => (week >= 1 ? `Week ${week}` : `${formatShortDate(dateOfWeek(week))}`);

  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${sx(p.week).toFixed(1)} ${sy(p.value).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  const first = pts[0];
  const hovered = hoverIdx !== null ? pts[hoverIdx] : null;
  const ticks = [0, yMax / 2, yMax];
  // Keep the end label and the reference label (both in the right margin) from colliding.
  const endLabelY = sy(last.value) + 4;
  let refLabelY = trend.reference ? sy(trend.reference.value) + 4 : 0;
  if (trend.reference && Math.abs(refLabelY - endLabelY) < 14) {
    refLabelY = trend.reference.value > last.value ? endLabelY - 14 : endLabelY + 14;
  }
  // First week, start of the quarter and now; drop the quarter-start tick when it would crowd a neighbour.
  const xTicks = Array.from(new Set([firstWeek, firstWeek < 1 ? 1 : firstWeek, lastWeek])).filter(
    (wk) => wk === firstWeek || wk === lastWeek || (sx(wk) - sx(firstWeek) > 60 && sx(lastWeek) - sx(wk) > 90)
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
              Before the quarter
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
            <text x={padL + plotW + 8} y={refLabelY} fontSize={fs(10.5)} fill="#66728A">
              {trend.reference.label} {fmt(trend.reference.value)}
            </text>
          </>
        )}

        {trend.decisionWeek !== undefined && trend.decisionWeek <= lastWeek && (
          <>
            <line x1={sx(trend.decisionWeek)} y1={padT} x2={sx(trend.decisionWeek)} y2={padT + plotH} stroke="#0B7A2B" strokeWidth="1.5" />
            <text x={sx(trend.decisionWeek) + 4} y={padT + 11} fontSize={fs(10.5)} fontWeight="600" fill="#0B7A2B">
              Your step
            </text>
          </>
        )}

        <path d={path} fill="none" stroke="#2160C4" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={sx(first.week)} cy={sy(first.value)} r="3" fill="#2160C4" />
        <circle cx={sx(last.week)} cy={sy(last.value)} r="4.5" fill="#2160C4" stroke="#fff" strokeWidth="2" />
        <text x={sx(first.week)} y={sy(first.value) - 8} fontSize={fs(11)} fill="#44516A">
          {fmt(first.value)}
        </text>
        <text x={sx(last.week) + 8} y={endLabelY} fontSize={fs(12)} fontWeight="600" fill="#14213d">
          {fmt(last.value)}
        </text>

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
          : `Tap or hover on the line, or use the arrow keys, to read each week.`}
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
