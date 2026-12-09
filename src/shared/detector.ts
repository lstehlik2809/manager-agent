import { actedBy, getDecision, quarterEvents, type Decision } from "./evolution";
import { spreadShown } from "./privacy";
import { weekOfCheckpoint } from "./timeline";
import type {
  DomainHealthSummary,
  DomainId,
  FollowUpItem,
  MetricTrend,
  ProactiveSignal,
  RecordedAction,
  WorldState,
} from "./types";

export { buildWorldForSession } from "./evolution";

function getAction(actions: RecordedAction[], signalId: string): RecordedAction | undefined {
  return actions.find((a) => a.signalId === signalId);
}

function isActedPositive(action?: RecordedAction): boolean {
  return action?.actionType === "approve" || action?.actionType === "adapt";
}

/** Was the approved step decided at this very checkpoint (so the numbers cannot have moved yet)? */
function decidedThisWeek(d: Decision, week: number): boolean {
  return d.kind === "acted" && (d.effectStart === null || d.effectStart >= week);
}

function trendValueAt(trend: MetricTrend | undefined, week: number): number | undefined {
  if (!trend) return undefined;
  const exact = trend.points.find((p) => p.week === week);
  if (exact) return exact.value;
  const earlier = trend.points.filter((p) => p.week <= week);
  return earlier.length > 0 ? earlier[earlier.length - 1].value : trend.points[0]?.value;
}

