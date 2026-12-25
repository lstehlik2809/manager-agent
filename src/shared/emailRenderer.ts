import { getCheckpoint, QUARTER_WEEKS } from "./timeline";
import type { FollowUpItem, ProactiveSignal, WorldState } from "./types";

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
    subject: "Week 1 brief: Priya's review queue, and your own calendar",
    preheader: "Two things worth a look before the holidays.",
  },
  2: {
    subject: "Week 3 brief: David's slow start, and work nobody noticed",
    preheader: "Two things worth your attention, and what happened since Week 1.",
  },
  3: {
    subject: "Week 6 brief: a fairness check before 22 January, and two versions of one number",
    preheader: "One deadline in 11 days, one thing Manager Agent is not sure about.",
  },
  4: {
    subject: "Week 9 brief: who speaks up, and a course that may be going unused",
    preheader: "One slow pattern that has now lasted, and one guess.",
  },
  5: {
    subject: "Week 12 brief: what changed, what didn't, and one false alarm",
    preheader: "Your quarter in one page.",
  },
};

const TONE: Record<FollowUpItem["tone"], { label: string; color: string; order: number }> = {
  worse: { label: "Worse", color: "#C0392B", order: 0 },
  better: { label: "Better", color: "#0B7A2B", order: 1 },
  steady: { label: "No clear change", color: "#44516A", order: 2 },
};

const SEVERITY: Record<ProactiveSignal["severity"], { label: string; color: string }> = {
  attention: { label: "Needs attention", color: "#C0392B" },
  watch: { label: "Worth watching", color: "#B45309" },
  agreed: { label: "Step agreed", color: "#2160C4" },
  positive: { label: "Improving", color: "#0B7A2B" },
};

