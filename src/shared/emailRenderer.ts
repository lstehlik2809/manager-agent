import { getCheckpoint, QUARTER_WEEKS } from "./timeline";
import type { FollowUpItem, MetricTrend, ProactiveSignal, WorldState } from "./types";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const DAY_SUBJECTS: Record<number, { subject: string; preheader: string }> = {
  1: {
    subject: "Week 1 manager brief: Priya's workload and your calendar mirror",
    preheader: "Two quiet team patterns at the start of the quarter.",
  },
  2: {
    subject: "Week 3 manager brief: remote onboarding and unseen reliability work",
    preheader: "David is at Day 42 with no cross-team ties, Mei-Ling's shipments go unseen, and what changed since Week 1.",
  },
  3: {
    subject: "Week 6 manager brief: a fairness check before calibration and a KPI conflict",
    preheader: "A pay-fairness check 11 days before the Jan 22 calibration, and diverging Product/Finance asks.",
  },
  4: {
    subject: "Week 9 manager brief: what the 3.6 survey average is hiding",
    preheader: "Two retros, the same pattern in who speaks up, and Samir's skill-transfer window.",
  },
  5: {
    subject: "Week 12 manager brief: your quarter review",
    preheader: "What moved, what got worse while it waited, and what takes longer than a quarter.",
  },
};

/** "11 weeks ago: 2.4 · 5 weeks ago: 3.6 · now: 6.2 h/wk (team median 1.1)" */
export function describeTrend(t: MetricTrend, currentWeek: number): string {
  const pts = t.points;
  if (pts.length === 0) return "";
  const picks = [pts[0], pts[Math.floor((pts.length - 1) / 2)], pts[pts.length - 1]].filter(
    (p, i, arr) => arr.findIndex((q) => q.week === p.week) === i
  );
  const fmt = (v: number) => v.toFixed(t.decimals);
  const unit = t.unit === "%" ? "%" : ` ${t.unit}`;
  const when = (week: number) => {
    const ago = currentWeek - week;
    return ago === 0 ? "now" : ago === 1 ? "1 week ago" : `${ago} weeks ago`;
  };
  const series = picks.map((p) => `${when(p.week)}: ${fmt(p.value)}${unit}`).join(" · ");
  const ref = t.reference ? ` (${t.reference.label}: ${fmt(t.reference.value)}${unit})` : "";
  return `${series}${ref}`;
}

const TONE: Record<FollowUpItem["tone"], { label: string; color: string; order: number }> = {
  worse: { label: "Worse", color: "#C0392B", order: 0 },
  better: { label: "Better", color: "#0B7A2B", order: 1 },
  steady: { label: "No change", color: "#44516A", order: 2 },
};

export interface RenderedEmail {
  subject: string;
  preheader: string;
  html: string;
  text: string;
}