export const SIGNAL_CHECKPOINT: Record<string, number> = {
  "sig-day1-overload": 1,
  "sig-day1-mirror": 1,
  "sig-day2-onboarding": 2,
  "sig-day2-recognition": 2,
  "sig-day3-justice": 3,
  "sig-day3-goals": 3,
  "sig-day4-climate": 4,
  "sig-day4-transfer": 4,
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Deterministic cross-source signal detection engine.
 * Evaluates all 10 datasets in `world` and emits signals up to `currentDay`
 * with computed metrics, confidence calibration, confounders, and guardrails.
 */
export function detectSignalsUpToDay(
  world: WorldState,
  actions: RecordedAction[],
  currentDay: number
): ProactiveSignal[] {
  const signals: ProactiveSignal[] = [];
  const week = world.week;
  const dec = (id: string) => getDecision(actions, id, week);
  const trend = (id: string) => world.metricTrends.find((t) => t.id === id);
  const events = quarterEvents(actions, week);
  const happened = (date: string) => date <= world.asOfDate;

  const emp = (id: string) => world.employees.find((e) => e.id === id)!;
  const cal = (id: string) => world.calendarMetrics.find((c) => c.employeeId === id)!;
  const chat = (id: string) => world.chatActivity.find((c) => c.employeeId === id)!;
  const del = (id: string) => world.deliveryMetrics.find((d) => d.employeeId === id)!;

  // =========================================================================
  // DAY 1: Collaborative Overload (Priya) + Manager Mirror (Marcus & Hannah)
  // =========================================================================
  if (currentDay >= 1) {
    const priyaCal = cal("priya");
    const priyaChat = chat("priya");
    const priyaDel = del("priya");
    const teamTotalInbound = world.chatActivity.reduce((s, r) => s + r.inboundHelpMentions30d, 0);
    const priyaInboundShare = Math.round((priyaChat.inboundHelpMentions30d / teamTotalInbound) * 100);
    const teamAvgFocus = Number(
      (world.calendarMetrics.reduce((s, r) => s + r.dailyFocusBlockHours, 0) / world.calendarMetrics.length).toFixed(1)
    );
    const act1 = getAction(actions, "sig-day1-overload");
    const d1 = dec("sig-day1-overload");
    const afterHoursStart = trendValueAt(trend("priya-after-hours"), 1) ?? 6.2;

    signals.push({
      id: "sig-day1-overload",
      day: 1,
      domainId: "collaborative_overload",
      domainLabel: "Collaborative Overload & Burnout",
      severity: isActedPositive(act1) ? "positive" : "attention",
      confidence: "high",
      confidenceRationale:
        "Four independent data sources converge (Calendar, Slack metadata, Jira/GitHub reviews, and ONA inbound ties), and after-hours activity has risen steadily for 8 weeks rather than spiking once.",
      title: isActedPositive(act1)
        ? decidedThisWeek(d1, week)
          ? "Priya Nair's review rotation is agreed — numbers move from next week"
          : "Priya Nair's workload bottleneck is rebalancing"
        : `Priya Nair is absorbing ${priyaInboundShare}% of team help load and losing focus time`,
      headlineStat: `${priyaDel.shareOfTeamBlockingReviewsPct}% of blocking reviews · ${priyaCal.dailyFocusBlockHours}h/day focus`,
      summary: isActedPositive(act1)
        ? decidedThisWeek(d1, week)
          ? `You agreed a PR review rotation with Mei-Ling and Hannah and protected focus blocks for Priya. Review load moves within 1–2 weeks; after-hours habits usually take 4–6 weeks to settle. Manager Agent will check at your next brief.`
          : `Since the rotation started in Week ${d1.effectStart}, Priya's share of blocking reviews is ${priyaDel.shareOfTeamBlockingReviewsPct}%, daily focus time is ${priyaCal.dailyFocusBlockHours}h, and her after-hours activity ${priyaChat.afterHoursHoursPerWeek < afterHoursStart * 0.8 ? "is easing" : "has not eased yet"}.`
        : `Priya Nair is acting as an informal single-point router: ${priyaInboundShare}% of inbound help mentions, ${priyaDel.shareOfTeamBlockingReviewsPct}% of blocking PR reviews, ${priyaCal.backToBackHoursPerWeek}h/wk in back-to-back meetings, and ${priyaCal.dailyFocusBlockHours}h/day of focus time vs. ${teamAvgFocus}h team average. Her after-hours activity has also risen 8 weeks in a row.`,
      whyItMatters:
        "In the Job Demands–Resources (JD-R) model, sustained collaborative overload depletes energy into emotional exhaustion—and burnout crosses over through networks to teammates who depend on the bottlenecked contributor.",
      affectedPeople: ["Priya Nair", "Mei-Ling Zhou", "Hannah Lindqvist"],
      sourcesUsed: ["calendar", "chat", "delivery", "ona", "email"],
      evidence: [
        {
          source: "delivery",
          sourceLabel: "Jira / GitHub",
          metric: "Blocking PR reviews owned",
          value: `${priyaDel.blockingReviewsOwned} (${priyaDel.shareOfTeamBlockingReviewsPct}% of team)`,
          comparator: "Equal split baseline: 12.5%",
          recordRef: "delivery_metrics:priya",
        },
        {
          source: "calendar",
          sourceLabel: "Calendar",
          metric: "Back-to-back meetings & daily focus",
          value: `${priyaCal.backToBackHoursPerWeek}h/wk back-to-back · ${priyaCal.dailyFocusBlockHours}h/day focus`,
          comparator: `Team avg focus: ${teamAvgFocus}h/day`,
          recordRef: "calendar_metrics:priya",
        },
        {
          source: "chat",
          sourceLabel: "Slack / Teams",
          metric: "Inbound help & after-hours trend",
          value: `${priyaInboundShare}% of inbound help mentions · after-hours activity rising 8 weeks running`,
          comparator: "Shown as a direction only: Manager Agent never reports anyone's hours",
          recordRef: "chat_activity:priya",
        },
        {
          source: "email",
          sourceLabel: "Email",
          metric: "Urgent hotfix threads",
          value: "2 urgent hotfix threads in 7 days",
          comparator: "Priya explicitly noted needing backup on retry orchestrator",
          recordRef: "em-101, em-105",
        },
      ],
      alternativeExplanations: [
        "A temporary Q4 release push that Priya chose to take on.",
        "Priya may prefer asynchronous evening hours for personal flexibility (hybrid London schedule) rather than feeling forced to work late.",
        "External teams may be pinging Priya because documentation for the retry orchestrator is outdated, not because teammates refuse to share load.",
      ],
      privacyGuardrail:
        "Uses meeting blocks, PR review ownership and help requests. After-hours activity appears only as a direction of change, never as anyone's hours or in a team-wide ranking. Never tracks keystrokes, screen activity, or private DMs (Ravid et al., 2023).",
      research: {
        citation: "Cross, Rebele & Grant (2016); Bakker & Demerouti JD-R Model; Rubenstein et al. (2018)",
        finding:
          "20–35% of value-added collaborations concentrate on just 3–5% of employees, turning top helpers into burnout and voluntary-turnover hotspots.",
        effectSize: "High job demands strongly drive exhaustion and downstream voluntary turnover intentions.",
        resourceUrl: "https://en.wikipedia.org/wiki/Job_demands-resources_model",
        resourceTitle: "Job Demands–Resources Model (Wikipedia)",
      },
      learningResourceId: "res-jdr",
      trendId: "priya-reviews",
      actions: [
        {
          id: "act-priya-rotate",
          type: "approve",
          label: "Rotate PR reviews & protect focus blocks",
          description: "Share weekly PR triage with Mei-Ling & Hannah, decline 2 redundant cross-team syncs for Priya, and pair Mei-Ling on the retry orchestrator.",
          draftTitle: "Talking points for Priya (then a short note to Mei-Ling & Hannah)",
          draftBody:
            "In your own words, in your next 1:1 with Priya:\n• What you noticed: triage and schema reviews have bunched on her plate this past month. Stick to the work you can both see; don't mention when she is online.\n• Ask before changing anything: how sustainable does it feel, and what would help most?\n• Offer: rotate Tier-1 PR reviews across Priya, Mei-Ling and Hannah, and protect two deep-work mornings for her architecture work.\n• Let her choose which reviews or meetings to hand off first.",
          expectedLeadingEffect: "Cuts Priya's blocking-review share ~50% and restores ~2h/day of uninterrupted focus time.",
        },
        {
          id: "act-priya-checkin",
          type: "adapt",
          label: "Ask Priya first in 1:1 before shifting work",
          description: "Hold off on calendar edits until verifying whether evening timestamps reflect flexible scheduling vs. genuine strain.",
          draftTitle: "1:1 Check-In Prompt for Priya",
          draftBody:
            "I want to check how sustainable the past few weeks have felt—especially the cross-team requests on the warehouse pipeline. Which recurring meetings or review queues would feel like the biggest relief to hand off or co-own?",
          expectedLeadingEffect: "Preserves Priya's autonomy while initiating collaborative load balancing.",
        },
        {
          id: "act-priya-snooze",
          type: "snooze",
          label: "Snooze for 2 weeks",
          description: "Wait to see whether the Q4 spike subsides on its own after the year-end release.",
          expectedLeadingEffect: "No change now; Manager Agent re-checks Priya's review load at your next brief.",
        },
        {
          id: "act-priya-dismiss",
          type: "dismiss",
          label: "Dismiss (expected crunch)",
          description: "Mark as intentional short-term release crunch requiring no intervention.",
          expectedLeadingEffect: "Signal dismissed; Manager Agent logs your judgment to calibrate future alerts.",
        },
      ],
    });

    // Day 1 Secondary Signal: Manager Mirror
    const marcusCal = cal("marcus");
    const hannahCal = cal("hannah");
    const peerRoutineAvg = Math.round(
      world.calendarMetrics
        .filter((c) => c.employeeId !== "marcus")
        .reduce((s, r) => s + r.managerAttendedRoutineMeetingsPct, 0) /
        (world.calendarMetrics.length - 1)
    );
    const actMirror = getAction(actions, "sig-day1-mirror");
    const dMirror = dec("sig-day1-mirror");

    signals.push({
      id: "sig-day1-mirror",
      day: 1,
      domainId: "coaching_empowerment",
      domainLabel: "Coaching, Empowerment & Regular 1:1s",
      severity: isActedPositive(actMirror) ? "positive" : "watch",
      confidence: "moderate",
      confidenceRationale:
        "High certainty on your own calendar/email metadata (direct observation), moderate certainty on how Marcus and Hannah subjectively perceive it.",
      title: isActedPositive(actMirror)
        ? decidedThisWeek(dMirror, week)
          ? "Manager Mirror: you'll step back from Marcus's syncs and protect Hannah's 1:1"
          : "Manager Mirror adjusted: autonomy returned to Marcus, 1:1 locked with Hannah"
        : "Manager Mirror: heavy presence in Marcus's syncs, 2 cancelled 1:1s with Hannah",
      headlineStat: `${marcusCal.managerAttendedRoutineMeetingsPct}% routine sync attendance (Marcus) · ${hannahCal.oneOnOnesCancelledByManager}/4 1:1s cancelled (Hannah)`,
      summary: isActedPositive(actMirror)
        ? decidedThisWeek(dMirror, week)
          ? "You decided to drop out of Marcus's routine Intake syncs and move Hannah's 1:1 to a protected Tuesday slot. Attendance changes next week; Marcus's CC habit usually fades over 2–3 weeks."
          : `You stepped back from Marcus's routine squad syncs (${marcusCal.managerAttendedRoutineMeetingsPct}% attendance; ${marcusCal.managerCcOutboundEmailsPct}% email CC) and protected recurring needs-focused 1:1s with Hannah (${hannahCal.oneOnOnesCompletedLast4Weeks}/4 completed).`
        : `Looking strictly at your own calendar & email patterns: you attended ${marcusCal.managerAttendedRoutineMeetingsPct}% of Marcus Chen's working project meetings (vs. ${peerRoutineAvg}% for peers) and ${marcusCal.managerCcOutboundEmailsPct}% of the emails you get from Marcus are routine updates that only CC you—while cancelling ${hannahCal.oneOnOnesCancelledByManager} of your last 4 1:1s with Hannah Lindqvist.`,
      whyItMatters:
        "Google's Project Oxygen (#2 Empower, don't micromanage) and Seibert et al.'s (2011) empowerment meta-analysis (r ≈ .50 satisfaction, .51 commitment) show that over-attending an IC's working meetings erodes autonomy, while repeatedly cancelling 1:1s weakens LMX trust and psychological safety.",
      affectedPeople: ["Marcus Chen", "Hannah Lindqvist"],
      sourcesUsed: ["calendar", "email", "hris"],
      evidence: [
        {
          source: "calendar",
          sourceLabel: "Calendar",
          metric: "Manager attendance in Marcus's working syncs",
          value: `${marcusCal.managerAttendedRoutineMeetingsPct}% of sessions`,
          comparator: `Other 7 reports average: ${peerRoutineAvg}%`,
          recordRef: "cal-3",
        },
        {
          source: "email",
          sourceLabel: "Email",
          metric: "Routine CC's from Marcus in your inbox",
          value: `${marcusCal.managerCcOutboundEmailsPct}% of his emails to you`,
          comparator: "Team median CC rate: 21%",
          recordRef: "em-102, em-106",
        },
        {
          source: "calendar",
          sourceLabel: "Calendar",
          metric: "1:1 completion with Hannah Lindqvist",
          value: `${hannahCal.oneOnOnesCompletedLast4Weeks} of ${hannahCal.oneOnOnesScheduledLast4Weeks} (${hannahCal.oneOnOnesCancelledByManager} manager cancellations)`,
          comparator: "Remaining team 1:1 completion: 93%",
          recordRef: "cal-1, cal-2",
        },
        {
          source: "hris",
          sourceLabel: "HRIS",
          metric: "Marcus's stated career ambition",
          value: "Wants autonomous product squad ownership (IC4 path)",
          comparator: "Rated Meets+ in 2026 — ready for more ownership",
          recordRef: "hris:marcus",
        },
      ],
      alternativeExplanations: [
        "Marcus may be actively inviting you because the Intake PM has been unusually demanding and he wants executive air-cover.",
        "Hannah's 1:1 slot sits right after Thursday's executive sync, making it structurally vulnerable to overruns rather than intentional neglect.",
      ],
      privacyGuardrail:
        "Self-reflection signal built exclusively from YOUR own calendar & email headers—zero surveillance of employee behavior.",
      research: {
        citation: "Google Project Oxygen; Seibert, Wang & Courtright (2011); Martin et al. (2016) LMX Meta-Analysis",
        finding:
          "Psychological empowerment strongly predicts job satisfaction (r ≈ .50) and commitment (r ≈ .51); reliable, employee-led 1:1s anchor high-quality LMX (ρ ≈ .30 performance).",
        effectSize: "r ≈ .50–.51 (empowerment); ρ ≈ .30–.34 (LMX -> performance & OCB)",
        resourceUrl: "https://rework.withgoogle.com/en/guides/managers-identify-what-makes-a-great-manager",
        resourceTitle: "Google re:Work — What Makes a Great Manager",
      },
      learningResourceId: "res-oxygen",
      trendId: "marcus-cc",
      actions: [
        {
          id: "act-mirror-rebalance",
          type: "approve",
          label: "Step back from Marcus's syncs & lock Hannah's 1:1",
          description: "Drop from Marcus's weekly Intake working sync (explicitly signaling trust) and move Hannah's 1:1 to a protected Tuesday slot.",
          draftTitle: "A note to Marcus + talking points for Hannah",
          draftBody:
            "To Marcus: You've got strong command of the Intake Squad—I'm going to step out of the weekly working syncs and you don't need to CC me on routine PM updates. Pull me in whenever you want a sounding board.\n\nHannah (in your own words, not a pasted apology): own the two cancelled 1:1s and why they slipped (exec reviews overran); tell her the new Tuesday-morning slot is protected; give her the first half of the next one for whatever she needs.",
          expectedLeadingEffect: "Lowers Marcus's CC/attendance friction and restores 100% 1:1 reliability with Hannah.",
        },
        {
          id: "act-mirror-ask",
          type: "adapt",
          label: "Confirm air-cover needs with Marcus first",
          description: "Check whether Marcus wants you in the Intake sync for stakeholder backing before dropping, while immediately rebooking Hannah's 1:1.",
          draftTitle: "Quick Check With Marcus + Hannah Rebook",
          draftBody:
            "Checking in: is it still useful for me to join the Intake working sync, or would you rather run it solo and debrief in our 1:1?",
          expectedLeadingEffect: "Avoids withdrawing support abruptly while still correcting Hannah's missed 1:1s.",
        },
        {
          id: "act-mirror-snooze",
          type: "snooze",
          label: "Snooze for 2 weeks",
          description: "Revisit after the year-end release crunch.",
          expectedLeadingEffect: "Calendar pattern remains unchanged this week.",
        },
        {
          id: "act-mirror-dismiss",
          type: "dismiss",
          label: "Dismiss",
          description: "Current meeting attendance is intentional for now.",
          expectedLeadingEffect: "No changes applied.",
        },
      ],
    });
  }

  // =========================================================================
  // DAY 2: Remote Onboarding Isolation (David) + Visibility Bias (Mei-Ling)
  // =========================================================================
  if (currentDay >= 2) {
    const david = emp("david");
    const davidChat = chat("david");
    const davidCrossEdges = world.collaborationEdges.filter(
      (e) => (e.fromId === "david" || e.toId === "david") && Boolean(e.toExternalTeam)
    ).length;
    const actOnboard = getAction(actions, "sig-day2-onboarding");
    const dOnboard = dec("sig-day2-onboarding");
    const dPriyaPrev = dec("sig-day1-overload");
    const davidWaitAtJoin = trendValueAt(trend("david-wait"), -3) ?? 6;

    signals.push({
      id: "sig-day2-onboarding",
      day: 2,
      domainId: "onboarding_integration",
      domainLabel: "Newcomer Onboarding & Socialization",
      severity: isActedPositive(actOnboard) ? "positive" : "attention",
      confidence: "high",
      confidenceRationale:
        "Consistent structural gap across HRIS (onboarding day), ONA (0 external bridges), LMS (compliance-only), and #analytics-help response latency — and the wait has grown every week since he joined.",
      title: isActedPositive(actOnboard)
        ? decidedThisWeek(dOnboard, week)
          ? "David Okafor gets a buddy and two stakeholder intros"
          : "David Okafor's remote onboarding network is now connected"
        : `David Okafor's remote onboarding (Day ${david.onboardingDay}) has no cross-team intros yet, and his questions wait ${Math.round(davidChat.unansweredQuestionsWaitHoursAvg)}h`,
      headlineStat: `Day ${david.onboardingDay ?? 42} Remote · ${davidCrossEdges} cross-team ties · ${davidChat.unansweredQuestionsWaitHoursAvg}h avg answer wait`,
      summary: isActedPositive(actOnboard)
        ? decidedThisWeek(dOnboard, week)
          ? "Tomas is David's buddy from this week and the Clinical Ops and Product intros are booked. Answer times usually improve within 2–3 weeks; Manager Agent will check at your next brief."
          : `With Tomas as peer buddy and Clinical Ops introductions done, David now has ${davidCrossEdges} active cross-team tie(s) and his average answer wait fell to ${davidChat.unansweredQuestionsWaitHoursAvg}h.`
        : `David Okafor completed 100% of required compliance modules, but at Day ${david.onboardingDay} his collaboration network has only 2 internal ties and ${davidCrossEdges} cross-functional connections. His questions in #analytics-help now wait ${davidChat.unansweredQuestionsWaitHoursAvg} hours on average for a reply, up from ${davidWaitAtJoin}h in his first week.`,
      whyItMatters:
        "Bauer et al.'s (2007) meta-analysis of 70 onboarding studies shows that Compliance alone does not produce newcomer performance—Clarification and Connection (social acceptance & information-seeking speed) strongly drive ramp-up, commitment, and first-year retention.",
      affectedPeople: ["David Okafor", "Tomas Novak"],
      sourcesUsed: ["hris", "ona", "chat", "learning", "goals"],
      evidence: [
        {
          source: "ona",
          sourceLabel: "Collaboration Network (ONA)",
          metric: "Cross-functional recurring ties",
          value: `${davidCrossEdges} external ties`,
          comparator: "Team median cross-team ties: 2–3",
          recordRef: "collaboration_edges:david",
        },
        {
          source: "chat",
          sourceLabel: "Slack / Teams",
          metric: "Median wait for replies in #analytics-help",
          value: `${davidChat.unansweredQuestionsWaitHoursAvg} hours`,
          comparator: `Team average wait: 2.6 hours · David's first week: ${davidWaitAtJoin}h`,
          recordRef: "ch-1",
        },
        {
          source: "learning",
          sourceLabel: "Learning Platform",
          metric: "Onboarding curriculum balance",
          value: "100% Compliance / 0 peer-shadowing sessions",
          comparator: "Bauer 4 C's requires Culture & Connection alongside Compliance",
          recordRef: "learning:david",
        },
      ],
      alternativeExplanations: [
        "David may be getting fast answers via synchronous screen-shares or quick calls with Marcus that don't appear in #analytics-help.",
        "Remote ramp-up schedules vary; some analysts prefer quiet documentation reading before booking stakeholder coffee chats.",
      ],
      privacyGuardrail:
        "Measures structural connection gaps and public help-channel wait times only—never scores David's 'engagement' or 'cultural fit.'",
      research: {
        citation: "Bauer, Bodner, Erdogan, Truxillo & Tucker (2007) Meta-Analysis (k = 70)",
        finding:
          "Role clarity, self-efficacy, and social acceptance mediate onboarding tactics into higher job performance, commitment, and lower turnover.",
        effectSize: "Consistent moderate-to-strong effects across 70 independent newcomer samples.",
        resourceUrl: "https://en.wikipedia.org/wiki/Onboarding",
        resourceTitle: "Organizational Socialization & Onboarding (Wikipedia)",
      },
      learningResourceId: "res-onboarding",
      trendId: "david-wait",
      adaptiveNote: actedBy(dPriyaPrev, week)
        ? `You eased Priya's review load in Week ${dPriyaPrev.decidedWeek}, so the buddy role goes to Tomas rather than Priya to keep her calendar protected.`
        : `Priya still handles ${del("priya").shareOfTeamBlockingReviewsPct}% of blocking reviews, so the buddy role goes to Tomas, not Priya.`,
      actions: [
        {
          id: "act-david-buddy",
          type: "approve",
          label: "Assign Tomas as buddy & book 2 stakeholder intros",
          description: "Pair David with Tomas for twice-weekly 20-min schema pairing and warm-introduce David to Clinical Ops and Product.",
          draftTitle: "Warm Introduction Note (Clinical Ops + Tomas Buddy)",
          draftBody:
            "Hi David — you've sailed through compliance, and now I want to make sure the unwritten context (table ownership, stakeholder quirks) is effortless to get. Tomas has offered to be your go-to buddy for the next 4 weeks, and I'd love to book two casual 20-min intros with Clinical Ops and Intake Product this week.",
          expectedLeadingEffect: "Cuts context wait times under 4h and builds David's first cross-team bridges before Day 60.",
        },
        {
          id: "act-david-choice",
          type: "adapt",
          label: "Let David choose which stakeholders to meet first",
          description: "Share a curated list of 4 key contacts and let David pick his preferred pace and pairing partner.",
          draftTitle: "Autonomous Ramp Menu for David",
          draftBody:
            `As you hit Week ${Math.round((david.onboardingDay ?? 42) / 7)}, here are 4 cross-functional partners who touch clinic onboarding data—let me know which two would help your current ticket most and I'll make warm intros.`,
          expectedLeadingEffect: "Supports newcomer proactivity and self-efficacy while closing the isolation gap.",
        },
        {
          id: "act-david-snooze",
          type: "snooze",
          label: "Snooze until the Day-60 check-in",
          description: "Check again at David's 60-day check-in in mid-January.",
          expectedLeadingEffect: "Remote isolation usually persists; Day-90 readiness review is on Feb 9.",
        },
        {
          id: "act-david-dismiss",
          type: "dismiss",
          label: "Dismiss",
          description: "David's ramp-up pace is on track for his scope.",
          expectedLeadingEffect: "No action recorded.",
        },
      ],
    });

    // Day 2 Secondary Signal: Remote Visibility & Recognition Bias (Mei-Ling)
    const meilingDel = del("meiling");
    const recogPosts = world.socialPosts.filter((p) => p.category === "recognition");
    const onsiteHybridRecogCount = recogPosts.filter(
      (p) => p.workModeOfRecognized === "Onsite" || p.workModeOfRecognized === "Hybrid"
    ).length;
    const onsiteSharePct = recogPosts.length > 0 ? Math.round((onsiteHybridRecogCount / recogPosts.length) * 100) : 0;
    const actRecog = getAction(actions, "sig-day2-recognition");
    const dRecog = dec("sig-day2-recognition");

    signals.push({
      id: "sig-day2-recognition",
      day: 2,
      domainId: "feedback_recognition",
      domainLabel: "Task-Focused Feedback & Equitable Recognition",
      severity: isActedPositive(actRecog) ? "positive" : "watch",
      confidence: "moderate",
      confidenceRationale:
        "Clear factual gap between shipped reliability impact in Jira/GitHub and public Viva Engage visibility, though private verbal praise isn't captured.",
      title: isActedPositive(actRecog)
        ? decidedThisWeek(dRecog, week)
          ? "With her OK, your task-specific shoutout for Mei-Ling goes out before the holiday break"
          : "Remote reliability work surfaced with task-specific recognition"
        : "Remote visibility gap: Mei-Ling shipped 4 major fixes with zero public shoutouts",
      headlineStat: `${meilingDel.highImpactShipmentsQuarter} high-impact shipments · ${meilingDel.publicRecognitionsQuarter} public recognitions · ${onsiteSharePct}% kudos went onsite/hybrid`,
      summary: isActedPositive(actRecog)
        ? decidedThisWeek(dRecog, week)
          ? "With Mei-Ling's OK, your task-specific post about her reliability migration goes out this week, ahead of the year-end wins posts. Whether others pick it up shows over the next few weeks."
          : `Your task-specific post about Mei-Ling's reliability migration is out, and others have since added their own: ${meilingDel.publicRecognitionsQuarter} public recognitions in the last 90 days, up from 0.`
        : `Over the last 90 days, ${onsiteSharePct}% of public Viva Engage shoutouts went to onsite/hybrid colleagues after office demos. Remote engineer Mei-Ling Zhou shipped ${meilingDel.highImpactShipmentsQuarter} high-impact reliability migrations (tied for highest on the team, fastest 3.2-day cycle time) with ${meilingDel.publicRecognitionsQuarter} public mentions.`,
      whyItMatters:
        "Gallup's Q12 meta-analysis links timely recognition to retention and productivity, while Kluger & DeNisi's (1996) Feedback Intervention Theory (and Heine et al., 2026) shows specific, task-level positive feedback consistently improves performance—especially when countering remote invisibility.",
      affectedPeople: ["Mei-Ling Zhou"],
      sourcesUsed: ["social", "delivery", "hris"],
      evidence: [
        {
          source: "delivery",
          sourceLabel: "Jira / GitHub",
          metric: "High-impact shipments & cycle time",
          value: `${meilingDel.highImpactShipmentsQuarter} shipments · ${meilingDel.cycleTimeDaysAvg}d avg cycle`,
          comparator: "Tied #1 in shipments; fastest cycle time on team",
          recordRef: "delivery_metrics:meiling",
        },
        {
          source: "social",
          sourceLabel: "Viva Engage",
          metric: "Public shoutout share by work mode",
          value: `${onsiteSharePct}% Onsite/Hybrid · ${meilingDel.publicRecognitionsQuarter} for Mei-Ling`,
          comparator: "25% of team is fully remote (Mei-Ling & David)",
          recordRef: "soc-1, soc-2, soc-3",
        },
      ],
      alternativeExplanations: [
        "Mei-Ling may dislike public praise and prefer quiet 1:1 appreciation (always verify individual preference before spotlighting!).",
        "Backend reliability work is inherently less demo-friendly than frontend dashboard launches, creating structural—not intentional—bias.",
      ],
      privacyGuardrail:
        "Compares public Viva Engage posts with work-ticket shipments; never scrapes private DMs or uses an automated 'kudos bot.'",
      research: {
        citation: "Kluger & DeNisi (1996) FIT; Heine et al. (2026) Feedback Review; Harter et al. Gallup Q12",
        finding:
          "Specific, task-focused recognition strengthens motivation and counters remote invisibility; vague or person-level praise is much weaker.",
        effectSize: "35%+ of poorly framed feedback hurts performance; task-specific positive feedback consistently helps.",
        resourceUrl: "https://doi.org/10.3389/feduc.2021.720195",
        resourceTitle: "A Review of Feedback Models and Theories (Frontiers in Education, open access)",
      },
      learningResourceId: "res-feedback",
      actions: [
        {
          id: "act-meiling-viva",
          type: "approve",
          label: "Ask Mei-Ling, then spotlight her migration publicly",
          description: "Ask in your next 1:1 whether she would like public recognition. If yes, post a task-specific shoutout about the concrete outcome (62% fewer nightly alerts), not generic praise.",
          draftTitle: "Ask first, then a draft Viva Engage post (#wins-and-kudos)",
          draftBody:
            "Ask first: 'Your billing-table migration deserves more visibility than it got. Would you be OK with me calling it out in #wins-and-kudos, or would you rather keep it low-key?'\n\nIf she says yes: Quiet reliability work rarely gets a slide deck, so I want to spotlight @Mei-Ling Zhou: her zero-downtime migration of the clinical billing & ingestion tables cut nightly failure alerts by 62% across all EU clinics and kept our 3.2-day delivery cadence rock-solid.",
          expectedLeadingEffect: "Increases cross-org visibility for Mei-Ling's Staff-track case and balances remote recognition.",
        },
        {
          id: "act-meiling-private",
          type: "adapt",
          label: "Praise privately first, offer visibility options",
          description: "Deliver task-specific appreciation privately in 1:1 and ask whether she'd like her migration case study featured in the engineering newsletter.",
          draftTitle: "1:1 Recognition & Visibility Check",
          draftBody:
            "Your billing table migration quietly saved Clinical Ops dozens of support hours—would you like me to nominate it for the engineering town hall spotlight, or would you prefer sharing a short write-up in #analytics-community?",
          expectedLeadingEffect: "Honors personal recognition style while still creating Staff-level visibility.",
        },
        {
          id: "act-meiling-snooze",
          type: "snooze",
          label: "Snooze until the January kickoff",
          description: "Include it in the January team kickoff post.",
          expectedLeadingEffect: "Visibility arrives after the year-end wins posts and close to Q1 calibration.",
        },
        {
          id: "act-meiling-dismiss",
          type: "dismiss",
          label: "Dismiss",
          description: "Already recognized sufficiently in private.",
          expectedLeadingEffect: "No public post drafted.",
        },
      ],
    });
  }

  // =========================================================================
  // DAY 3: Organizational Justice (Elena) + Conflicting Goals (Tomas/Elena)
  // =========================================================================
  if (currentDay >= 3) {
    const elena = emp("elena");
    const ic4Peers = world.employees.filter((e) => e.level === "IC4" && e.id !== "elena");
    const ic4PeerMedianCompa = Number(median(ic4Peers.map((p) => p.compaRatio)).toFixed(2));
    const actJustice = getAction(actions, "sig-day3-justice");
    const dJustice = dec("sig-day3-justice");
    const daysToCalibration = Math.round((Date.parse("2027-01-22") - Date.parse(world.asOfDate)) / 86_400_000);
    const calibrationOpen = daysToCalibration > 0;
    const deadlineText = calibrationOpen
      ? `${daysToCalibration} days left before the Jan 22 calibration deadline`
      : "Calibration closed on Jan 22; the next window opens in July";

    signals.push({
      id: "sig-day3-justice",
      day: 3,
      domainId: "justice_progression",
      domainLabel: "Organizational Justice & Career Progression",
      severity: isActedPositive(actJustice) ? "positive" : "attention",
      confidence: "high",
      confidenceRationale:
        "Directly observed from authoritative HRIS compensation, 3-year evaluation history, tenure, and the Jan 22 calibration deadline.",
      title: isActedPositive(actJustice)
        ? actedBy(dJustice, 7) && week >= 9
          ? `Elena Vasquez's pay adjustment approved in calibration (compa-ratio ${elena.compaRatio.toFixed(2)})`
          : "Elena Vasquez pay calibration & skip-level sponsorship initiated"
        : calibrationOpen
          ? `Fairness check before the Jan 22 calibration: Elena Vasquez has ${elena.compaRatio.toFixed(2)} compa-ratio after 3 straight Exceeds`
          : `Calibration closed without a case for Elena Vasquez (${elena.compaRatio.toFixed(2)} compa-ratio, 3 straight Exceeds)`,
      emailTitle: isActedPositive(actJustice)
        ? actedBy(dJustice, 7) && week >= 9
          ? "Elena Vasquez's pay adjustment was approved in calibration"
          : "Elena Vasquez's pay calibration & skip-level sponsorship are under way"
        : calibrationOpen
          ? "Fairness check before the Jan 22 calibration: Elena Vasquez's pay and progression"
          : "Calibration closed without a case for Elena Vasquez",
      emailSummary: isActedPositive(actJustice)
        ? "Where her calibration case stands, including pay figures, is in your dashboard."
        : `${deadlineText}. Elena has three consecutive Exceeds ratings, the longest time in role on the team without a promotion, and a stated Lead/Manager ambition. Her pay position compared with peers is in your dashboard, not in this email.`,
      headlineStat: `${elena.compaRatio.toFixed(2)} compa-ratio (vs. ${ic4PeerMedianCompa.toFixed(2)} IC4 peers) · ${elena.positionTenureMonths} mo in role · ${elena.skipLevelMeetingsLast9Months} skip-levels`,
      summary: isActedPositive(actJustice)
        ? actedBy(dJustice, 7)
          ? week >= 9
            ? `Calibration approved Elena's adjustment to a ${elena.compaRatio.toFixed(2)} compa-ratio from Mar 1, and her skip-level career discussion with the VP Data has happened. Whether it rebuilds trust shows over the coming months, not in the numbers.`
            : `You are sending Elena's pay and Lead-scope packet to HRBP before the Jan 22 deadline and booking her first skip-level career discussion. Calibration decides in late January.`
          : `You filed Elena's pay and Lead-scope case after the Jan 22 deadline, so it goes to the July cycle; the skip-level career discussion is booked.`
        : `${deadlineText}. Elena Vasquez is the only IC4 with 3 consecutive "Exceeds" ratings, ${elena.positionTenureMonths} months in role (longest without promotion), a ${elena.compaRatio.toFixed(2)} compa-ratio (vs. ${ic4PeerMedianCompa.toFixed(2)} IC4 peer median), and ${elena.skipLevelMeetingsLast9Months} skip-level meetings despite a stated Lead/Manager ambition.`,
      whyItMatters:
        "Colquitt et al.'s (2001) meta-analysis shows distributive and procedural fairness strongly drive trust, organizational commitment, and retention—and Rubenstein et al. (2018) confirm pay/advancement inequities are robust structural drivers of voluntary exits among high performers.",
      affectedPeople: ["Elena Vasquez"],
      sourcesUsed: ["hris", "email", "calendar", "learning"],
      evidence: [
        {
          source: "hris",
          sourceLabel: "HRIS Compensation & Evals",
          metric: "Compa-ratio vs. IC4 peers with comparable ratings",
          value: `${elena.compaRatio.toFixed(2)} (€${elena.salaryEur.toLocaleString()} / €${elena.bandMidpointEur.toLocaleString()} midpoint) · 3× Exceeds`,
          comparator: `IC4 peer median: ${ic4PeerMedianCompa.toFixed(2)}`,
          recordRef: "hris:elena",
        },
        {
          source: "hris",
          sourceLabel: "HRIS Tenure & Ambition",
          metric: "Time in position & career goal",
          value: `${elena.positionTenureMonths} months in role · Ambition: Lead/Manager track`,
          comparator: "Team IC4 median tenure in role: 20.5 months",
          recordRef: "hris:elena",
        },
        {
          source: "calendar",
          sourceLabel: "Calendar",
          metric: "Skip-level exposure (last 9 months)",
          value: `${elena.skipLevelMeetingsLast9Months} meetings`,
          comparator: "Other senior peers average: 2.0 skip-levels",
          recordRef: "hris:elena",
        },
        {
          source: "email",
          sourceLabel: "Email (HRBP)",
          metric: "Q1 Calibration deadline",
          value: "Jan 22 cutoff for off-cycle pay & promotion packets",
          comparator: calibrationOpen ? `${daysToCalibration} days remaining to build the case` : "Deadline passed; next window in July",
          recordRef: "em-107",
        },
      ],
      alternativeExplanations: [
        "Part of the gap may come from how the Prague pay band was benchmarked; check with HRBP whether Elena's band was recently re-benchmarked.",
        "Elena may weigh scope, flexibility or a Lead title above pay; ask what fairness means to her before building the case.",
      ],
      privacyGuardrail:
        "Manager Agent deliberately refuses to compute a black-box 'Flight Risk: 82%' score or mine private messages. This alert is framed strictly as a distributive-justice audit the organization owes a consistent top performer.",
      research: {
        citation: "Colquitt et al. (2001) Organizational Justice Meta-Analysis; Rubenstein et al. (2018)",
        finding:
          "Distributive, procedural, interpersonal, and informational justice each explain unique variance in trust, commitment, performance, and turnover.",
        effectSize: "Strong positive links to trust & commitment; robust negative link to voluntary turnover.",
        resourceUrl: "https://en.wikipedia.org/wiki/Organizational_justice",
        resourceTitle: "Organizational Justice (Wikipedia)",
      },
      learningResourceId: "res-justice",
      adaptiveNote:
        !isActedPositive(actJustice) && events.elenaMobility && happened("2027-02-15")
          ? "On Feb 15 HR let you know, under the internal mobility policy, that Elena applied for a Lead Product Analyst role in another team. That is her decision; Manager Agent does not treat it as a retention alert. An open career conversation with her is still the right next step."
          : undefined,
      actions: [
        {
          id: "act-elena-calibrate",
          type: "approve",
          label: "Draft HRBP equity case & book Elena skip-level",
          description: "Verify Prague band benchmark with Petra (HRBP), prepare Lead Analyst scope packet before Dec 18, and set up a VP Data skip-level.",
          draftTitle: "Draft Email to HRBP (Petra Dvořáková)",
          draftBody: `Hi Petra — ${calibrationOpen ? "ahead of the Jan 22 Q1 calibration deadline" : "for the next calibration window"}, I'd like to review Elena Vasquez's compensation positioning and progression path. She has 3 consecutive Exceeds ratings, ${elena.positionTenureMonths} months at IC4, and completed the Aspiring Managers workshop, yet sits at ${elena.compaRatio.toFixed(2)} compa-ratio vs. peers near 1.00. Can we review local band alignment and a Lead Analyst scope case this week?`,
          expectedLeadingEffect: "Moves a silent distributive-justice gap into formal calibration before the Q1 budget locks.",
        },
        {
          id: "act-elena-career",
          type: "adapt",
          label: "Hold transparent career conversation with Elena first",
          description: "Confirm whether Elena currently prefers Lead IC or People Manager track before finalizing the HRBP packet.",
          draftTitle: "1:1 Career Clarity Conversation Guide",
          draftBody:
            "Elena — you've delivered three consecutive top years and finished the management workshop. Before Q1 calibration closes on Jan 22, I want to make sure my advocacy matches what you actually want next: Lead IC scope, a first people-management step, or something else?",
          expectedLeadingEffect: "Strengthens informational justice and ensures progression aligns with Elena's true goals.",
        },
        {
          id: "act-elena-snooze",
          type: "snooze",
          label: "Snooze for 2 weeks",
          description: "Revisit later (risk: calibration closes Jan 22 and the next window is in July).",
          expectedLeadingEffect: "The calibration window may close before you act.",
        },
        {
          id: "act-elena-dismiss",
          type: "dismiss",
          label: "Dismiss (already reviewed with HR)",
          description: "Band positioning already explained to Elena.",
          expectedLeadingEffect: "No HRBP packet drafted.",
        },
      ],
    });

    // Day 3 Secondary Signal (EXPLORATORY tier!): Conflicting Goals
    const okr1 = world.teamGoals.find((g) => g.id === "okr-1")!;
    const actGoals = getAction(actions, "sig-day3-goals");
    const dGoals = dec("sig-day3-goals");

    signals.push({
      id: "sig-day3-goals",
      day: 3,
      domainId: "role_clarity_goals",
      domainLabel: "Role Clarity & Groupcentric Goals",
      severity: isActedPositive(actGoals) ? "positive" : "watch",
      confidence: "exploratory",
      confidenceRationale:
        "Two stakeholder emails and one unresolved Slack thread point to a KPI clash, but Finance & Product may already have an informal agreement off-channel.",
      title: isActedPositive(actGoals)
        ? decidedThisWeek(dGoals, week)
          ? "You're settling the Active Clinic definition before the Jan 20 board deck"
          : "Active Clinic KPI conflict resolved into one groupcentric goal"
        : "Exploratory signal: VP Product & Finance sent conflicting KPI definitions to Tomas & Elena",
      headlineStat: `OKR Clarity ${okr1.clarityScore.toFixed(1)}/5 · ${okr1.status === "aligned" ? "Aligned" : "2 diverging SQL models"}`,
      summary: isActedPositive(actGoals)
        ? decidedThisWeek(dGoals, week)
          ? "You're taking the Product/Finance clash off Tomas and Elena: one canonical board metric (30-day billed) plus a clearly named onboarding metric (7-day sign-off), agreed before the board deck locks on Jan 20."
          : `Your 25-minute alignment huddle locked a single canonical board metric (30-day billed) plus an explicit secondary onboarding metric (7-day sign-off), raising OKR clarity to ${okr1.clarityScore.toFixed(1)}/5 and ending duplicated SQL rework.`
        : `Within 5 hours on Jan 6, VP Product asked Tomas for a 7-day clinical sign-off definition of "Active Clinic" for the Jan 20 board deck while Head of Finance asked Elena to hold the 30-day billed definition. Role & Goal Clarity already fell -0.5 pts on the 2026 survey (3.9 → 3.4).`,
      whyItMatters:
        "Kleingeld et al.'s (2011) meta-analysis found groupcentric goals strongly lift team performance (d ≈ 1.20), whereas competing egocentric/siloed goals actively damage it (d ≈ -1.75). DeChurch & Mesmer-Magnus (2010) likewise show shared mental models drive team execution (ρ ≈ .39).",
      affectedPeople: ["Tomas Novak", "Elena Vasquez"],
      sourcesUsed: ["email", "chat", "goals", "delivery", "engagement_survey"],
      evidence: [
        {
          source: "email",
          sourceLabel: "Email",
          metric: "Divergent executive asks (Jan 6)",
          value: "VP Product (7-day sign-off) vs. Finance (30-day billed)",
          comparator: "Sent to two different analysts on your team",
          recordRef: "em-103, em-104",
        },
        {
          source: "chat",
          sourceLabel: "Slack / Teams",
          metric: "Unresolved clarification question",
          value: "Tomas flagged diverging SQL models in #product-analytics",
          comparator: "No tie-breaker posted yet",
          recordRef: "ch-2",
        },
        {
          source: "engagement_survey",
          sourceLabel: "5-Year Survey",
          metric: "Role & Goal Clarity trend",
          value: "3.4 in 2026 (down from 4.1 in 2024)",
          comparator: "Company benchmark: 3.8",
          recordRef: "survey:role_clarity_goals",
        },
      ],
      alternativeExplanations: [
        "Product and Finance may intentionally want two separately named metrics ('Onboarded Clinic' vs. 'Billed Active Clinic') and simply used loose shorthand.",
        "Elena and Tomas may have already synced verbally to reconcile the models.",
      ],
      privacyGuardrail:
        "Scans emails addressed directly to you (the manager) plus public team OKRs and channel tags—never private analyst drafts.",
      research: {
        citation: "Locke & Latham Goal-Setting Theory; Kleingeld et al. (2011); DeChurch & Mesmer-Magnus (2010)",
        finding:
          "Shared, groupcentric goals robustly boost team performance (d ≈ 1.20) while conflicting individual/siloed targets depress it (d ≈ -1.75).",
        effectSize: "d ≈ +1.20 (groupcentric) vs. d ≈ -1.75 (egocentric); ρ ≈ .39 (shared cognition)",
        resourceUrl: "https://en.wikipedia.org/wiki/Goal_setting",
        resourceTitle: "Goal-Setting Theory (Wikipedia)",
      },
      learningResourceId: "res-goals",
      adaptiveNote:
        !isActedPositive(actGoals) && events.boardMismatch && happened("2027-01-21")
          ? "The Jan 20 board deck went out with two different Active Clinic numbers (412 vs. 377), and a board member asked Finance why."
          : undefined,
      actions: [
        {
          id: "act-goals-align",
          type: "approve",
          label: "Host 25-min Product/Finance metric-lock huddle",
          description: "Take stakeholder friction off Tomas & Elena's shoulders by locking one canonical metric name + one clearly named leading indicator.",
          draftTitle: "Short Alignment Invite (Claire, Martin, Elena, Tomas)",
          draftBody:
            "Hi Claire & Martin — so our team doesn't ship conflicting numbers to the board, let's take 25 minutes tomorrow to lock a clean two-name standard: 'Active Billed Clinic (30d)' for ARR reconciliation and 'Activated Clinic (7d)' for onboarding velocity. Elena and Tomas will co-own one shared dbt table.",
          expectedLeadingEffect: "Eliminates duplicated SQL work and protects shared team cognition.",
        },
        {
          id: "act-goals-async",
          type: "adapt",
          label: "Propose two distinct metric names asynchronously",
          description: "Send a 4-line email proposal without adding a meeting to anyone's calendar.",
          draftTitle: "Async Metric Naming Proposal",
          draftBody:
            "Quick proposal so Product & Finance both get what they need cleanly: let's retire the ambiguous label 'Active Clinic' and publish two distinct metrics in one shared model—'Billed Active Clinic (30d)' and 'Early Sign-Off Clinic (7d)'. Reply if you object by Thursday noon.",
          expectedLeadingEffect: "Resolves goal ambiguity while honoring meeting hygiene.",
        },
        {
          id: "act-goals-snooze",
          type: "snooze",
          label: "Snooze — ask Tomas & Elena in standup first",
          description: "Verify whether they already resolved this informally.",
          expectedLeadingEffect: "Avoids unnecessary escalation if already aligned.",
        },
        {
          id: "act-goals-dismiss",
          type: "dismiss",
          label: "Dismiss (already resolved)",
          description: "Mark exploratory alert as false positive.",
          expectedLeadingEffect: "No changes applied.",
        },
      ],
    });
  }

  // =========================================================================
  // DAY 4: 5-Year Psych Safety Dispersion + Learning Transfer Decay
  // =========================================================================
  if (currentDay >= 4) {
    const ps2024 = world.engagementSurvey.find((s) => s.domainId === "psychological_safety" && s.year === 2024)!;
    const ps2026 = world.engagementSurvey.find((s) => s.domainId === "psychological_safety" && s.year === 2026)!;
    const topTwoVoice = [...world.chatActivity]
      .sort((a, b) => b.voiceSharePct - a.voiceSharePct)
      .slice(0, 2)
      .reduce((s, r) => s + r.voiceSharePct, 0);
    const showSpread = spreadShown(ps2024) && spreadShown(ps2026);
    const actClimate = getAction(actions, "sig-day4-climate");
    const dClimate = dec("sig-day4-climate");
    const dMirrorPrev = dec("sig-day1-mirror");

    signals.push({
      id: "sig-day4-climate",
      day: 4,
      domainId: "psychological_safety",
      domainLabel: "Psychological Safety & Voice Climate",
      severity: isActedPositive(actClimate) ? "positive" : "attention",
      confidence: "high",
      confidenceRationale:
        `Converges longitudinal 5-year survey decline${showSpread ? ` + widening score dispersion (n=${ps2026.respondents})` : ""}, an anonymized theme meeting the k>=5 threshold, and a channel participation shift that has now held for 11 weeks across two retros (Q3 post-mortem on Nov 18, Q4 retro on Jan 27). Manager Agent waited for the second retro before raising it.`,
      title: isActedPositive(actClimate)
        ? decidedThisWeek(dClimate, week)
          ? "Blameless retro reset & needs-focused 1:1 rhythm scheduled"
          : "Retro reset in place: more of the team is speaking up"
        : showSpread
          ? `Your ${ps2026.teamMean.toFixed(1)} psychological safety average hides a team that is drifting apart`
          : `Your psychological safety average has slipped to ${ps2026.teamMean.toFixed(1)}, and fewer people are speaking up`,
      headlineStat: `Mean ${ps2024.teamMean.toFixed(1)} (2024) → ${ps2026.teamMean.toFixed(1)} (2026)${showSpread ? ` · Spread (SD) ${ps2024.teamSd.toFixed(1)} → ${ps2026.teamSd.toFixed(1)}` : ""} · Top 2 hold ${topTwoVoice}% chat share`,
      summary: isActedPositive(actClimate)
        ? decidedThisWeek(dClimate, week)
          ? "You scheduled a blameless retro charter and an Englmaier-style needs-focused 1:1 reset. Who speaks up changes slowly: expect the first movement in 3–4 weeks and a real shift over a quarter."
          : `Since the retro reset in Week ${dClimate.effectStart}, the two most vocal people hold ${topTwoVoice}% of team-channel messages (from 52%). The next annual survey is the real test.`
        : `At a glance, 3.6/5 looks passable—but over 5 years Psychological Safety slid -0.6 pts from its 2024 peak${showSpread ? ` while the spread of individual scores doubled (SD ${ps2024.teamSd.toFixed(1)} → ${ps2026.teamSd.toFixed(1)}), so some teammates now feel much less safe than others` : ""}. Anonymized comments (n=5) cite defensive post-mortems, and since the Q3 post-mortem the 2 most vocal people have written about ${topTwoVoice}% of team-channel messages. The Q4 retro on Jan 27 repeated the pattern.`,
      whyItMatters:
        "Frazier et al.'s (2017) meta-analysis (k=136, N>22,000) proves psychological safety uniquely drives voice behavior, learning, and team performance. Crucially, Englmaier et al.'s (2024) field RCT across 1,000+ teams showed brief manager nudges toward regular, individual-needs-focused 1:1s causally lift psychological safety.",
      affectedPeople: ["Whole Team (8 reports)"],
      sourcesUsed: ["engagement_survey", "chat", "calendar"],
      evidence: [
        {
          source: "engagement_survey",
          sourceLabel: "5-Year Survey (2022–2026)",
          metric: showSpread ? "Psychological Safety mean & dispersion" : "Psychological Safety mean",
          value: showSpread
            ? `${ps2026.teamMean.toFixed(1)} mean · SD ${ps2026.teamSd.toFixed(1)} (n=${ps2026.respondents}/${ps2026.teamSize})`
            : `${ps2026.teamMean.toFixed(1)} mean (n=${ps2026.respondents}/${ps2026.teamSize}; spread hidden below 5 respondents)`,
          comparator: showSpread
            ? `2024 peak: ${ps2024.teamMean.toFixed(1)} mean, SD ${ps2024.teamSd.toFixed(1)} · Company: ${ps2026.companyBenchmark.toFixed(1)}`
            : `2024 peak: ${ps2024.teamMean.toFixed(1)} mean · Company: ${ps2026.companyBenchmark.toFixed(1)}`,
          recordRef: "survey:psychological_safety",
        },
        {
          source: "engagement_survey",
          sourceLabel: "Anonymized Open Themes",
          metric: "Post-mortem climate theme",
          value: "5 mentions (meets k >= 5 anonymity floor)",
          comparator: "Cited defensive blame tone during Q3 misses",
          recordRef: "survey_theme:2026:1",
        },
        {
          source: "chat",
          sourceLabel: "Slack / Teams",
          metric: "Top-2 contributor share in team channel",
          value: `${topTwoVoice}% of messages`,
          comparator: "Before the Q3 post-mortem: 34%",
          recordRef: "ch-4, ch-5",
        },
      ],
      alternativeExplanations: [
        `Small team sample size (n=${ps2026.respondents} respondents) means a single dissatisfied individual can move the mean by -0.3 pts${showSpread ? "—always inspect dispersion rather than over-reacting to a mean alone" : "—don't over-react to the mean alone"}.`,
        "Quieter Slack participation can reflect introverted communication style or deeper focus work rather than fear of speaking up.",
      ],
      privacyGuardrail:
        "Don't try to work out who scored low. Survey scores are anonymous and quiet in chat isn't the same as unhappy. These steps work for the whole team. Manager Agent applies a k >= 5 floor to survey comments, hides the score spread below 5 respondents, and never identifies who gave which score.",
      research: {
        citation: "Frazier et al. (2017) Meta-Analysis (k = 136); Englmaier et al. (2024) Field RCT (N > 7,000)",
        finding:
          "Psychological safety predicts voice, learning, and performance; structured, needs-focused 1:1s causally raise psychological safety in real organizations.",
        effectSize: "Incremental validity over general engagement; ~47% variance in creativity (Frazier et al., 2017).",
        resourceUrl: "https://rework.withgoogle.com/en/guides/understanding-team-effectiveness",
        resourceTitle: "Google re:Work — Understanding Team Effectiveness",
      },
      learningResourceId: "res-psych-safety",
      trendId: "top2-voice",
      adaptiveNote: actedBy(dMirrorPrev, week)
        ? `Your protected 1:1s with Hannah since Week ${dMirrorPrev.effectStart} are a head start: the needs-focused prompt fits straight into them.`
        : undefined,
      actions: [
        {
          id: "act-climate-reset",
          type: "approve",
          label: "Run blameless retro reset & needs-focused 1:1s",
          description: "Open next Monday's team sync by owning your share of the Q3 retro tone, introduce a rotating 'pre-mortem skeptic' role, and apply Englmaier's 2-question 1:1 prompt.",
          draftTitle: "Talking points for the team sync & a 1:1 needs prompt",
          draftBody:
            "Team sync, in your own words:\n• Own your part: in the last two retros the room focused on defending estimates instead of learning from system gaps.\n• New habit: before every launch, name one assumption we could be wrong about, with a different person going first each time.\n\n1:1 prompt (Englmaier et al.): '1) What's one friction point or doubt you haven't raised yet? 2) What do you need from me to grow this quarter?'",
          expectedLeadingEffect: "Models leader fallibility (Edmondson) and broadens who speaks up across the whole team.",
        },
        {
          id: "act-climate-listen",
          type: "adapt",
          label: "Start with silent written retro inputs first",
          description: "Collect anonymous pre-meeting retro notes for the next sprint so quieter voices shape the agenda before senior voices anchor it.",
          draftTitle: "Async Pre-Retro Prompt",
          draftBody:
            "Before Thursday's retro, please drop 1 'system friction' and 1 'untested assumption' onto our anonymous board—we'll review themes together before any verbal debate.",
          expectedLeadingEffect: "Reduces vocal-anchoring bias while keeping psychological risk low.",
        },
        {
          id: "act-climate-snooze",
          type: "snooze",
          label: "Snooze until the Q2 planning offsite",
          description: "Wait for the April offsite to reset norms.",
          expectedLeadingEffect: "Voice concentration usually persists until then.",
        },
        {
          id: "act-climate-dismiss",
          type: "dismiss",
          label: "Dismiss",
          description: "No norm reset needed right now.",
          expectedLeadingEffect: "No changes applied.",
        },
      ],
    });

    // Day 4 Secondary Signal: Learning Transfer Decay + Bus Factor
    const samirLearn = world.learningActivity.find((l) => l.employeeId === "samir")!;
    const pipelineExperts = world.employees.filter((e) =>
      e.skills.some((sk) => sk.skill === "Data Pipeline Architecture" && sk.current >= 4)
    );
    const actTransfer = getAction(actions, "sig-day4-transfer");
    const dOverloadPrev = dec("sig-day1-overload");

    signals.push({
      id: "sig-day4-transfer",
      day: 4,
      domainId: "capability_transfer",
      domainLabel: "Capability Building & Skill Transfer",
      severity: isActedPositive(actTransfer) ? "positive" : "watch",
      confidence: "high",
      confidenceRationale:
        "Directly observed from LMS completion date, Jira ticket assignments, and HRIS skill proficiency matrix.",
      title: isActedPositive(actTransfer)
        ? pipelineExperts.length > 1
          ? "Samir's causal training applied on a live ticket; pipeline bus factor now > 1"
          : "Samir moves onto a live experiment; Mei-Ling starts pairing on pipelines"
        : `Skill transfer decay (Samir, ${samirLearn.weeksSinceCompletion} wks unused) & pipeline bus factor = 1 (Priya)`,
      headlineStat: `Samir: ${samirLearn.appliedToLiveTicket ? "Applied live" : `${samirLearn.weeksSinceCompletion} wks unapplied`} · Pipeline L4+ experts: ${pipelineExperts.length}`,
      summary: isActedPositive(actTransfer)
        ? pipelineExperts.length > 1
          ? `Samir is co-owning the Q1 onboarding experiment with Hannah (preventing training decay) and Mei-Ling's pipeline architecture pairing raised Level 4+ coverage to ${pipelineExperts.length} engineers.`
          : "Samir co-owns the Q1 onboarding experiment design with Hannah from this week, and Mei-Ling starts pairing with Priya on pipelines. Real proficiency takes a few weeks of paired work; Manager Agent will check the skill matrix at your next brief."
        : `Two capability risks in your HRIS + LMS data: (1) Samir Patel completed the Applied Causal Inference course ${samirLearn.weeksSinceCompletion} weeks ago with zero live experimentation tickets—peak transfer-decay window; (2) Only ${pipelineExperts.length} person (${pipelineExperts.map((p) => p.name).join(", ")}) sits at Level 4+ in Data Pipeline Architecture.`,
      whyItMatters:
        "Blume, Ford, Baldwin & Huang's (2010) training-transfer meta-analysis shows course completion alone rarely changes job performance—supervisor support and an immediate opportunity to perform on real work are the decisive drivers of skill transfer.",
      affectedPeople: ["Samir Patel", "Hannah Lindqvist", "Mei-Ling Zhou", "Priya Nair"],
      sourcesUsed: ["learning", "hris", "delivery", "goals"],
      evidence: [
        {
          source: "learning",
          sourceLabel: "Learning Platform (LMS)",
          metric: "Applied Causal Inference transfer gap",
          value: samirLearn.appliedToLiveTicket
            ? "Assigned to live Q1 experiment"
            : `Completed ${samirLearn.completedDate} (${samirLearn.weeksSinceCompletion} wks ago), 0 applied tickets`,
          comparator: "Transfer decay accelerates sharply after 4–8 weeks without practice",
          recordRef: "learning:samir",
        },
        {
          source: "hris",
          sourceLabel: "HRIS Skill Matrix",
          metric: "Data Pipeline Architecture depth (L4–L5)",
          value: `${pipelineExperts.length} team member(s) at Level 4+`,
          comparator: "Minimum resilient coverage for core platform: >= 2",
          recordRef: "hris:skills",
        },
      ],
      alternativeExplanations: [
        "Samir may have taken the causal inference course purely out of personal curiosity while his core SQL fundamentals still need another month of consolidation.",
      ],
      privacyGuardrail:
        "Uses voluntary LMS course enrollments and team-level skill matrices to match growth assignments—never penalizes employees for low course counts.",
      research: {
        citation: "Blume, Ford, Baldwin & Huang (2010) Training Transfer Meta-Analysis; Salas & Tannenbaum 7 C's",
        finding:
          "Transfer climate, supervisor support, and immediate opportunity to perform predict whether formal training translates into actual on-the-job capability.",
        effectSize: "Work-environment transfer support is among the strongest modifiable predictors of transfer.",
        resourceUrl: "https://en.wikipedia.org/wiki/Transfer_of_training",
        resourceTitle: "Transfer of Training (Wikipedia)",
      },
      learningResourceId: "res-transfer",
      adaptiveNote:
        events.freshnessIncident && happened("2027-01-08")
          ? "The Jan 6 retry-orchestrator outage (9 hours while the only person who can run it was out) was this bus factor in action."
          : actedBy(dOverloadPrev, week)
            ? `Mei-Ling has shadowed Priya on retries since the Week ${dOverloadPrev.effectStart} rotation, so this pairing builds on it.`
            : undefined,
      actions: [
        {
          id: "act-transfer-pair",
          type: "approve",
          label: "Offer Samir the Q1 experiment & pair Mei-Ling on pipelines",
          description: "Offer Samir the chance to draft the power calculation & pre-registration for the Q1 onboarding test (reviewed by Hannah) while Mei-Ling shadows Priya on pipeline retries.",
          draftTitle: "Stretch Pairing Note (Samir, Hannah & Mei-Ling)",
          draftBody:
            "Samir — since you finished the causal inference track in December, I'd love for you to co-own the Q1 clinic onboarding experiment design with Hannah as mentor. It'll give you real reps while the methods are fresh. Separately, Mei-Ling & Priya, let's carve out 2 hours next week to co-walk the retry orchestrator so we have true Staff-level resilience.",
          expectedLeadingEffect: "Locks in Samir's training transfer and doubles Data Pipeline Architecture resilience (bus factor 1 → 2).",
        },
        {
          id: "act-transfer-samir",
          type: "adapt",
          label: "Start Samir with a small retrospective A/A check first",
          description: "Give Samir a low-risk diagnostic analysis on historical experiment logs before full experiment design.",
          draftTitle: "Low-Risk Starter Ticket for Samir",
          draftBody:
            "Want to put your causal inference course to work right away? Could you run an A/A sanity check on last quarter's onboarding logs and walk Hannah and me through your findings Friday?",
          expectedLeadingEffect: "Builds immediate applied confidence without over-stretching.",
        },
        {
          id: "act-transfer-snooze",
          type: "snooze",
          label: "Snooze until next sprint planning",
          description: "Wait 2 weeks for the next backlog allocation.",
          expectedLeadingEffect: "Higher risk of skill-transfer decay.",
        },
        {
          id: "act-transfer-dismiss",
          type: "dismiss",
          label: "Dismiss",
          description: "Keep current backlog assignments unchanged.",
          expectedLeadingEffect: "Bus factor remains 1.",
        },
      ],
    });
  }

  // =========================================================================
  // CHECKPOINT 5 (Week 12): Quarter review, consequences & causal humility
  // =========================================================================
  if (currentDay >= 5) {
    const earlier = signals.filter((s) => s.day <= 4);
    const actedCount = earlier.filter((s) => isActedPositive(getAction(actions, s.id))).length;
    const snoozedCount = earlier.filter((s) => getAction(actions, s.id)?.actionType === "snooze").length;
    const dismissedCount = earlier.filter((s) => getAction(actions, s.id)?.actionType === "dismiss").length;
    const untouchedCount = earlier.length - actedCount - snoozedCount - dismissedCount;
    const followUps = buildFollowUps(world, actions, currentDay);
    const better = followUps.filter((f) => f.tone === "better");
    const worse = followUps.filter((f) => f.tone === "worse");
    const steady = followUps.filter((f) => f.tone === "steady");

    const priyaReviews = trend("priya-reviews");
    const davidWait = trend("david-wait");
    const voice = trend("top2-voice");
    const fmtTrend = (t: MetricTrend | undefined, from: number) =>
      t ? `${trendValueAt(t, from)} → ${trendValueAt(t, week)}${t.unit === "%" ? "%" : ` ${t.unit}`}` : "n/a";

    signals.push({
      id: "sig-day5-synthesis",
      day: 5,
      domainId: "coaching_empowerment",
      domainLabel: "Quarter Review & Causal Humility",
      severity: worse.length === 0 ? "positive" : worse.length >= 3 ? "attention" : "watch",
      confidence: "high",
      confidenceRationale:
        "Summarizes your recorded decisions across the quarter and separates the leading indicators that moved from the slow outcomes that have not had time to move yet.",
      title: `Quarter review: you acted on ${actedCount} of ${earlier.length} signals — what moved, and what takes longer`,
      headlineStat: `${better.length} improved · ${worse.length} got worse · ${steady.length} unchanged`,
      summary:
        `Over 12 weeks, ${better.length} of ${followUps.length} areas improved${better.length > 0 ? ` (${better.map((f) => f.topic).join(", ")})` : ""}` +
        (worse.length > 0
          ? ` and ${worse.length} got worse (${worse.map((f) => f.topic).join(", ")}). Left alone, problems rarely stay put: they drift and sometimes turn into events you can no longer undo, like a missed calibration window.`
          : ". Nothing you were told about got worse while it waited.") +
        ` Engagement, trust and retention move more slowly than any of these numbers; your next annual survey is the real test.`,
      whyItMatters:
        "Twelve weeks is long enough to change leading behaviours (protected 1:1s, a review rotation, a calibration case) and to see them show up in calendar, chat and delivery data. Lagging outcomes such as psychological safety, trust and voluntary turnover emerge over quarters of consistent follow-through, and treating the agent's alerts as a checklist to clear invites Goodhart's Law.",
      affectedPeople: ["You (Manager Mirror)", "Product & Clinical Analytics (8)"],
      sourcesUsed: ["calendar", "email", "chat", "hris", "engagement_survey", "delivery", "ona", "goals", "learning", "social"],
      evidence: [
        {
          source: "delivery",
          sourceLabel: "Workload",
          metric: "Blocking reviews waiting on Priya each week",
          value: fmtTrend(priyaReviews, 1),
          comparator: "Week 1 → Week 12 · team median 2",
          recordRef: "delivery_metrics:priya",
        },
        {
          source: "chat",
          sourceLabel: "Onboarding",
          metric: "David's wait for answers",
          value: fmtTrend(davidWait, 3),
          comparator: "Week 3 → Week 12 · team average 2.6 h",
          recordRef: "chat_activity:david",
        },
        {
          source: "chat",
          sourceLabel: "Voice climate",
          metric: "Top-2 share of team-channel messages",
          value: fmtTrend(voice, 9),
          comparator: "Week 9 → Week 12 · before the Q3 post-mortem: 34%",
          recordRef: "chat_activity",
        },
        {
          source: "hris",
          sourceLabel: "Decision Audit Trail",
          metric: "Your decisions this quarter",
          value: `${actedCount} Approve/Adapt · ${snoozedCount} Snooze · ${dismissedCount} Dismiss · ${untouchedCount} open`,
          comparator: "100% human-approved — 0 autonomous actions sent",
          recordRef: "session_actions",
        },
      ],
      alternativeExplanations: [
        "Some of the movement is the season, not your decisions: year-end release crunches ease in January and new hires ramp up anyway. A real team has no control group.",
        "Goodhart's Law risk: if managers treat agent alerts as a compliance checklist ('clear every red badge'), employees quickly sense performative check-ins rather than genuine care.",
        "Real teams contain unmeasured life events, unspoken politics, and interpersonal nuances no dataset can capture.",
      ],
      privacyGuardrail:
        "Remember: a trustworthy people-management agent augments your attention and prepares better questions—it never replaces human judgment, empathy, or direct conversation.",
      research: {
        citation: "Ravid et al. (2023) EPM Meta-Analysis; Kaiser & Overfield (2010) Leadership Value Chain",
        finding:
          "Developmental, transparent tooling supports managerial effectiveness, whereas opaque algorithmic control erodes autonomy and trust.",
        effectSize: "Governance & developmental intent moderate employee trust and stress.",
        resourceUrl: "https://en.wikipedia.org/wiki/Goodhart%27s_law",
        resourceTitle: "Goodhart's Law & Metric Gaming (Wikipedia)",
      },
      learningResourceId: "res-oxygen",
      actions: [
        {
          id: "act-day5-reflect",
          type: "approve",
          label: "Complete the quarter reflection",
          description: "Mark this quarter review as read. You can keep exploring the data, or reset and replay the quarter with different choices.",
          expectedLeadingEffect: "Logs your quarterly reflection.",
        },
      ],
    });
  }

  return signals;
}

const FOLLOW_UP_TOPIC: Record<string, string> = {
  "sig-day1-overload": "Priya's workload",
  "sig-day1-mirror": "Your presence with Marcus & Hannah",
  "sig-day2-onboarding": "David's onboarding",
  "sig-day2-recognition": "Mei-Ling's visibility",
  "sig-day3-justice": "Elena's pay & progression",
  "sig-day3-goals": "The Active Clinic KPI",
  "sig-day4-climate": "Who speaks up in the team",
  "sig-day4-transfer": "Skill transfer & bus factor",
};

function describeDecision(d: Decision): string {
  if (d.kind === "none") return "No decision yet";
  const verb =
    d.actionType === "approve"
      ? "Approved"
      : d.actionType === "adapt"
        ? "Chose the gentler option"
        : d.actionType === "snooze"
          ? "Snoozed"
          : "Dismissed";
  return `${verb} in Week ${d.decidedWeek}`;
}

export function formatTrendValue(t: MetricTrend, v: number): string {
  const n = v.toFixed(t.decimals);
  return t.unit === "%" ? `${n}%` : `${n} ${t.unit}`;
}

function trendChange(t: MetricTrend | undefined, fromWeek: number, toWeek: number): { text: string; tone: FollowUpItem["tone"] } {
  if (!t) return { text: "", tone: "steady" };
  const from = trendValueAt(t, fromWeek) ?? 0;
  const to = trendValueAt(t, toWeek) ?? 0;
  const rel = Math.abs(to - from) / Math.max(0.0001, Math.abs(from));
  const tone: FollowUpItem["tone"] = rel < 0.05 ? "steady" : to < from === (t.betterWhen === "lower") ? "better" : "worse";
  return { text: `${t.label}: ${formatTrendValue(t, from)} → ${formatTrendValue(t, to)} since Week ${fromWeek}.`, tone };
}

/**
 * For every signal raised before `day`, what happened since: the change in its key number,
 * or the event it led to. Used for the "Since your last brief" block and the quarter review.
 */
export function buildFollowUps(world: WorldState, actions: RecordedAction[], day: number): FollowUpItem[] {
  const week = world.week;
  const happened = (date: string) => date <= world.asOfDate;
  const events = quarterEvents(actions, week);
  const trend = (id: string) => world.metricTrends.find((t) => t.id === id);
  const items: FollowUpItem[] = [];

  for (const [signalId, raisedDay] of Object.entries(SIGNAL_CHECKPOINT)) {
    if (raisedDay >= day) continue;
    const raisedWeek = weekOfCheckpoint(raisedDay);
    const d = getDecision(actions, signalId, week);
    let line = "";
    let tone: FollowUpItem["tone"] = "steady";

    switch (signalId) {
      case "sig-day1-overload": {
        const c = trendChange(trend("priya-reviews"), raisedWeek, week);
        line = c.text;
        tone = c.tone;
        if (events.freshnessIncident && happened("2027-01-08")) {
          line += " A 9-hour retry-orchestrator outage on Jan 6 hit while the only person who can run it was out.";
          tone = "worse";
        }
        break;
      }
      case "sig-day1-mirror": {
        const c = trendChange(trend("marcus-cc"), raisedWeek, week);
        const hannah = world.calendarMetrics.find((x) => x.employeeId === "hannah")!;
        line = `${c.text} Hannah's 1:1s held: ${hannah.oneOnOnesCompletedLast4Weeks} of 4 in the last 4 weeks.`;
        tone = c.tone;
        break;
      }
      case "sig-day2-onboarding": {
        const c = trendChange(trend("david-wait"), raisedWeek, week);
        line = c.text;
        tone = c.tone;
        if (events.davidPartialRamp && happened("2027-02-09")) {
          line += " His Day-90 review came back 'partially ramped'.";
          tone = "worse";
        }
        break;
      }
      case "sig-day2-recognition": {
        const meiling = world.deliveryMetrics.find((x) => x.employeeId === "meiling")!;
        if (d.kind === "acted") {
          line = `Mei-Ling's public recognitions (last 90 days): 0 → ${meiling.publicRecognitionsQuarter}.`;
          tone = "better";
        } else {
          line = `Mei-Ling still has ${meiling.publicRecognitionsQuarter} public recognitions for ${meiling.highImpactShipmentsQuarter} high-impact shipments.`;
        }
        break;
      }
      case "sig-day3-justice": {
        if (actedBy(d, 7)) {
          line =
            week >= 9
              ? "Calibration approved Elena's pay adjustment from Mar 1; the figures are in your dashboard."
              : "Pay & Lead-scope packet submitted; calibration decides after Jan 22.";
          tone = week >= 9 ? "better" : "steady";
        } else if (d.kind === "acted") {
          line = "Case filed after the Jan 22 deadline, so it waits for the July cycle; skip-level booked.";
        } else if (happened("2027-01-22")) {
          line = "Calibration closed on Jan 22 without a case for Elena.";
          tone = "worse";
        } else {
          const days = Math.round((Date.parse("2027-01-22") - Date.parse(world.asOfDate)) / 86_400_000);
          line = `${days} days left before calibration closes on Jan 22.`;
        }
        break;
      }
      case "sig-day3-goals": {
        if (d.kind === "acted") {
          line =
            d.effectStart !== null && week > d.effectStart
              ? "One Active Clinic definition agreed; the duplicate SQL work has stopped."
              : "Alignment on one Active Clinic definition is under way.";
          tone = d.effectStart !== null && week > d.effectStart ? "better" : "steady";
        } else if (events.boardMismatch && happened("2027-01-21")) {
          line = "The Jan 20 board deck showed two different Active Clinic numbers, and the board asked why.";
          tone = "worse";
        } else {
          line = "Two definitions are still in use; the board deck locks on Jan 20.";
        }
        break;
      }
      case "sig-day4-climate": {
        const c = trendChange(trend("top2-voice"), raisedWeek, week);
        line = c.text;
        tone = c.tone;
        break;
      }
      case "sig-day4-transfer": {
        const samir = world.learningActivity.find((l) => l.employeeId === "samir");
        const experts = world.employees.filter((e) =>
          e.skills.some((sk) => sk.skill === "Data Pipeline Architecture" && sk.current >= 4)
        ).length;
        if (d.kind === "acted") {
          line = `Samir is on a live experiment; Level 4+ pipeline experts: 1 → ${experts}.`;
          tone = experts > 1 ? "better" : "steady";
        } else {
          line = `Samir's course is now ${samir?.weeksSinceCompletion ?? "?"} weeks unused; still ${experts} pipeline expert.`;
          tone = "worse";
        }
        break;
      }
    }

    items.push({
      signalId,
      raisedDay,
      raisedWeek,
      topic: FOLLOW_UP_TOPIC[signalId],
      line,
      decision: describeDecision(d),
      tone,
    });
  }
  return items;
}

/**
 * Computes transparent before/after leading-indicator indices across all 8 domains.
 */
export function computeDomainHealth(
  baseWorld: WorldState,
  currentWorld: WorldState,
  _actions: RecordedAction[] = []
): DomainHealthSummary[] {
  const scoreFor = (w: WorldState): Record<DomainId, { score: number; label: string; value: string }> => {
    const priyaCal = w.calendarMetrics.find((c) => c.employeeId === "priya")!;
    const priyaChat = w.chatActivity.find((c) => c.employeeId === "priya")!;
    const priyaDel = w.deliveryMetrics.find((d) => d.employeeId === "priya")!;
    const marcusCal = w.calendarMetrics.find((c) => c.employeeId === "marcus")!;
    const hannahCal = w.calendarMetrics.find((c) => c.employeeId === "hannah")!;
    const davidChat = w.chatActivity.find((c) => c.employeeId === "david")!;
    const davidCross = w.collaborationEdges.filter(
      (e) => (e.fromId === "david" || e.toId === "david") && Boolean(e.toExternalTeam)
    ).length;
    const meilingDel = w.deliveryMetrics.find((d) => d.employeeId === "meiling")!;
    const elena = w.employees.find((e) => e.id === "elena")!;
    const okr1 = w.teamGoals.find((g) => g.id === "okr-1")!;
    // Samir only finishes the course on Dec 17, so the record is absent in Week 1.
    const samirApplied = w.learningActivity.find((l) => l.employeeId === "samir")?.appliedToLiveTicket ?? false;
    const hasEmail = (id: string) => w.emailThreads.some((t) => t.id === id);
    const justicePacket = w.emailThreads.some((t) => t.tags.includes("justice-action"));
    const climateReset = w.calendarEvents.some((e) => e.id === "cal-act-4");
    const pipeL4 = w.employees.filter((e) =>
      e.skills.some((s) => s.skill === "Data Pipeline Architecture" && s.current >= 4)
    ).length;
    const top2Voice = [...w.chatActivity]
      .sort((a, b) => b.voiceSharePct - a.voiceSharePct)
      .slice(0, 2)
      .reduce((s, r) => s + r.voiceSharePct, 0);

    const overloadScore = Math.max(
      18,
      Math.min(95, Math.round(100 - priyaDel.shareOfTeamBlockingReviewsPct * 0.9 - priyaChat.afterHoursHoursPerWeek * 4.5))
    );
    const coachScore = Math.max(
      25,
      Math.min(
        95,
        Math.round(
          92 -
            Math.max(0, marcusCal.managerAttendedRoutineMeetingsPct - 30) * 0.55 -
            Math.max(0, marcusCal.managerCcOutboundEmailsPct - 30) * 0.2 -
            hannahCal.oneOnOnesCancelledByManager * 10
        )
      )
    );
    const onboardScore = Math.max(
      25,
      Math.min(
        92,
        Math.round(
          38 + davidCross * 24 + (davidChat.unansweredQuestionsWaitHoursAvg < 6 ? 22 : 0) - (hasEmail("em-cons-5") ? 8 : 0)
        )
      )
    );
    const recogScore = Math.min(92, 46 + meilingDel.publicRecognitionsQuarter * 20);
    const justiceScore = Math.max(
      20,
      Math.round(
        elena.compaRatio * 55 -
          (elena.skipLevelMeetingsLast9Months === 0 ? 6 : 0) +
          (justicePacket ? 18 : 0) -
          (hasEmail("em-cons-3") ? 6 : 0) -
          (hasEmail("em-cons-4") ? 10 : 0)
      )
    );
    const goalsScore = Math.round(okr1.clarityScore * 19);
    const psychScore = Math.max(35, Math.min(90, Math.round(98 - top2Voice * 0.95 + (climateReset ? 8 : 0))));
    const transferScore = Math.min(92, (samirApplied ? 46 : 22) + pipeL4 * 22);

    return {
      collaborative_overload: {
        score: overloadScore,
        label: "Priya focus / review share",
        value: `${priyaCal.dailyFocusBlockHours}h/d · ${priyaDel.shareOfTeamBlockingReviewsPct}% PRs`,
      },
      coaching_empowerment: {
        score: coachScore,
        label: "Marcus syncs / Hannah 1:1s",
        value: `${marcusCal.managerAttendedRoutineMeetingsPct}% · ${hannahCal.oneOnOnesCompletedLast4Weeks}/4 1:1s`,
      },
      onboarding_integration: {
        score: onboardScore,
        label: "David ties / reply wait",
        value: `${davidCross} ext ties · ${davidChat.unansweredQuestionsWaitHoursAvg}h wait`,
      },
      feedback_recognition: {
        score: recogScore,
        label: "Remote kudos balance",
        value: `${meilingDel.publicRecognitionsQuarter} public (Mei-Ling)`,
      },
      justice_progression: {
        score: justiceScore,
        label: "Elena compa / skip-level",
        value: `${elena.compaRatio.toFixed(2)} · ${elena.skipLevelMeetingsLast9Months} skip-lvl`,
      },
      role_clarity_goals: {
        score: goalsScore,
        label: "Active Clinic OKR clarity",
        value: `${okr1.clarityScore.toFixed(1)}/5 (${okr1.status === "aligned" ? "Aligned" : "Conflict"})`,
      },
      psychological_safety: {
        score: psychScore,
        label: "Survey SD / voice share",
        value: `top-2 voice ${top2Voice}%`,
      },
      capability_transfer: {
        score: transferScore,
        label: "LMS transfer / bus factor",
        value: `${samirApplied ? "Live" : "Unused"} · L4+ n=${pipeL4}`,
      },
    };
  };

  const baseScores = scoreFor(baseWorld);
  const currScores = scoreFor(currentWorld);

  const meta: Array<{ id: DomainId; label: string; caveat: string }> = [
    {
      id: "collaborative_overload",
      label: "Collaborative Load & Sustainability",
      caveat: "Leading indicator: review share and calendar move within weeks; recovery from strain takes 4–8 weeks of sustained relief.",
    },
    {
      id: "coaching_empowerment",
      label: "Coaching, Autonomy & 1:1 Rhythm",
      caveat: "Leading indicator: meeting attendance & 1:1 consistency; perceived autonomy builds over repeated interactions.",
    },
    {
      id: "onboarding_integration",
      label: "Newcomer Socialization",
      caveat: "Leading indicator: scheduled ties & answer latency; social belonging solidifies through Day 90.",
    },
    {
      id: "feedback_recognition",
      label: "Equitable Task-Focused Recognition",
      caveat: "Leading indicator: public visibility balance; sustained recognition habits matter more than a single shoutout.",
    },
    {
      id: "justice_progression",
      label: "Fairness & Career Progression",
      caveat: "Leading indicator: calibration packet & skip-level booked; justice requires follow-through on actual Q1 outcomes.",
    },
    {
      id: "role_clarity_goals",
      label: "Role Clarity & Groupcentric Goals",
      caveat: "Leading indicator: KPI agreement logged; verify stakeholders uphold the single definition at next board cycle.",
    },
    {
      id: "psychological_safety",
      label: "Psychological Safety & Voice Climate",
      caveat: "Leading indicator: who speaks up in the channel; psychological safety itself shifts over months and shows in the next annual survey.",
    },
    {
      id: "capability_transfer",
      label: "Capability & Training Transfer",
      caveat: "Leading indicator: live ticket pairing & shadow plan; true proficiency requires completed project cycles.",
    },
  ];

  return meta.map((m) => {
    const b = baseScores[m.id].score;
    const c = currScores[m.id].score;
    const status: DomainHealthSummary["status"] = c >= 72 ? "healthy" : c >= 50 ? "watch" : "attention";
    return {
      domainId: m.id,
      label: m.label,
      baselineScore: b,
      currentScore: c,
      delta: c - b,
      status,
      primaryMetricLabel: currScores[m.id].label,
      primaryMetricValue: currScores[m.id].value,
      laggingCaveat: m.caveat,
    };
  });
}
