import { actedBy, buildWorldForSession, getDecision, quarterEvents, SAMIR_CLARIFIED, type Decision } from "./evolution";
import { weekOfCheckpoint } from "./timeline";
import type {
  FollowUpItem,
  HeldBackItem,
  MetricTrend,
  ProactiveSignal,
  RecordedAction,
  ReviewRow,
  WorldState,
} from "./types";

export { buildWorldForSession };

/** Everything the dashboard shows at a checkpoint, computed from the recorded decisions alone. */
export function buildBrief(managerName: string, day: number, actions: RecordedAction[]) {
  const world = buildWorldForSession(managerName, day, actions);
  return {
    world,
    signals: detectSignalsUpToDay(world, actions, day),
    followUps: buildFollowUps(world, actions, day),
    heldBack: buildHeldBack(world),
    review: buildQuarterReview(world, actions),
  };
}

/** The brief (checkpoint) in which each signal is raised for the first time. */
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

const CALIBRATION_DATE = "2027-01-22";
const PIPELINE = "Data Pipeline Architecture";

/**
 * open    – no step taken (undecided, snoozed or dismissed)
 * agreed  – a step was chosen, but it cannot have changed anything yet
 * running – the step has had at least a week to work
 */
type Stage = "open" | "agreed" | "running";

function stageOf(d: Decision, week: number): Stage {
  if (d.kind !== "acted" || d.effectStart === null) return "open";
  return d.effectStart >= week ? "agreed" : "running";
}

function trendValueAt(trend: MetricTrend | undefined, week: number): number {
  if (!trend || trend.points.length === 0) return 0;
  const earlier = trend.points.filter((p) => p.week <= week);
  return (earlier.length > 0 ? earlier[earlier.length - 1] : trend.points[0]).value;
}