export function renderDailyEmail(params: {
  world: WorldState;
  day: number;
  daySignals: ProactiveSignal[];
  followUps?: FollowUpItem[];
  dashboardUrl: string;
  unsubscribeUrl: string;
  cadenceLabel: string;
}): RenderedEmail {
  const { world, day, daySignals, dashboardUrl, unsubscribeUrl, cadenceLabel } = params;
  const checkpoint = getCheckpoint(day);
  const meta = {
    ...(DAY_SUBJECTS[checkpoint.index] ?? {
      subject: `Week ${checkpoint.week} manager brief from Manager Agent`,
      preheader: "Cross-source evidence and suggested human-in-the-loop actions.",
    }),
    kicker: `Week ${checkpoint.week} of ${QUARTER_WEEKS} · ${checkpoint.dateLabel} · brief ${checkpoint.index} of 5`,
  };

  // Earlier signals: worst news first. The quarter review shows all of them; other briefs the top four.
  const followUps = [...(params.followUps ?? [])].sort((a, b) => TONE[a.tone].order - TONE[b.tone].order);
  const followLimit = checkpoint.index >= 5 ? followUps.length : 4;
  const shownFollowUps = followUps.slice(0, followLimit);
  const hiddenFollowUps = followUps.length - shownFollowUps.length;
  const trendFor = (sig: ProactiveSignal) =>
    sig.trendId ? world.metricTrends.find((t) => t.id === sig.trendId) : undefined;

  const severityColor = (sev: ProactiveSignal["severity"]) =>
    sev === "attention" ? "#C0392B" : sev === "positive" ? "#0B7A2B" : "#B45309";

  const severityLabel = (sev: ProactiveSignal["severity"]) =>
    sev === "attention" ? "Needs attention" : sev === "positive" ? "Improving" : "Worth watching";

  const confidenceLabel = (c: ProactiveSignal["confidence"]) =>
    c === "high" ? "Fairly sure" : c === "moderate" ? "Somewhat sure" : "Unsure, check first";

  // The agent's suggestion is the point of the email: lead with it, keep the evidence in the dashboard.
  const suggestedStep = (sig: ProactiveSignal) =>
    (sig.actions.find((a) => a.type === "approve") ?? sig.actions[0])?.label ?? "Review in your dashboard";

  const signalUrl = (sig: ProactiveSignal) => `${dashboardUrl}?day=${day}&signal=${encodeURIComponent(sig.id)}`;

  const countWords = ["Nothing new", "One thing", "Two things", "Three things"];
  const intro = `${countWords[daySignals.length] ?? `${daySignals.length} things`} worth your attention this week.`;

  const followUpsHtml =
    shownFollowUps.length === 0
      ? ""
      : `
      <div style="border-top:1px solid #DDE4EE;padding:18px 0 6px;">
        <p style="margin:0 0 10px;font-size:13px;font-weight:600;color:#14213d;">Since your last brief</p>
        ${shownFollowUps
          .map(
            (f) => `
        <p style="margin:0 0 10px;font-size:14px;line-height:1.55;color:#1E2A44;">
          <span style="font-weight:600;color:${TONE[f.tone].color};">${TONE[f.tone].label}:</span>
          <strong>${escapeHtml(f.topic)}.</strong> ${escapeHtml(f.line)}
          <span style="color:#44516A;">(${escapeHtml(f.decision)})</span>
        </p>`
          )
          .join("")}
        ${hiddenFollowUps > 0 ? `<p style="margin:0 0 10px;font-size:13px;color:#44516A;">${hiddenFollowUps} more in your <a href="${escapeHtml(dashboardUrl)}" style="color:#2160C4;">dashboard</a>.</p>` : ""}
      </div>`;

  // Plain, single-column memo: one idea per block, one button, no evidence tables or citations.
  const signalBlocksHtml = daySignals
    .map(
      (sig) => `
      <div style="border-top:1px solid #DDE4EE;padding:20px 0;">
        <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:${severityColor(sig.severity)};">${severityLabel(sig.severity)}</p>
        <h2 style="margin:0 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.3;color:#14213d;font-weight:600;">${escapeHtml(sig.emailTitle ?? sig.title)}</h2>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1E2A44;">${escapeHtml(sig.emailSummary ?? sig.summary)}</p>
        ${
          trendFor(sig)
            ? `<p style="margin:0 0 14px;font-size:13.5px;line-height:1.55;color:#44516A;"><strong style="color:#1E2A44;">${escapeHtml(trendFor(sig)!.label)}</strong> &mdash; ${escapeHtml(describeTrend(trendFor(sig)!, world.week))}</p>`
            : ""
        }
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#14213d;"><strong>Suggested next step:</strong> ${escapeHtml(suggestedStep(sig))}</p>
        <a href="${escapeHtml(signalUrl(sig))}" style="display:inline-block;background:#2160C4;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;padding:10px 18px;border-radius:6px;">Review and decide</a>
        <p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#44516A;">${confidenceLabel(sig.confidence)}. ${sig.alternativeExplanations[0] ? `Could also be: ${escapeHtml(sig.alternativeExplanations[0])}` : ""}</p>
      </div>`
    )
    .join("");

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(meta.subject)}</title>
  </head>
  <body style="margin:0;padding:24px 16px;background:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#14213d;">
    <div style="max-width:560px;margin:0 auto;">
      <div style="margin:0 0 20px;padding:12px 16px;border-radius:8px;background-color:#1E3F7A;background-image:linear-gradient(115deg,#1E3F7A 0%,#2F74D9 100%);color:#FFFFFF;font-size:13px;line-height:1.4;">
        <strong style="color:#FFFFFF;">Manager Agent</strong> <span style="color:#DCE8FB;">&middot; ${escapeHtml(meta.kicker)}</span>
      </div>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#14213d;">
        Hi ${escapeHtml(world.managerName)},<br/>${intro} Nothing has been sent or changed without your approval.
      </p>

      ${followUpsHtml}

      ${signalBlocksHtml}

      <div style="border-top:1px solid #DDE4EE;padding-top:14px;font-size:12.5px;line-height:1.6;color:#44516A;">
        Evidence, research basis and privacy limits for each item are in your <a href="${escapeHtml(dashboardUrl)}" style="color:#2160C4;">dashboard</a>.
        This is a simulation you requested (${escapeHtml(cadenceLabel)}); ${escapeHtml(world.companyName)} and its people are fictional.
        <a href="${escapeHtml(unsubscribeUrl)}" style="color:#44516A;">Stop these emails</a>
      </div>
    </div>
  </body>
</html>`;

  const textLines: string[] = [
    `Manager Agent · ${meta.kicker}`,
    "",
    `Hi ${world.managerName},`,
    `${intro} Nothing has been sent or changed without your approval.`,
    "",
  ];

  if (shownFollowUps.length > 0) {
    textLines.push("----------------------------------------");
    textLines.push("SINCE YOUR LAST BRIEF");
    for (const f of shownFollowUps) {
      textLines.push(`${TONE[f.tone].label}: ${f.topic}. ${f.line} (${f.decision})`);
    }
    if (hiddenFollowUps > 0) textLines.push(`${hiddenFollowUps} more in your dashboard: ${dashboardUrl}`);
    textLines.push("");
  }

  for (const sig of daySignals) {
    textLines.push("----------------------------------------");
    textLines.push(severityLabel(sig.severity).toUpperCase());
    textLines.push(sig.emailTitle ?? sig.title);
    textLines.push("");
    textLines.push(sig.emailSummary ?? sig.summary);
    textLines.push("");
    const t = trendFor(sig);
    if (t) {
      textLines.push(`${t.label}: ${describeTrend(t, world.week)}`);
      textLines.push("");
    }
    textLines.push(`Suggested next step: ${suggestedStep(sig)}`);
    textLines.push(`Review and decide: ${signalUrl(sig)}`);
    textLines.push("");
    textLines.push(
      `${confidenceLabel(sig.confidence)}.${sig.alternativeExplanations[0] ? ` Could also be: ${sig.alternativeExplanations[0]}` : ""}`
    );
    textLines.push("");
  }

  textLines.push("----------------------------------------");
  textLines.push(`Evidence, research and privacy limits: ${dashboardUrl}`);
  textLines.push(`This is a simulation you requested (${cadenceLabel}); ${world.companyName} and its people are fictional.`);
  textLines.push(`Stop these emails: ${unsubscribeUrl}`);

  return {
    subject: meta.subject,
    preheader: meta.preheader,
    html,
    text: textLines.join("\n"),
  };
}