const CONFIDENCE: Record<ProactiveSignal["confidence"], string> = {
  high: "Fairly sure",
  moderate: "Somewhat sure",
  exploratory: "Not sure, so ask first",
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
  heldBackCount?: number;
  dashboardUrl: string;
  unsubscribeUrl: string;
  cadenceLabel: string;
}): RenderedEmail {
  const { world, day, daySignals, dashboardUrl, unsubscribeUrl, cadenceLabel } = params;
  const checkpoint = getCheckpoint(day);
  const meta = {
    ...(DAY_SUBJECTS[checkpoint.index] ?? {
      subject: `Week ${checkpoint.week} brief from Manager Agent`,
      preheader: "What is worth your attention this week.",
    }),
    kicker: `Week ${checkpoint.week} of ${QUARTER_WEEKS} · ${checkpoint.dateLabel} · brief ${checkpoint.index} of 5`,
  };

  // Earlier signals: worst news first. The quarter review shows all of them; other briefs the top four.
  const followUps = [...(params.followUps ?? [])].sort((a, b) => TONE[a.tone].order - TONE[b.tone].order);
  const followLimit = checkpoint.index >= 5 ? followUps.length : 4;
  const shownFollowUps = followUps.slice(0, followLimit);
  const hiddenFollowUps = followUps.length - shownFollowUps.length;
  const followLabel = (f: FollowUpItem) => f.label ?? TONE[f.tone].label;

  const severityColor = (sig: ProactiveSignal) => SEVERITY[sig.severity].color;
  const severityLabel = (sig: ProactiveSignal) => sig.statusLabel ?? SEVERITY[sig.severity].label;

  // The agent's suggestion is the point of the email: lead with it, keep the evidence in the dashboard.
  // The quarter review has nothing to decide, only something to read.
  const suggestedStep = (sig: ProactiveSignal) => (sig.actions.find((a) => a.type === "approve") ?? sig.actions[0])?.label;
  const buttonLabel = (sig: ProactiveSignal) => (sig.actions.length > 0 ? "Review and decide" : "See the full review");
  const doubt = (sig: ProactiveSignal) =>
    sig.alternativeExplanations[0] ? `${CONFIDENCE[sig.confidence]}. Another possibility: ${sig.alternativeExplanations[0]}.` : "";

  const signalUrl = (sig: ProactiveSignal) => `${dashboardUrl}?day=${day}&signal=${encodeURIComponent(sig.id)}`;

  const countWords = ["Nothing", "One thing is", "Two things are", "Three things are"];
  const intro =
    checkpoint.index >= 5
      ? "This is the last brief of the quarter."
      : `${countWords[daySignals.length] ?? `${daySignals.length} things are`} worth your attention this week.`;
  const held = params.heldBackCount ?? 0;
  const heldLine = held > 0 ? `Also checked and left alone: ${held === 1 ? "1 pattern" : `${held} patterns`}.` : "";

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
          <span style="font-weight:600;color:${TONE[f.tone].color};">${escapeHtml(followLabel(f))}:</span>
          <strong>${escapeHtml(f.topic)}.</strong> ${escapeHtml(f.line)}
          <span style="color:#44516A;">(${escapeHtml(f.decision)})</span>
        </p>`
          )
          .join("")}
        ${hiddenFollowUps > 0 ? `<p style="margin:0 0 10px;font-size:13px;color:#44516A;">${hiddenFollowUps} more in your <a href="${escapeHtml(dashboardUrl)}" style="color:#2160C4;">dashboard</a>.</p>` : ""}
      </div>`;

  // Plain, single-column memo: one idea per block, one button, no evidence tables or citations.
  const signalBlocksHtml = daySignals
    .map((sig) => {
      const step = suggestedStep(sig);
      return `
      <div style="border-top:1px solid #DDE4EE;padding:20px 0;">
        <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:${severityColor(sig)};">${escapeHtml(severityLabel(sig))}</p>
        <h2 style="margin:0 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.3;color:#14213d;font-weight:600;">${escapeHtml(sig.emailTitle ?? sig.title)}</h2>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1E2A44;">${escapeHtml(sig.emailSummary ?? sig.summary)}</p>
        ${sig.reasons ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1E2A44;"><strong>Why now:</strong> ${escapeHtml(sig.reasons.timing)}</p>` : ""}
        ${step ? `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#14213d;"><strong>Suggested next step:</strong> ${escapeHtml(step)}</p>` : ""}
        <a href="${escapeHtml(signalUrl(sig))}" style="display:inline-block;background:#2160C4;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;padding:10px 18px;border-radius:6px;">${buttonLabel(sig)}</a>
        ${doubt(sig) ? `<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#44516A;">${escapeHtml(doubt(sig))}</p>` : ""}
      </div>`;
    })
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
        ${heldLine} The numbers behind each item are in your <a href="${escapeHtml(dashboardUrl)}?day=${day}" style="color:#2160C4;">dashboard</a>.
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
      textLines.push(`${followLabel(f)}: ${f.topic}. ${f.line} (${f.decision})`);
    }
    if (hiddenFollowUps > 0) textLines.push(`${hiddenFollowUps} more in your dashboard: ${dashboardUrl}`);
    textLines.push("");
  }

  for (const sig of daySignals) {
    const step = suggestedStep(sig);
    textLines.push("----------------------------------------");
    textLines.push(severityLabel(sig).toUpperCase());
    textLines.push(sig.emailTitle ?? sig.title);
    textLines.push("");
    textLines.push(sig.emailSummary ?? sig.summary);
    textLines.push("");
    if (sig.reasons) textLines.push(`Why now: ${sig.reasons.timing}`);
    if (step) textLines.push(`Suggested next step: ${step}`);
    textLines.push(`${buttonLabel(sig)}: ${signalUrl(sig)}`);
    textLines.push("");
    if (doubt(sig)) textLines.push(doubt(sig), "");
  }

  textLines.push("----------------------------------------");
  if (heldLine) textLines.push(heldLine);
  textLines.push(`The numbers behind each item: ${dashboardUrl}?day=${day}`);
  textLines.push(`This is a simulation you requested (${cadenceLabel}); ${world.companyName} and its people are fictional.`);
  textLines.push(`Stop these emails: ${unsubscribeUrl}`);

  return {
    subject: meta.subject,
    preheader: meta.preheader,
    html,
    text: textLines.join("\n"),
  };
}