export function formatTrendValue(t: MetricTrend, v: number): string {
  const n = v.toFixed(t.decimals);
  return t.unit === "%" ? `${n}%` : `${n} ${t.unit}`;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

const mean = (values: number[]) => values.reduce((s, v) => s + v, 0) / values.length;
const daysUntil = (date: string, world: WorldState) => Math.round((Date.parse(date) - Date.parse(world.asOfDate)) / 86_400_000);
const topTwoShare = (world: WorldState) =>
  [...world.chatActivity]
    .sort((a, b) => b.voiceSharePct - a.voiceSharePct)
    .slice(0, 2)
    .reduce((s, r) => s + r.voiceSharePct, 0);

/**
 * Rule-based signals over the simulated data: counts, shares, averages and trends.
 * Emits every signal raised up to `currentDay`; the text follows the manager's decisions.
 */
export function detectSignalsUpToDay(world: WorldState, actions: RecordedAction[], currentDay: number): ProactiveSignal[] {
  const signals: ProactiveSignal[] = [];
  const week = world.week;
  const events = quarterEvents(actions, week);
  const happened = (date: string) => date <= world.asOfDate;
  const dec = (id: string) => getDecision(actions, id, week);
  const trend = (id: string) => world.metricTrends.find((t) => t.id === id);

  const emp = (id: string) => world.employees.find((e) => e.id === id)!;
  const cal = (id: string) => world.calendarMetrics.find((c) => c.employeeId === id)!;
  const chat = (id: string) => world.chatActivity.find((c) => c.employeeId === id)!;
  const del = (id: string) => world.deliveryMetrics.find((d) => d.employeeId === id)!;

  if (currentDay >= 1) {
    // --- Workload: Priya -----------------------------------------------------
    const d = dec("sig-day1-overload");
    const stage = stageOf(d, week);
    const reviews = del("priya");
    const focus = cal("priya").dailyFocusBlockHours;
    const teamFocus = mean(world.calendarMetrics.filter((c) => c.employeeId !== "priya").map((c) => c.dailyFocusBlockHours)).toFixed(1);
    const helpShare = Math.round(
      (chat("priya").inboundHelpMentions30d / world.chatActivity.reduce((s, r) => s + r.inboundHelpMentions30d, 0)) * 100
    );
    const queue = trend("priya-reviews");
    const outage = events.freshnessIncident && happened("2027-01-08");

    signals.push({
      id: "sig-day1-overload",
      day: 1,
      domainId: "collaborative_overload",
      domainLabel: "Workload",
      severity: stage === "open" ? "attention" : stage === "agreed" ? "agreed" : "positive",
      confidence: "high",
      confidenceRationale: "Four sources agree, and Priya has asked for a backup herself.",
      title:
        stage === "open"
          ? "Priya has become the team's bottleneck"
          : stage === "agreed"
            ? "Priya's reviews will be shared from next week"
            : "Priya's queue is shorter, and someone else is learning the pipeline",
      summary:
        stage === "open"
          ? `${reviews.shareOfTeamBlockingReviewsPct}% of the reviews that block other people's work are waiting on Priya, and she has ${focus} hours of uninterrupted time a day. In early December she wrote to you that nobody else can run the pipeline's retry step.`
          : stage === "agreed"
            ? d.actionType === "adapt"
              ? "You are asking Priya first what she would like to hand over. The review rotation starts a week later, shaped by her answer."
              : "Mei-Ling and Hannah take over part of the reviews, and Mei-Ling starts learning the retry step. Expect the queue to move within two to three weeks."
            : `Since Week ${d.effectStart}, Priya's weekly queue has gone from ${trendValueAt(queue, d.effectStart!)} to ${trendValueAt(queue, week)} blocking reviews, and she has ${focus} hours of uninterrupted time a day. Part of that is the year-end release ending. The reviews did not vanish, though: Mei-Ling now has ${del("meiling").blockingReviewsOwned} a week instead of 4. The lasting gain is a second person learning the retry step.`,
      adaptiveNote:
        stage === "open" && outage
          ? "On January 6 the pipeline stood still for 9 hours: Priya was out, and nobody else could restart it."
          : undefined,
      reasons:
        stage === "open"
          ? {
              sources: "Jira/GitHub, the calendar, help requests in public channels, and Priya's own email to you.",
              comparison: `${reviews.shareOfTeamBlockingReviewsPct}% of blocking reviews, when an even split would be 12.5%. ${focus} hours of focus time a day, when the others average ${teamFocus}.`,
              duration: `The queue grew for ten weeks, from 7 reviews a week to 12${week > 3 ? `. It has eased since the year-end release, but ${reviews.blockingReviewsOwned} is still far from the team median of 2` : ""}.`,
              timing: outage
                ? "It has already caused one outage, and still only one person can run the retry step."
                : "The holidays are close, and only one person can restart the pipeline.",
            }
          : undefined,
      whyItMatters:
        "When one person is the route for most requests, everyone else waits for them, and the team stops when they are away.",
      evidence: [
        {
          source: "delivery",
          sourceLabel: "Jira / GitHub",
          metric: "Blocking reviews waiting on Priya",
          value: `${reviews.blockingReviewsOwned} a week (${reviews.shareOfTeamBlockingReviewsPct}% of the team's)`,
          comparator: "Even split: 12.5%",
          recordRef: "delivery_metrics:priya",
        },
        {
          source: "calendar",
          sourceLabel: "Calendar",
          metric: "Uninterrupted time",
          value: `${focus} h a day`,
          comparator: `Average of the others: ${teamFocus} h`,
          recordRef: "calendar_metrics:priya",
        },
        {
          source: "chat",
          sourceLabel: "Public channels",
          metric: "Requests for help addressed to Priya",
          value: `${helpShare}% of the team's`,
          comparator: "Even split: 12.5%",
          recordRef: "chat_activity:priya",
        },
        {
          source: "email",
          sourceLabel: "Your email",
          metric: "Priya's own words",
          value: "“We still need someone else trained on the retry step”",
          comparator: "Email of 4 December",
          recordRef: "em-101",
        },
      ],
      alternativeExplanations: [
        "a year-end release push that will ease on its own in January",
        "outdated documentation that sends everyone to Priya, rather than a lack of willing colleagues",
      ],
      privacyGuardrail:
        "Uses review queues, meeting blocks and requests in public channels. It does not look at when Priya is online, in the evening or at any other time.",
      research: {
        citation: "Cross, Rebele & Grant (2016)",
        finding: "In the companies they studied, 20–35% of valuable collaboration came from only 3–5% of people.",
        limit: "That describes how common such bottlenecks are. It does not show that Priya is close to burnout.",
      },
      learningResourceId: "res-jdr",
      trendId: "priya-reviews",
      actions: [
        {
          id: "act-priya-rotate",
          type: "approve",
          label: "Share Priya's reviews and train a second person",
          description: "Rotate routine reviews between Priya, Mei-Ling and Hannah, and have Mei-Ling learn the retry step.",
          draftTitle: "Talking points for your next 1:1 with Priya",
          draftBody:
            "• What you noticed: reviews and pipeline questions have piled up on her this past month.\n• Ask before changing anything: how does it feel from her side, and what would help most?\n• Offer: routine reviews rotate between Priya, Mei-Ling and Hannah, and Mei-Ling learns the retry step.\n• Let her choose what to hand over first.",
        },
        {
          id: "act-priya-checkin",
          type: "adapt",
          label: "Ask Priya first what she would hand over",
          description: "Start with a conversation. The rotation begins a week later, shaped by her answer.",
          draftTitle: "A question for your next 1:1",
          draftBody:
            "“A lot of reviews and pipeline questions end up with you. Which of them would be the biggest relief to hand over or share?”",
        },
        {
          id: "act-priya-snooze",
          type: "snooze",
          label: "Snooze: see whether it eases after the release",
          description: "Manager Agent checks again at the next brief.",
        },
        {
          id: "act-priya-dismiss",
          type: "dismiss",
          label: "Dismiss: this is an expected crunch",
          description: "Recorded as your judgment. Nothing changes.",
        },
      ],
    });

    // --- Your own calendar: Marcus & Hannah ------------------------------------
    const dm = dec("sig-day1-mirror");
    const mStage = stageOf(dm, week);
    const marcus = cal("marcus");
    const hannah = cal("hannah");
    const others = world.calendarMetrics.filter((c) => c.employeeId !== "marcus");
    const othersAttend = Math.round(mean(others.map((c) => c.managerAttendedRoutineMeetingsPct)));
    const ccMedian = Math.round(median(others.map((c) => c.managerCcOutboundEmailsPct)));
    const rest = world.calendarMetrics.filter((c) => c.employeeId !== "hannah");
    const restDone = Math.round(
      (rest.reduce((s, c) => s + c.oneOnOnesCompletedLast4Weeks, 0) / rest.reduce((s, c) => s + c.oneOnOnesScheduledLast4Weeks, 0)) * 100
    );

    signals.push({
      id: "sig-day1-mirror",
      day: 1,
      domainId: "coaching_empowerment",
      domainLabel: "Your own calendar",
      severity: mStage === "open" ? "watch" : mStage === "agreed" ? "agreed" : "positive",
      confidence: "moderate",
      confidenceRationale: "The numbers come straight from your own calendar. How Marcus and Hannah see it is a guess until you ask.",
      title:
        mStage === "open"
          ? "You are in most of Marcus's meetings, while Hannah's 1:1s keep slipping"
          : mStage === "agreed"
            ? dm.actionType === "adapt"
              ? "You are asking Marcus whether he still wants you there"
              : "You are stepping back from Marcus's meetings and protecting Hannah's 1:1"
            : "Marcus runs his meetings himself, and Hannah's 1:1s take place",
      summary:
        mStage === "open"
          ? `You joined ${marcus.managerAttendedRoutineMeetingsPct}% of Marcus's working meetings (for everyone else it is ${othersAttend}%). Over the same four weeks you cancelled ${hannah.oneOnOnesCancelledByManager} of 4 1:1s with Hannah.`
          : mStage === "agreed"
            ? dm.actionType === "adapt"
              ? "Hannah's 1:1 is rebooked in a protected Tuesday slot. What changes with Marcus depends on his answer."
              : "Your attendance changes next week. Marcus's habit of copying you in usually takes a few weeks to fade."
            : `You now join ${marcus.managerAttendedRoutineMeetingsPct}% of Marcus's working meetings, and routine copies are down to ${marcus.managerCcOutboundEmailsPct}% of his emails to you. ${hannah.oneOnOnesCompletedLast4Weeks} of the last 4 1:1s with Hannah took place.`,
      reasons:
        mStage === "open"
          ? {
              sources: "Your own calendar and your own inbox.",
              comparison: `${marcus.managerAttendedRoutineMeetingsPct}% against ${othersAttend}% for the rest of the team. ${hannah.oneOnOnesCompletedLast4Weeks} of 4 1:1s held with Hannah, against ${restDone}% with the others.`,
              duration: "The share of Marcus's emails that only copy you in has doubled since September, from 31% to 64%. The cancelled 1:1s cover just four weeks.",
              timing: "It is entirely in your hands, and the easiest thing here to change this week.",
            }
          : undefined,
      whyItMatters:
        "Marcus has said he wants to run a product squad on his own. Being in the room and being copied in both make that harder to practise. For Hannah, a 1:1 cancelled twice sends a message you probably did not intend.",
      evidence: [
        {
          source: "calendar",
          sourceLabel: "Your calendar",
          metric: "Marcus's working meetings you joined",
          value: `${marcus.managerAttendedRoutineMeetingsPct}%`,
          comparator: `Average for the others: ${othersAttend}%`,
          recordRef: "cal-3",
        },
        {
          source: "email",
          sourceLabel: "Your email",
          metric: "Marcus's emails that only copy you in",
          value: `${marcus.managerCcOutboundEmailsPct}%`,
          comparator: `Median for the others: ${ccMedian}%`,
          recordRef: "em-102, em-106",
        },
        {
          source: "calendar",
          sourceLabel: "Your calendar",
          metric: "1:1s held with Hannah",
          value: `${hannah.oneOnOnesCompletedLast4Weeks} of ${hannah.oneOnOnesScheduledLast4Weeks}`,
          comparator: `With the others: ${restDone}%`,
          recordRef: "cal-1, cal-2",
        },
      ],
      alternativeExplanations: [
        "Marcus may want you there as backing against a demanding product manager",
        "Hannah's slot comes right after the Thursday executive meeting, which often runs over",
      ],
      privacyGuardrail: "Built only from your own calendar and inbox. It is about your habits, not theirs.",
      research: {
        citation: "Seibert, Wang & Courtright (2011)",
        finding: "People who feel empowered at work, autonomy included, also report higher job satisfaction and commitment, and lower strain.",
        limit: "These are mostly correlations between how people feel. Meeting attendance is only a rough stand-in for autonomy.",
      },
      learningResourceId: "res-oxygen",
      trendId: "marcus-cc",
      actions: [
        {
          id: "act-mirror-rebalance",
          type: "approve",
          label: "Leave Marcus's weekly meeting and protect Hannah's 1:1",
          description: "Tell Marcus why you are stepping out, and move Hannah's 1:1 to a Tuesday slot nothing can push aside.",
          draftTitle: "A note to Marcus, and points for Hannah",
          draftBody:
            "To Marcus: “You have the Intake squad well in hand, so I'll stop joining the weekly working meeting, and there's no need to copy me on routine updates. Pull me in whenever you want a second opinion.”\n\nFor Hannah, in person:\n• Own the two cancelled 1:1s.\n• Tell her the new Tuesday slot is protected.\n• Give her the first half of the next one for whatever she needs.",
        },
        {
          id: "act-mirror-ask",
          type: "adapt",
          label: "Ask Marcus first, and rebook Hannah now",
          description: "He may want you there. Hannah's 1:1 does not need to wait for his answer.",
          draftTitle: "A question for Marcus",
          draftBody: "“Is it still useful to have me in the Intake meeting, or would you rather run it yourself and tell me about it in our 1:1?”",
        },
        { id: "act-mirror-snooze", type: "snooze", label: "Snooze until the next brief", description: "Your calendar stays as it is." },
        { id: "act-mirror-dismiss", type: "dismiss", label: "Dismiss: it is intentional for now", description: "Recorded as your judgment. Nothing changes." },
      ],
    });
  }

  if (currentDay >= 2) {
    // --- Onboarding: David -------------------------------------------------------
    const d = dec("sig-day2-onboarding");
    const stage = stageOf(d, week);
    const david = emp("david");
    const onboardingWeek = Math.round((david.onboardingDay ?? 42) / 7);
    const wait = chat("david").unansweredQuestionsWaitHoursAvg;
    const waitTrend = trend("david-wait");
    const othersWait = mean(world.chatActivity.filter((c) => c.employeeId !== "david").map((c) => c.unansweredQuestionsWaitHoursAvg)).toFixed(1);
    const ties = world.collaborationEdges.filter((e) => e.fromId === "david" && Boolean(e.toExternalTeam)).length;
    const reviewDone = happened("2027-02-09");
    const overload = dec("sig-day1-overload");

    signals.push({
      id: "sig-day2-onboarding",
      day: 2,
      domainId: "onboarding_integration",
      domainLabel: "Onboarding",
      severity: stage === "open" ? "attention" : stage === "agreed" ? "agreed" : "positive",
      confidence: "high",
      confidenceRationale: "Three sources agree, and the waiting time grew every week until the brief. Quick calls and screen shares are not in the data, though.",
      title:
        stage === "open"
          ? `${onboardingWeek === 6 ? "Six" : onboardingWeek} weeks in, David still waits ${Math.round(wait)} hours for an answer`
          : stage === "agreed"
            ? d.actionType === "adapt"
              ? "David is choosing whom he wants to meet first"
              : "David gets a buddy and two introductions"
            : `David now gets answers in about ${Math.round(wait)} hours`,
      summary:
        stage === "open"
          ? `David has finished all his compliance training, but he has ${ties === 0 ? "no working contact" : `${ties} working contact`} outside your team. His questions in the public help channel wait ${wait} hours on average. In his first week it was 6.`
          : stage === "agreed"
            ? d.actionType === "adapt"
              ? "He picks two of four suggested contacts, and the introductions follow next week."
              : "Tomas is his buddy from this week, and introductions to Clinical Ops and Product are booked. Waiting times usually improve within a few weeks."
            : `Since Week ${d.effectStart}, David's waiting time has gone from ${trendValueAt(waitTrend, d.effectStart!)} to ${wait} hours, and he has a regular contact in Clinical Ops. He would have found some of these people by himself, only later.`,
      adaptiveNote:
        stage !== "open"
          ? undefined
          : events.davidPartialRamp && reviewDone
            ? "His 90-day review came back as “partially ramped up”: strong on SQL, but few contacts in the teams he works for."
            : actedBy(overload, week)
              ? "You have just taken work off Priya, so the suggested buddy is Tomas."
              : `Priya still has ${del("priya").shareOfTeamBlockingReviewsPct}% of the blocking reviews, so the suggested buddy is Tomas.`,
      reasons:
        stage === "open"
          ? {
              sources: "The public help channel, the collaboration network and the learning platform.",
              comparison: `${wait} hours, when the others wait ${othersWait}.`,
              duration: `${week <= 3 ? "Longer every week since he joined." : `It peaked at ${trendValueAt(waitTrend, 3)} hours in Week 3 and is easing slowly.`}`,
              timing: reviewDone
                ? "His onboarding plan has just been extended by 30 days."
                : `His 90-day review is on 9 February, in ${Math.round(daysUntil("2027-02-09", world) / 7)} weeks.`,
            }
          : undefined,
      whyItMatters: "Finishing courses is not the same as knowing whom to ask. Early on, that is what a remote new hire lacks most.",
      evidence: [
        {
          source: "chat",
          sourceLabel: "Public help channel",
          metric: "Average wait for a first answer",
          value: `${wait} h`,
          comparator: `The others: ${othersWait} h · David's first week: 6 h`,
          recordRef: "ch-1",
        },
        {
          source: "ona",
          sourceLabel: "Collaboration network",
          metric: "Regular contacts in other teams",
          value: `${ties}`,
          comparator: "His job depends on Clinical Ops and Product",
          recordRef: "collaboration_edges:david",
        },
        {
          source: "learning",
          sourceLabel: "Learning platform",
          metric: "Onboarding so far",
          value: "All compliance courses, no shadowing",
          comparator: "Completed on 20 November",
          recordRef: "learning:david",
        },
      ],
      alternativeExplanations: [
        "David may be getting quick answers in calls that leave no trace in the channel",
        "some people prefer to read first and ask later",
      ],
      privacyGuardrail: "Looks at waiting times in a public channel and at contacts between teams. It never rates David's engagement or “fit”.",
      research: {
        citation: "Bauer et al. (2007)",
        finding: "Across 70 samples of newcomers, role clarity, confidence and feeling accepted went with better performance and lower turnover.",
        limit: "It does not say how many hours of waiting are too many.",
      },
      learningResourceId: "res-onboarding",
      trendId: "david-wait",
      actions: [
        {
          id: "act-david-buddy",
          type: "approve",
          label: "Make Tomas his buddy and introduce him to two teams",
          description: "Two short sessions a week with Tomas, and an introduction to Clinical Ops and to Product.",
          draftTitle: "A note to David",
          draftBody:
            "Hi David, you have been through all the required training, so now I'd like to help with the things nobody writes down: who owns which table and whom to ask. Tomas is happy to be your buddy for the next four weeks, and I'd like to introduce you to Clinical Ops and Product. Would this week work?",
        },
        {
          id: "act-david-choice",
          type: "adapt",
          label: "Let David choose whom to meet first",
          description: "Send him four useful contacts and let him pick two. The introductions follow a week later.",
          draftTitle: "A note to David",
          draftBody: "Hi David, here are four people whose work touches your data. Which two would help you most right now? I'll introduce you.",
        },
        { id: "act-david-snooze", type: "snooze", label: "Snooze until his 60-day check-in", description: "Slow starts sometimes sort themselves out." },
        { id: "act-david-dismiss", type: "dismiss", label: "Dismiss: his pace is fine", description: "Recorded as your judgment. Nothing changes." },
      ],
    });

    // --- Recognition: Mei-Ling ------------------------------------------------------
    const dr = dec("sig-day2-recognition");
    const rStage = stageOf(dr, week);
    const mei = del("meiling");
    const kudos = world.deliveryMetrics.reduce((s, x) => s + x.publicRecognitionsQuarter, 0);
    const remoteKudos = world.deliveryMetrics
      .filter((x) => emp(x.employeeId).workMode === "Remote")
      .reduce((s, x) => s + x.publicRecognitionsQuarter, 0);
    const equals = world.deliveryMetrics.filter((x) => x.employeeId !== "meiling" && x.highImpactShipmentsQuarter === mei.highImpactShipmentsQuarter);

    signals.push({
      id: "sig-day2-recognition",
      day: 2,
      domainId: "feedback_recognition",
      domainLabel: "Recognition",
      severity: rStage === "open" ? "watch" : rStage === "agreed" ? "agreed" : "positive",
      statusLabel: rStage === "running" ? "Settled, her way" : undefined,
      confidence: "moderate",
      confidenceRationale: "What shipped and what was said in public is a matter of record. Thanks given in private are not in the data.",
      title:
        rStage === "open"
          ? "Mei-Ling's biggest work of the quarter went unnoticed"
          : rStage === "agreed"
            ? dr.actionType === "adapt"
              ? "You are thanking Mei-Ling in private"
              : "You are thanking Mei-Ling, and asking if she wants a public post"
            : "Mei-Ling did not want a public post, and that is fine",
      summary:
        rStage === "open"
          ? `Mei-Ling shipped ${mei.highImpactShipmentsQuarter} major reliability fixes in the last 90 days, as many as anyone on the team. Of the ${kudos} public thank-yous your team received, ${remoteKudos === 0 ? "none" : remoteKudos} went to her or to David, your two remote colleagues.`
          : rStage === "agreed"
            ? dr.actionType === "adapt"
              ? "No post for now. You are asking her how she would like the work to be seen."
              : "The thank-you comes first. Nothing is posted unless she says yes."
            : "She asked to have the migration written into her Staff promotion case instead. Her count of public thank-yous is still 0. The number did not move, and the right thing happened anyway.",
      reasons:
        rStage === "open"
          ? {
              sources: "Jira/GitHub and Viva Engage.",
              comparison: `${equals.length === 2 ? "Two colleagues" : `${equals.length} colleagues`} with the same number of major shipments received ${equals.map((x) => x.publicRecognitionsQuarter).sort((a, b) => b - a).join(" and ")} public thank-yous. Mei-Ling received ${mei.publicRecognitionsQuarter}.`,
              duration: "The full 90 days. With only a dozen posts, though, chance plays a part.",
              timing: week <= 3 ? "The year-end wins posts go out this week." : "Her Staff promotion case will need this work to be visible.",
            }
          : undefined,
      whyItMatters: "Work done quietly and remotely is easy to miss, and what gets missed tends to be missing from promotion cases too.",
      evidence: [
        {
          source: "delivery",
          sourceLabel: "Jira / GitHub",
          metric: "Major shipments in 90 days",
          value: `${mei.highImpactShipmentsQuarter}`,
          comparator: "The joint highest on the team",
          recordRef: "delivery_metrics:meiling",
        },
        {
          source: "social",
          sourceLabel: "Viva Engage",
          metric: "Public thank-yous in 90 days",
          value: `${mei.publicRecognitionsQuarter} of the team's ${kudos}`,
          comparator: "2 of 8 people work fully remotely",
          recordRef: "soc-1, soc-2, soc-3",
        },
      ],
      alternativeExplanations: [
        "Mei-Ling may not like being praised in public",
        "back-end work rarely comes with a demo that people can applaud",
      ],
      privacyGuardrail: "Compares public posts with shipped work. It does not read private messages or post anything for you.",
      research: {
        citation: "Kluger & DeNisi (1996); Heine, Stouten & Liden (2026)",
        finding:
          "On average feedback helps, but in more than a third of studies it made performance worse, mostly when it was about the person rather than the task. Positive feedback is the more reliable kind.",
        limit: "Neither review says that public praise is better than private praise.",
      },
      learningResourceId: "res-feedback",
      actions: [
        {
          id: "act-meiling-viva",
          type: "approve",
          label: "Thank her, and ask if she would like a public post",
          description: "Be specific about what the migration achieved. Post only if she says yes.",
          draftTitle: "In your next 1:1, plus a post if she agrees",
          draftBody:
            "“Your billing-table migration cut nightly failure alerts by 62%, and hardly anyone noticed because nothing broke. Would you like me to write about it in #wins-and-kudos, or would you rather keep it low-key?”\n\nIf she says yes: “Quiet work deserves a mention: @Mei-Ling Zhou moved the clinical billing tables with zero downtime. Nightly failure alerts are down 62%.”",
        },
        {
          id: "act-meiling-private",
          type: "adapt",
          label: "Thank her privately and leave it there for now",
          description: "Ask later how she would like the work to be seen.",
          draftTitle: "In your next 1:1",
          draftBody: "“Your billing-table migration saved Clinical Ops a lot of trouble. Thank you. How would you like that work to be seen, if at all?”",
        },
        { id: "act-meiling-snooze", type: "snooze", label: "Snooze until the January kickoff", description: "The year-end posts go out without her." },
        { id: "act-meiling-dismiss", type: "dismiss", label: "Dismiss: I have already thanked her", description: "Recorded as your judgment. Nothing changes." },
      ],
    });
  }

  if (currentDay >= 3) {
    // --- Fairness: Elena -----------------------------------------------------------
    const d = dec("sig-day3-justice");
    const stage = stageOf(d, week);
    const elena = emp("elena");
    const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;
    const threeExceeds = (id: string) => emp(id).evalHistory.filter((e) => e.rating === "Exceeds").length === 3;
    const peer = world.employees.find((e) => e.level === elena.level && e.id !== "elena" && threeExceeds(e.id))!;
    const others = world.employees.filter((e) => e.id !== "elena").map((e) => e.compaRatio);
    const daysLeft = daysUntil(CALIBRATION_DATE, world);
    const open = daysLeft > 0;
    const inTime = actedBy(d, 7);
    const decided = inTime && week >= 9;
    const longest = elena.positionTenureMonths >= Math.max(...world.employees.map((e) => e.positionTenureMonths));

    signals.push({
      id: "sig-day3-justice",
      day: 3,
      domainId: "justice_progression",
      domainLabel: "Fair pay and progression",
      severity: stage === "open" ? "attention" : decided ? "positive" : "agreed",
      statusLabel: decided ? "Partly approved" : undefined,
      confidence: "high",
      confidenceRationale: "Pay, ratings and dates come straight from HR records. Whether the pay band itself is up to date is a question for HR.",
      title:
        stage === "open"
          ? open
            ? "Elena's pay is behind her track record, and calibration closes on 22 January"
            : "Calibration closed without a case for Elena"
          : decided
            ? "Calibration approved part of Elena's case"
            : inTime
              ? "Elena's case is going to calibration"
              : "Elena's case has to wait for July",
      emailTitle:
        stage === "open" && open ? "A fairness check for Elena before calibration closes on 22 January" : undefined,
      summary:
        stage === "open"
          ? `Elena has been rated “Exceeds” three years in a row and is paid at ${pct(elena.compaRatio)} of the midpoint of her pay band. The other person at her level with the same ratings is at ${pct(peer.compaRatio)}. Elena has been in the role for ${elena.positionTenureMonths} months${longest ? ", longer than anyone else on the team" : ""}, and has told you she wants to lead.`
          : decided
            ? `Her pay moves to ${pct(elena.compaRatio)} of the band midpoint from 1 March, up from 87%. The Lead title was not approved and goes to the July round, so she needs to hear from you what happens until then.`
            : inTime
              ? d.actionType === "adapt"
                ? "You are asking Elena what she wants before you write the case. It still makes the 22 January deadline."
                : "The case goes to HR this week, and a career conversation with the VP is being booked. Calibration decides in late January."
              : "The 22 January deadline had passed when you decided. The case goes to the July round; the career conversation with the VP is booked.",
      emailSummary:
        stage === "open"
          ? `${open ? `There are ${daysLeft} days left to put a case forward.` : "The next round is in July."} Elena has been rated “Exceeds” three years in a row, has been in her role ${elena.positionTenureMonths} months and has told you she wants to lead. How her pay compares is in your dashboard, not in this email.`
          : undefined,
      adaptiveNote:
        stage === "open" && events.elenaMobility && happened("2027-02-15")
          ? "HR has told you that Elena applied for a Lead role in another team. That is her decision to make, and an open conversation about what she wants is still the right step."
          : undefined,
      reasons:
        stage === "open"
          ? {
              sources: "HR records on pay, ratings and time in role. Your calendar shows no career conversation with the VP in nine months.",
              comparison: `${pct(elena.compaRatio)} of the midpoint, when the rest of the team is between ${pct(Math.min(...others))} and ${pct(Math.max(...others))}, including people with lower ratings.`,
              duration: `Three annual ratings and ${elena.positionTenureMonths} months in the same role.`,
              timing: open ? `${daysLeft} days until calibration closes. The next round is in July.` : "The window has closed. A conversation with Elena does not have to wait for July.",
            }
          : undefined,
      whyItMatters:
        "People judge both the outcome and how it was reached. A gap that nobody has explained is worse than one that somebody has.",
      evidence: [
        {
          source: "hris",
          sourceLabel: "HR records",
          metric: "Pay as a share of the band midpoint",
          value: `${pct(elena.compaRatio)} (€${elena.salaryEur.toLocaleString("en-GB")} of €${elena.bandMidpointEur.toLocaleString("en-GB")})`,
          comparator: `Same level, same ratings: ${pct(peer.compaRatio)}`,
          recordRef: "hris:elena",
        },
        {
          source: "hris",
          sourceLabel: "HR records",
          metric: "Time in role",
          value: `${elena.positionTenureMonths} months`,
          comparator: `Team median: ${Math.round(median(world.employees.map((e) => e.positionTenureMonths)))} months`,
          recordRef: "hris:elena",
        },
        {
          source: "calendar",
          sourceLabel: "Calendar",
          metric: "Career conversations with the VP in 9 months",
          value: `${elena.skipLevelMeetingsLast9Months}`,
          comparator: "Priya has had 3, Mei-Ling 2",
          recordRef: "hris:elena",
        },
      ],
      alternativeExplanations: [
        "Elena's local pay band may have been benchmarked recently; HR can tell you",
        "a Lead title or more flexibility may matter to her more than pay",
      ],
      privacyGuardrail: "Uses HR records you can already see. There is no “flight risk” score, and pay figures stay out of the email.",
      research: {
        citation: "Colquitt et al. (2001); Rubenstein et al. (2018)",
        finding: "People who see pay and decisions as fair trust the organisation more and are less likely to leave.",
        limit: "This is about groups of people. It does not predict what Elena will do.",
      },
      learningResourceId: "res-justice",
      actions: [
        {
          id: "act-elena-calibrate",
          type: "approve",
          label: open ? "Put Elena's case to calibration and book a talk with the VP" : "Prepare Elena's case for July and book a talk with the VP",
          description: "Check with HR that the pay band is current, then submit a pay and Lead-role case.",
          draftTitle: "Email to HR (Petra Dvořáková)",
          draftBody: `Hi Petra, ${open ? "before calibration closes on 22 January" : "for the July round"} I'd like to go over Elena Vasquez's pay and progression. She has been rated “Exceeds” three years running and has been in her role for ${elena.positionTenureMonths} months, yet she sits at ${pct(elena.compaRatio)} of the band midpoint. Is the Prague band up to date? If it is, I'd like to submit a pay adjustment and a Lead Analyst case. Do you have 30 minutes this week?`,
        },
        {
          id: "act-elena-career",
          type: "adapt",
          label: "Ask Elena what she wants, then write the case",
          description: open ? "One conversation this week still leaves time to meet the deadline." : "Talk first; the case goes to July either way.",
          draftTitle: "For your next 1:1",
          draftBody: "“You have had three excellent years. I want to make sure I argue for the right thing: a Lead analyst role, a first step into managing people, or something else?”",
        },
        {
          id: "act-elena-snooze",
          type: "snooze",
          label: "Snooze until the next brief",
          description: open ? "The next brief comes after the 22 January deadline." : "The next round is in July.",
        },
        { id: "act-elena-dismiss", type: "dismiss", label: "Dismiss: HR and I have already covered this", description: "Recorded as your judgment. Nothing changes." },
      ],
    });

    // --- Goals: two definitions of one number (unsure, turns out to be real) -----------
    const dg = dec("sig-day3-goals");
    const gStage = stageOf(dg, week);
    const mismatch = events.boardMismatch && happened("2027-01-21");

    signals.push({
      id: "sig-day3-goals",
      day: 3,
      domainId: "role_clarity_goals",
      domainLabel: "Clear goals",
      severity: gStage === "open" ? (mismatch ? "attention" : "watch") : gStage === "agreed" ? "agreed" : "positive",
      statusLabel: gStage === "running" ? "Settled" : undefined,
      confidence: mismatch ? "high" : "exploratory",
      confidenceRationale: mismatch
        ? "The board deck showed both numbers."
        : "It rests on two emails and one open question in a channel, all from the same week. Product and Finance may have settled it in a call.",
      title:
        gStage === "open"
          ? mismatch
            ? "The board saw two different numbers for the same metric"
            : "Product and Finance may be asking your team for two versions of one number"
          : gStage === "agreed"
            ? "You are settling what counts as an active clinic"
            : "There is now one definition of an active clinic",
      summary:
        gStage === "open"
          ? mismatch
            ? "The deck of 20 January showed 412 active clinics on the Product slide and 377 on the Finance slide. Your team still maintains both definitions."
            : "On 6 January the VP Product asked Tomas to count a clinic as active after 7 days. The same day the Head of Finance asked Elena to keep counting after 30 days. Both numbers are meant for the board deck of 20 January."
          : gStage === "agreed"
            ? dg.actionType === "adapt"
              ? "Your proposal with two clearly named metrics is out. Silence until Thursday counts as a yes."
              : "You, Product and Finance meet for 25 minutes this week, so Tomas and Elena do not have to argue it out."
            : "The board gets the 30-day billed number, and Product tracks the 7-day one under its own name. Tomas and Elena maintain a single table.",
      reasons:
        gStage === "open" && !mismatch
          ? {
              sources: "Two emails to you and Tomas's open question in a public channel.",
              comparison: "None. This is a contradiction between two requests, not a number that is too high or too low.",
              duration: "Five days. That is weak, and it is why this one is marked as unsure.",
              timing: "The board deck locks on 20 January, in 9 days. Asking takes five minutes.",
            }
          : undefined,
      whyItMatters: "If nobody decides, two analysts build the same thing twice and the board gets two answers.",
      evidence: [
        {
          source: "email",
          sourceLabel: "Your email",
          metric: "Requests on 6 January",
          value: "7 days (Product) and 30 days (Finance)",
          comparator: "Sent to two different analysts",
          recordRef: "em-103, em-104",
        },
        {
          source: "chat",
          sourceLabel: "Public channel",
          metric: "Tomas's question of 7 January",
          value: "“Should we publish two dashboards or pick one?”",
          comparator: "No answer in the thread",
          recordRef: "ch-2",
        },
      ],
      alternativeExplanations: [
        "Product and Finance may really need two metrics and have only been careless with the name",
        "Tomas and Elena may have sorted it out in person",
      ],
      privacyGuardrail: "Uses emails sent to you and a public channel. It does not look into anyone's drafts.",
      research: {
        citation: "Tubre & Collins (2000)",
        finding: "People who are unsure what is expected of them perform somewhat worse (r ≈ −.21).",
        limit: "For conflicting demands, as here, the link with performance was close to zero (r ≈ −.07). The reason to act is the board deck, not the research.",
      },
      learningResourceId: "res-goals",
      actions: [
        {
          id: "act-goals-align",
          type: "approve",
          label: "Get Product and Finance to agree on one definition",
          description: "A 25-minute meeting, with you in the middle instead of your analysts.",
          draftTitle: "Invitation (Claire, Martin, Elena, Tomas)",
          draftBody:
            "Hi Claire and Martin, so that the board does not get two different numbers, let's take 25 minutes tomorrow to agree on names. My proposal: “Active clinic (billed, 30 days)” for the board, and “Activated clinic (7 days)” for onboarding. Elena and Tomas will maintain both in one table.",
        },
        {
          id: "act-goals-async",
          type: "adapt",
          label: "Propose two separate names by email",
          description: "No meeting. It takes a few days longer but still makes the deadline.",
          draftTitle: "Short email",
          draftBody:
            "Hi both, a quick proposal: let's stop using “Active clinic” on its own and publish two metrics, “Billed clinic (30 days)” and “Activated clinic (7 days)”. If I don't hear otherwise by Thursday noon, we'll go with that.",
        },
        {
          id: "act-goals-snooze",
          type: "snooze",
          label: "Snooze until the next brief",
          description: mismatch ? "Both definitions stay in use." : "The next brief comes after the board deck.",
        },
        { id: "act-goals-dismiss", type: "dismiss", label: "Dismiss: they will sort it out", description: "Recorded as your judgment. Nothing changes." },
      ],
    });
  }

  if (currentDay >= 4) {
    // --- Who speaks up ---------------------------------------------------------------
    const d = dec("sig-day4-climate");
    const stage = stageOf(d, week);
    const survey = (year: number) => world.engagementSurvey.find((s) => s.domainId === "psychological_safety" && s.year === year)!;
    const now = survey(2026);
    const peak = survey(2024);
    const share = topTwoShare(world);
    const voice = trend("top2-voice");
    const mirror = dec("sig-day1-mirror");

    signals.push({
      id: "sig-day4-climate",
      day: 4,
      domainId: "psychological_safety",
      domainLabel: "Speaking up",
      severity: stage === "open" ? "attention" : stage === "agreed" ? "agreed" : "watch",
      statusLabel: stage === "running" ? "Too early to tell" : undefined,
      confidence: "moderate",
      confidenceRationale: `The shift in the channel is clear and has lasted. The survey is weaker evidence: ${now.respondents} people answered, so one person can move the average by 0.3.`,
      title:
        stage === "open"
          ? "Two people now write half of what is said in the team channel"
          : stage === "agreed"
            ? d.actionType === "adapt" ? "The next retro starts with an anonymous board" : "The next retro starts in writing"
            : "The new retro format is running, and it is too early to judge it",
      summary:
        stage === "open"
          ? `Before the tense Q3 retro in November, the two most active people wrote ${voice?.reference?.value ?? 34}% of the messages. Now it is ${share}%, and the January retro went the same way. In the last survey the team's score for feeling safe to speak up fell from ${peak.teamMean.toFixed(1)} to ${now.teamMean.toFixed(1)} in two years.`
          : stage === "agreed"
            ? `${d.actionType === "adapt" ? "People add their points beforehand, and the retro starts from them." : "You say why, and everyone writes down their points before anyone speaks."} Habits like this change slowly, so do not expect the numbers to move for a month or more.`
            : `The two most active people wrote ${share}% of the messages this week, compared with ${trendValueAt(voice, d.effectStart!)}% in Week ${d.effectStart}. A few points are within normal week-to-week variation. The next survey will say more.`,
      adaptiveNote:
        stage === "open" && actedBy(mirror, week)
          ? "Your protected 1:1s with Hannah are a good place to start asking what people hold back."
          : undefined,
      reasons:
        stage === "open"
          ? {
              sources: "Message counts in the team channel, the yearly survey, and one theme that five people raised in their comments.",
              comparison: `${share}% against ${voice?.reference?.value ?? 34}% before the Q3 retro. The survey score is ${now.teamMean.toFixed(1)}, the company average ${now.companyBenchmark.toFixed(1)}.`,
              duration: "Eleven weeks and two retros. Manager Agent noticed it in December and waited for the second retro before raising it.",
              timing: "The next retro is the first chance to run it differently.",
            }
          : undefined,
      whyItMatters: "When only two people talk, you hear about problems late, and mostly from the same angle.",
      evidence: [
        {
          source: "chat",
          sourceLabel: "Team channel",
          metric: "Messages written by the two most active people",
          value: `${share}%`,
          comparator: `Before the Q3 retro: ${voice?.reference?.value ?? 34}%`,
          recordRef: "ch-4, ch-5",
        },
        {
          source: "engagement_survey",
          sourceLabel: "Yearly survey",
          metric: "Feeling safe to speak up",
          value: `${now.teamMean.toFixed(1)} of 5 (${now.respondents} of ${now.teamSize} people answered)`,
          comparator: `2024: ${peak.teamMean.toFixed(1)} · Company: ${now.companyBenchmark.toFixed(1)}`,
          recordRef: "survey:psychological_safety",
        },
        {
          source: "engagement_survey",
          sourceLabel: "Survey comments",
          metric: "Theme: retros look for someone to blame",
          value: "Raised by 5 people",
          comparator: "Themes from fewer than 5 people are never shown",
          recordRef: "survey_theme:2026:1",
        },
      ],
      alternativeExplanations: [
        "a quiet channel can simply mean people are concentrating, or talking elsewhere",
        "one unhappy answer in seven would explain about half of the drop in the survey",
      ],
      privacyGuardrail:
        "Shown for the team as a whole. Please don't try to work out who scored low or who has gone quiet: the step works for everyone, and guessing would undo it.",
      research: {
        citation: "Frazier et al. (2017); Castro, Englmaier & Guadalupe (working paper)",
        finding:
          "Teams where people feel safe to speak up share more information, learn more and perform better. In a field experiment in a healthcare company, 1:1s focused on what people need raised that sense of safety.",
        limit: "Both measured it with surveys. Who writes in a channel is only a rough sign of it.",
      },
      learningResourceId: "res-psych-safety",
      trendId: "top2-voice",
      actions: [
        {
          id: "act-climate-reset",
          type: "approve",
          label: "Run the next retro differently, and say why",
          description: "Say what you would do differently yourself, have everyone write before anyone speaks, and ask in 1:1s what people hold back.",
          draftTitle: "Talking points for the team meeting and for 1:1s",
          draftBody:
            "Team meeting:\n• Own your part: in the last two retros we defended decisions more than we looked for causes.\n• New format: five minutes of writing first, then a different person opens each time.\n\n1:1s:\n• What is one doubt or problem you have not raised yet?\n• What do you need from me this quarter?",
        },
        {
          id: "act-climate-listen",
          type: "adapt",
          label: "Start small: collect points in writing before the retro",
          description: "An anonymous board before the next retro, and no announcement.",
          draftTitle: "Message to the team",
          draftBody: "Before Thursday's retro, please add one thing that slowed you down and one assumption we never checked. The board is anonymous, and we'll start from it.",
        },
        { id: "act-climate-snooze", type: "snooze", label: "Snooze until the next brief", description: "The pattern has not changed on its own since November." },
        { id: "act-climate-dismiss", type: "dismiss", label: "Dismiss: the team is just quiet", description: "Recorded as your judgment. Nothing changes." },
      ],
    });

    // --- Samir's course (unsure, turns out to be a false alarm) --------------------------
    const dt = dec("sig-day4-transfer");
    const tStage = stageOf(dt, week);
    const course = world.learningActivity.find((l) => l.employeeId === "samir")!;
    const weeksSince = Math.round(course.weeksSinceCompletion);
    const cleared = happened(SAMIR_CLARIFIED);

    signals.push({
      id: "sig-day4-transfer",
      day: 4,
      domainId: "capability_transfer",
      domainLabel: "Skills",
      severity: cleared || tStage !== "open" ? "agreed" : "watch",
      statusLabel: cleared ? "False alarm" : undefined,
      confidence: "exploratory",
      confidenceRationale: cleared
        ? "Hannah's email settled it."
        : "It rests on the absence of a ticket. Work without a ticket is invisible here.",
      title: cleared
        ? "False alarm: Samir was already using his course"
        : tStage === "open"
          ? "Samir's new skill may be going unused"
          : dt.actionType === "adapt"
            ? "You are asking Samir whether he has used the course"
            : "You are offering Samir a part in the Q1 experiment",
      summary: cleared
        ? "Hannah wrote on 4 February that Samir has been doing the power analysis with her since mid-January. There was no ticket, so the data showed nothing. Manager Agent was wrong here."
        : tStage === "open"
          ? `Samir finished a course on experiments ${weeksSince} weeks ago, and no ticket since then uses it. The Q1 onboarding experiment is being designed right now, and he has said this is the direction he wants to grow in.`
          : "Manager Agent will check at the next brief.",
      reasons:
        cleared || tStage !== "open"
          ? undefined
          : {
              sources: "The learning platform and Jira. Only one of them says anything about use.",
              comparison: "None. There is no usual time between a course and the first real task.",
              duration: `${weeksSince} weeks, with the holidays in between. That is weak, and it is why this one is marked as unsure.`,
              timing: "The Q1 experiment is being designed now, so there is a real task to offer.",
            },
      whyItMatters: "A new skill lasts longer when there is a real task to use it on, and that is something a manager can arrange.",
      evidence: [
        {
          source: "learning",
          sourceLabel: "Learning platform",
          metric: "Course on causal inference and A/B tests",
          value: `Finished ${weeksSince} weeks ago`,
          comparator: "17 December 2026",
          recordRef: "learning:samir",
        },
        {
          source: "delivery",
          sourceLabel: "Jira",
          metric: "Experiment tickets assigned to Samir",
          value: "0",
          comparator: cleared ? "The work happened without a ticket" : "Work without a ticket would not show up",
          recordRef: "learning:samir",
        },
      ],
      alternativeExplanations: [
        "Samir may already be using it on work that has no ticket",
        "he may have taken the course out of curiosity",
      ],
      privacyGuardrail: "Uses courses Samir chose to take. A low number of courses, or none, is never raised.",
      research: {
        citation: "Blume et al. (2010)",
        finding: "Across 89 studies, people used what they had learned more when their work environment, including their manager, supported it.",
        limit: "It does not say after how many weeks an unused skill is lost.",
      },
      learningResourceId: "res-transfer",
      actions: [
        {
          id: "act-transfer-pair",
          type: "approve",
          label: "Offer Samir a part in the Q1 experiment",
          description: "He drafts the power analysis, and Hannah reviews it.",
          draftTitle: "A note to Samir",
          draftBody: "Hi Samir, now that you have finished the causal inference course, would you like to work on the design of the Q1 onboarding experiment? You would draft the power analysis, and Hannah would review it.",
        },
        {
          id: "act-transfer-samir",
          type: "adapt",
          label: "Ask Samir whether he has had a chance to use it",
          description: "A question costs two minutes and may be all it takes.",
          draftTitle: "A question for Samir",
          draftBody: "“How was the causal inference course? Have you had a chance to use any of it yet?”",
        },
        { id: "act-transfer-snooze", type: "snooze", label: "Snooze until the next brief", description: "Manager Agent checks again in three weeks." },
        { id: "act-transfer-dismiss", type: "dismiss", label: "Dismiss: I know what Samir is working on", description: "Recorded as your judgment. Nothing changes." },
      ],
    });
  }

  if (currentDay >= 5) {
    const earlier = Object.keys(SIGNAL_CHECKPOINT);
    const acted = earlier.filter((id) => dec(id).kind === "acted").length;
    const followUps = buildFollowUps(world, actions, currentDay);
    const count = (tone: FollowUpItem["tone"]) => followUps.filter((f) => f.tone === tone).length;
    const or = (n: number) => (n === 0 ? "none" : `${n}`);
    const samir = dec("sig-day4-transfer");

    signals.push({
      id: "sig-day5-synthesis",
      day: 5,
      domainId: "coaching_empowerment",
      domainLabel: "Quarter review",
      severity: "agreed",
      statusLabel: "Quarter review",
      confidence: "high",
      confidenceRationale: "It lists your decisions and what the data showed afterwards.",
      title: `You acted on ${acted} of ${earlier.length} nudges`,
      summary: `Of the ${followUps.length} topics, ${or(count("better"))} improved, ${or(count("worse"))} went badly and ${or(count("steady"))} did not clearly move. Not all of that is down to you: some things change by themselves, and trust takes longer than a quarter.${
        samir.kind === "dismissed"
          ? " You dismissed the nudge about Samir, and you were right."
          : " One of the nudges, about Samir's course, was a false alarm."
      }`,
      whyItMatters: "A change after your decision is not the same as a change because of it.",
      evidence: [],
      alternativeExplanations: [],
      privacyGuardrail: "Everything above was decided by you. Manager Agent sent nothing to anyone.",
      research: { citation: "", finding: "", limit: "" },
      learningResourceId: "res-oxygen",
      actions: [],
    });
  }

  return signals;
}

const FOLLOW_UP_TOPIC: Record<string, string> = {
  "sig-day1-overload": "Priya's workload",
  "sig-day1-mirror": "Your time with Marcus and Hannah",
  "sig-day2-onboarding": "David's onboarding",
  "sig-day2-recognition": "Mei-Ling's recognition",
  "sig-day3-justice": "Elena's pay and progression",
  "sig-day3-goals": "The active-clinic number",
  "sig-day4-climate": "Who speaks up",
  "sig-day4-transfer": "Samir's course",
};

function describeDecision(d: Decision): string {
  if (d.kind === "none") return "No decision yet";
  const verb = { approve: "Approved", adapt: "Adapted", snooze: "Snoozed", dismiss: "Dismissed" }[d.actionType!];
  return `${verb} in Week ${d.decidedWeek}`;
}

function trendChange(t: MetricTrend | undefined, fromWeek: number, toWeek: number): { text: string; tone: FollowUpItem["tone"] } {
  if (!t) return { text: "", tone: "steady" };
  const from = trendValueAt(t, fromWeek);
  const to = trendValueAt(t, toWeek);
  // Changes under 10% are ordinary week-to-week variation.
  const rel = Math.abs(to - from) / Math.max(0.0001, Math.abs(from));
  const tone: FollowUpItem["tone"] = rel < 0.1 ? "steady" : to < from === (t.betterWhen === "lower") ? "better" : "worse";
  // The label already names what is counted, so a bare count needs no unit.
  const short = (v: number) => (t.decimals === 0 && t.unit !== "%" ? `${v}` : formatTrendValue(t, v));
  return { text: `${t.label}: ${short(from)} in Week ${fromWeek}, ${short(to)} now.`, tone };
}

/**
 * For every signal raised before `day`, what happened since: the change in its key number,
 * or the event it led to. Used for "Since your last brief" and the quarter review.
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
    const running = stageOf(d, week) === "running";
    let line = "";
    let tone: FollowUpItem["tone"] = "steady";
    let label: string | undefined;

    switch (signalId) {
      case "sig-day1-overload": {
        ({ text: line, tone } = trendChange(trend("priya-reviews"), raisedWeek, week));
        if (events.freshnessIncident && happened("2027-01-08")) {
          line += " On January 6 the pipeline stood still for 9 hours, because the only person who can restart it was out.";
          tone = "worse";
          label = "One outage";
        } else if (world.employees.filter((e) => e.skills.some((s) => s.skill === PIPELINE && s.current >= 4)).length > 1) {
          line += " Mei-Ling can now run the pipeline too.";
        }
        break;
      }
      case "sig-day1-mirror": {
        const hannah = world.calendarMetrics.find((x) => x.employeeId === "hannah")!;
        const c = trendChange(trend("marcus-cc"), raisedWeek, week);
        line = `${c.text} 1:1s held with Hannah: ${hannah.oneOnOnesCompletedLast4Weeks} of the last 4.`;
        tone = c.tone;
        break;
      }
      case "sig-day2-onboarding": {
        ({ text: line, tone } = trendChange(trend("david-wait"), raisedWeek, week));
        if (events.davidPartialRamp && happened("2027-02-09")) {
          line += " It eased, but too slowly: his 90-day review came back as “partially ramped up”.";
          tone = "worse";
          label = "Too slowly";
        }
        break;
      }
      case "sig-day2-recognition": {
        if (running) {
          line = "She did not want a public post. The migration is now part of her Staff promotion case. Public thank-yous: still 0, and that is her choice.";
          label = "Settled, her way";
          tone = "better";
        } else {
          line = "Four major fixes, still no public thank-you.";
        }
        break;
      }
      case "sig-day3-justice": {
        if (actedBy(d, 7)) {
          line =
            week >= 9
              ? "Calibration approved a pay adjustment from 1 March. The Lead title was not approved and goes to the July round. Figures are in your dashboard."
              : "Her case is with HR; calibration decides after 22 January.";
          tone = week >= 9 ? "better" : "steady";
          label = week >= 9 ? "Partly" : undefined;
        } else if (d.kind === "acted") {
          line = "The case came after the 22 January deadline and waits for July. The talk with the VP is booked.";
          label = "Too late";
          tone = "worse";
        } else {
          line = happened(CALIBRATION_DATE) ? "Calibration closed on 22 January without a case for Elena." : "";
          tone = "worse";
          label = "Deadline missed";
        }
        break;
      }
      case "sig-day3-goals": {
        if (events.boardMismatch && happened("2027-01-21")) {
          line = "The board deck of 20 January showed 412 active clinics on one slide and 377 on another, and the board asked why.";
          if (d.kind === "acted") line += " The definition has been settled since.";
          tone = "worse";
          label = "Went wrong";
        } else {
          line = "The board got one number, and the duplicate work has stopped.";
          tone = "better";
        }
        break;
      }
      case "sig-day4-climate": {
        const c = trendChange(trend("top2-voice"), raisedWeek, week);
        line = c.text;
        tone = "steady";
        if (running) {
          line += " Habits take longer than three weeks.";
          label = "Too early to tell";
        }
        break;
      }
      case "sig-day4-transfer": {
        line = "Samir had been using his course since mid-January, just without a ticket. Manager Agent was wrong.";
        label = "False alarm";
        break;
      }
    }

    items.push({ signalId, raisedDay, raisedWeek, topic: FOLLOW_UP_TOPIC[signalId], line, decision: describeDecision(d), tone, label });
  }
  return items;
}

/**
 * What the agent noticed at this checkpoint and chose not to raise. A nudge only works if most
 * things stay out of the inbox, so the restraint is worth showing.
 */
export function buildHeldBack(world: WorldState): HeldBackItem[] {
  const voice = world.metricTrends.find((t) => t.id === "top2-voice");
  const wait = world.chatActivity.find((c) => c.employeeId === "david")!.unansweredQuestionsWaitHoursAvg;
  const samir = world.learningActivity.find((l) => l.employeeId === "samir");
  const pay = world.employees.filter((e) => e.id !== "elena").map((e) => Math.round(e.compaRatio * 100));
  const queues = world.deliveryMetrics.filter((d) => d.employeeId !== "priya").map((d) => d.blockingReviewsOwned);
  const workload = world.engagementSurvey.find((s) => s.domainId === "collaborative_overload" && s.year === 2026)!;

  switch (world.day) {
    case 1:
      return [
        {
          noticed: `Two people write ${trendValueAt(voice, world.week)}% of the team channel, up from ${voice?.reference?.value}%.`,
          reason: "It changed only three weeks ago, after one tense retro. If it lasts beyond the next one, you will hear about it.",
        },
        {
          noticed: `David's questions wait ${wait.toFixed(0)} hours for an answer.`,
          reason: "He is in his fourth week, and slow starts often sort themselves out. Checking again in two weeks.",
        },
      ];
    case 2:
      return [
        {
          noticed: `Two people still write ${trendValueAt(voice, world.week)}% of the team channel.`,
          reason: "One retro is not a pattern. The next one is on 27 January.",
        },
        {
          noticed: `Everyone except Priya has between ${Math.min(...queues)} and ${Math.max(...queues)} blocking reviews a week.`,
          reason: "An ordinary spread for these roles. There is nothing to act on.",
        },
      ];
    case 3:
      return [
        {
          noticed: `Samir finished a course ${Math.round(samir?.weeksSinceCompletion ?? 4)} weeks ago and has no matching ticket.`,
          reason: "Too soon to say anything, with the holidays in between.",
        },
        { noticed: `The rest of the team is paid between ${Math.min(...pay)}% and ${Math.max(...pay)}% of their band midpoints.`, reason: "In line with ratings and time in role." },
      ];
    case 4:
      return [
        {
          noticed: "Some people write very little in the team channel.",
          reason: "Being quiet is not a problem in itself. Manager Agent will not tell you who it is.",
        },
        {
          noticed: `The survey score for workload fell to ${workload.teamMean.toFixed(1)}.`,
          reason: `Only ${workload.respondents} people answered, and Priya's queue, the part you can act on, is already on your list.`,
        },
      ];
    default:
      return [];
  }
}

/**
 * Before and after, next to what would have happened without the step. The simulator can compute the
 * second line because it knows the drift path; a real company would need a comparable group.
 */
export function buildQuarterReview(world: WorldState, actions: RecordedAction[]): ReviewRow[] {
  if (world.day < 5) return [];
  const rows: Array<[signalId: string, trendId: string]> = [
    ["sig-day1-overload", "priya-reviews"],
    ["sig-day2-onboarding", "david-wait"],
    ["sig-day1-mirror", "marcus-cc"],
    ["sig-day4-climate", "top2-voice"],
  ];
  return rows.map(([signalId, trendId]) => {
    const t = world.metricTrends.find((x) => x.id === trendId)!;
    const d = getDecision(actions, signalId, world.week);
    const start = trendValueAt(t, weekOfCheckpoint(SIGNAL_CHECKPOINT[signalId]));
    const now = trendValueAt(t, world.week);
    const n = (v: number) => v.toFixed(t.decimals);
    const unit = t.unit === "%" ? "percentage points" : t.unit === "h" ? "hours" : t.unit;
    const from = t.unit === "%" ? `${n(start)}%` : n(start);
    const to = (v: number) => formatTrendValue(t, v).replace(/ h$/, " hours");
    const without = t.withoutStep?.[t.withoutStep.length - 1]?.value;
    const change = Math.abs(start - now);
    let text: string;
    if (without === undefined) {
      text =
        change / start < 0.1
          ? `You took no step, and it stayed about the same: ${from} then, ${to(now)} now.`
          : `You took no step, and it still went from ${from} to ${to(now)}. Had you acted, it would have been easy to take the credit.`;
    } else if (signalId === "sig-day4-climate") {
      text = `From ${from} to ${to(now)} in three weeks. That is too small a change to tell from ordinary variation.`;
    } else if (Math.abs(start - without) / start < 0.1) {
      text = `From ${from} to ${to(now)}. Without your step it would be at ${to(without)}, so the change is yours.`;
    } else {
      text = `From ${from} to ${to(now)}, which looks like ${n(change)} ${unit}. It would have dropped to ${n(without)} anyway, so your step is worth ${n(Math.abs(without - now))}.`;
    }
    return { signalId, trendId, topic: FOLLOW_UP_TOPIC[signalId], acted: d.kind === "acted", text };
  });
}
