import { createBaseWorld } from "./syntheticWorld";
import { addDays, daysBetween, getCheckpoint, weekOfCheckpoint } from "./timeline";
import type { ActionType, EmailThreadRecord, MetricTrend, RecordedAction, WorldState } from "./types";

/**
 * How the simulated quarter unfolds.
 *
 * Every time-varying number is a function of the quarter week. Without a decision a
 * metric follows its "drift" path (most problems slowly get worse). Once the manager
 * approves a step, the metric moves from wherever it had drifted to towards a target
 * over a few weeks: calendar changes are fast, behaviour (after-hours work, who speaks
 * up) is slow. Choosing the softer "adapt" option starts one week later, because it
 * begins with a conversation. Snooze and dismiss leave the drift path untouched.
 */

export type DecisionKind = "acted" | "snoozed" | "dismissed" | "none";

export interface Decision {
  kind: DecisionKind;
  actionType: ActionType | null;
  /** Quarter week in which the decision was recorded. */
  decidedWeek: number | null;
  /** Quarter week from which the approved step starts to change the numbers. */
  effectStart: number | null;
}

const NO_DECISION: Decision = { kind: "none", actionType: null, decidedWeek: null, effectStart: null };

export function getDecision(actions: RecordedAction[], signalId: string, asOfWeek = 12): Decision {
  const a = actions.find((x) => x.signalId === signalId);
  if (!a) return NO_DECISION;
  const decidedWeek = weekOfCheckpoint(a.day);
  if (decidedWeek > asOfWeek) return NO_DECISION;
  if (a.actionType === "approve") return { kind: "acted", actionType: a.actionType, decidedWeek, effectStart: decidedWeek };
  if (a.actionType === "adapt") return { kind: "acted", actionType: a.actionType, decidedWeek, effectStart: decidedWeek + 1 };
  return { kind: a.actionType === "snooze" ? "snoozed" : "dismissed", actionType: a.actionType, decidedWeek, effectStart: null };
}

/** True when an approved step started no later than `week`. */
export function actedBy(d: Decision, week: number): boolean {
  return d.kind === "acted" && d.effectStart !== null && d.effectStart <= week;
}

function progress(d: Decision, week: number, rampWeeks: number): number {
  if (d.kind !== "acted" || d.effectStart === null || week <= d.effectStart) return 0;
  return Math.min(1, (week - d.effectStart) / rampWeeks);
}

const round1 = (v: number) => Math.round(v * 10) / 10;

function fromHistory(history: number[], firstWeek: number, week: number): number {
  const idx = Math.min(history.length - 1, Math.max(0, week - firstWeek));
  return history[idx];
}

// ---------------------------------------------------------------------------
// Metric definitions
// ---------------------------------------------------------------------------

interface MetricSpec {
  id: string;
  signalId: string;
  firstWeek: number;
  /** Value without any decision ("drift"), including the weeks before the quarter. */
  drift: (week: number) => number;
  target: number;
  rampWeeks: number;
  decimals: number;
  trend?: {
    label: string;
    unit: string;
    betterWhen: "lower" | "higher";
    reference?: { label: string; value: number };
  };
}

const SPECS: MetricSpec[] = [
  // --- Collaborative overload (Week 1) -------------------------------------
  {
    id: "priya-after-hours",
    signalId: "sig-day1-overload",
    firstWeek: -10,
    drift: (w) =>
      w <= 1
        ? fromHistory([2.4, 2.5, 2.5, 2.6, 2.8, 3.1, 3.6, 4.2, 4.9, 5.5, 5.9, 6.2], -10, w)
        : Math.min(9, 6.2 + 0.25 * (w - 1)),
    target: 2.4,
    rampWeeks: 4,
    decimals: 1,
    // Internal only: after-hours activity qualifies the signal but is never shown as hours.
  },
  {
    id: "priya-reviews",
    signalId: "sig-day1-overload",
    firstWeek: -10,
    drift: (w) =>
      w <= 1
        ? fromHistory([7, 7, 8, 8, 8, 9, 9, 10, 10, 11, 11, 12], -10, w)
        : Math.min(15, Math.round(12 + 0.2 * (w - 1))),
    target: 6,
    rampWeeks: 2,
    decimals: 0,
    trend: {
      label: "Blocking reviews waiting on Priya each week",
      unit: "reviews",
      betterWhen: "lower",
      reference: { label: "Team median", value: 2 },
    },
  },
  { id: "meiling-reviews", signalId: "sig-day1-overload", firstWeek: 1, drift: () => 4, target: 7, rampWeeks: 2, decimals: 0 },
  { id: "hannah-reviews", signalId: "sig-day1-overload", firstWeek: 1, drift: () => 3, target: 6, rampWeeks: 2, decimals: 0 },
  {
    id: "priya-b2b",
    signalId: "sig-day1-overload",
    firstWeek: 1,
    drift: (w) => (w <= 1 ? 14.5 : Math.min(18, 14.5 + 0.3 * (w - 1))),
    target: 7,
    rampWeeks: 2,
    decimals: 1,
  },
  {
    id: "priya-focus",
    signalId: "sig-day1-overload",
    firstWeek: 1,
    drift: (w) => (w <= 1 ? 1.4 : Math.max(0.9, 1.4 - 0.05 * (w - 1))),
    target: 3.4,
    rampWeeks: 3,
    decimals: 1,
  },
  {
    id: "priya-meetings",
    signalId: "sig-day1-overload",
    firstWeek: 1,
    drift: (w) => (w <= 1 ? 23.5 : Math.min(26, 23.5 + 0.2 * (w - 1))),
    target: 16.5,
    rampWeeks: 2,
    decimals: 1,
  },
  {
    id: "priya-inbound",
    signalId: "sig-day1-overload",
    firstWeek: 1,
    drift: (w) => (w <= 1 ? 49 : Math.min(60, 49 + (w - 1))),
    target: 29,
    rampWeeks: 4,
    decimals: 0,
  },
  { id: "priya-wip", signalId: "sig-day1-overload", firstWeek: 1, drift: () => 9, target: 6, rampWeeks: 2, decimals: 0 },

  // --- Manager mirror (Week 1) ----------------------------------------------
  { id: "marcus-attend", signalId: "sig-day1-mirror", firstWeek: 1, drift: () => 78, target: 26, rampWeeks: 1, decimals: 0 },
  {
    id: "marcus-cc",
    signalId: "sig-day1-mirror",
    firstWeek: -10,
    drift: (w) =>
      w <= 1
        ? fromHistory([31, 33, 36, 40, 44, 48, 52, 55, 58, 61, 63, 64], -10, w)
        : Math.min(72, Math.round(64 + 0.7 * (w - 1))),
    target: 18,
    rampWeeks: 3,
    decimals: 0,
    trend: {
      label: "Marcus's emails to you that are routine CCs",
      unit: "%",
      betterWhen: "lower",
      reference: { label: "Team median", value: 21 },
    },
  },
  { id: "hannah-voice", signalId: "sig-day1-mirror", firstWeek: 1, drift: () => 6, target: 11, rampWeeks: 6, decimals: 0 },
  { id: "hannah-msgs", signalId: "sig-day1-mirror", firstWeek: 1, drift: () => 44, target: 68, rampWeeks: 6, decimals: 0 },

  // --- Remote onboarding (Week 3) -------------------------------------------
  {
    id: "david-wait",
    signalId: "sig-day2-onboarding",
    firstWeek: -3, // David joined on 10 Nov 2026
    drift: (w) =>
      w <= 3
        ? fromHistory([6.0, 9.5, 12.8, 14.9, 16.0, 17.8, 19.4], -3, w)
        : Math.min(23, 19.4 + 0.6 * (w - 3)),
    target: 3.2,
    rampWeeks: 3,
    decimals: 1,
    trend: {
      label: "David's wait for answers in #analytics-help",
      unit: "h",
      betterWhen: "lower",
      reference: { label: "Team average", value: 2.6 },
    },
  },
  {
    id: "david-msgs",
    signalId: "sig-day2-onboarding",
    firstWeek: -3,
    drift: (w) => (w <= 3 ? Math.round((31 * (w + 4)) / 7) : Math.max(18, 31 - 2 * (w - 3))),
    target: 46,
    rampWeeks: 3,
    decimals: 0,
  },

  // --- Psychological safety (Week 9) ----------------------------------------
  {
    id: "top2-voice",
    signalId: "sig-day4-climate",
    firstWeek: -10,
    drift: (w) => {
      if (w <= 1) return fromHistory([34, 35, 34, 36, 35, 35, 34, 36, 46, 47, 48, 48], -10, w);
      if (w < 8) return w % 2 === 0 ? 49 : 48;
      return 52; // the Q4 retro (27 Jan) repeats the pattern
    },
    target: 37,
    rampWeeks: 6,
    decimals: 0,
    trend: {
      label: "Share of team-channel messages from the 2 most vocal people",
      unit: "%",
      betterWhen: "lower",
      reference: { label: "Pre-Q3 level", value: 34 },
    },
  },
  { id: "hannah-voice-climate", signalId: "sig-day4-climate", firstWeek: 1, drift: () => 6, target: 12, rampWeeks: 6, decimals: 0 },
  { id: "samir-voice", signalId: "sig-day4-climate", firstWeek: 1, drift: () => 7, target: 11, rampWeeks: 6, decimals: 0 },
  { id: "david-voice", signalId: "sig-day4-climate", firstWeek: 1, drift: () => 5, target: 9, rampWeeks: 6, decimals: 0 },
];

const SPEC_BY_ID = new Map(SPECS.map((s) => [s.id, s]));

function metricAt(spec: MetricSpec, week: number, actions: RecordedAction[], asOfWeek: number): number {
  const d = getDecision(actions, spec.signalId, asOfWeek);
  const p = progress(d, week, spec.rampWeeks);
  const raw = p === 0 ? spec.drift(week) : spec.drift(d.effectStart!) + (spec.target - spec.drift(d.effectStart!)) * p;
  const f = 10 ** spec.decimals;
  return Math.round(raw * f) / f;
}

/** Value of a metric at a quarter week, given the decisions recorded up to `asOfWeek`. */
export function metricValue(id: string, week: number, actions: RecordedAction[], asOfWeek = week): number {
  const spec = SPEC_BY_ID.get(id);
  if (!spec) throw new Error(`Unknown metric ${id}`);
  return metricAt(spec, week, actions, asOfWeek);
}

function buildTrends(actions: RecordedAction[], asOfWeek: number): MetricTrend[] {
  return SPECS.filter((s) => s.trend).map((spec) => {
    const points: MetricTrend["points"] = [];
    for (let w = spec.firstWeek; w <= asOfWeek; w++) {
      points.push({ week: w, value: metricAt(spec, w, actions, asOfWeek) });
    }
    const d = getDecision(actions, spec.signalId, asOfWeek);
    return {
      id: spec.id,
      label: spec.trend!.label,
      unit: spec.trend!.unit,
      decimals: spec.decimals,
      betterWhen: spec.trend!.betterWhen,
      points,
      reference: spec.trend!.reference,
      decisionWeek: d.kind === "acted" && d.effectStart !== null && d.effectStart <= asOfWeek ? d.effectStart : undefined,
    };
  });
}

// ---------------------------------------------------------------------------
// Consequences that show up later in the quarter when a signal is left alone
// ---------------------------------------------------------------------------

export interface QuarterEvents {
  freshnessIncident: boolean; // 6 Jan: retry orchestrator outage while its only owner is out
  boardMismatch: boolean; // 20 Jan: board deck ships two Active Clinic numbers
  calibrationMissed: boolean; // 22 Jan: calibration closes without a packet for Elena
  elenaMobility: boolean; // 15 Feb: Elena applies for a Lead role elsewhere
  davidPartialRamp: boolean; // 9 Feb: David's Day-90 review says "partially ramped"
}

/** Which consequences happen in this quarter, judged by the decisions recorded up to `asOfWeek`. */
export function quarterEvents(actions: RecordedAction[], asOfWeek: number): QuarterEvents {
  const dec = (id: string) => getDecision(actions, id, asOfWeek);
  return {
    freshnessIncident: !actedBy(dec("sig-day1-overload"), 4),
    boardMismatch: !actedBy(dec("sig-day3-goals"), 7),
    calibrationMissed: !actedBy(dec("sig-day3-justice"), 7),
    elenaMobility: !actedBy(dec("sig-day3-justice"), 10),
    davidPartialRamp: !actedBy(dec("sig-day2-onboarding"), 8),
  };
}

function consequenceEmails(events: QuarterEvents, managerName: string): EmailThreadRecord[] {
  const out: EmailThreadRecord[] = [];
  if (events.freshnessIncident) {
    out.push({
      id: "em-cons-1",
      date: "2027-01-08 11:30",
      from: "VP Engineering (Jonas Weber)",
      to: [managerName],
      cc: ["Clinical Data Platform"],
      subject: "Incident review: clinical warehouse freshness breach (9h)",
      snippet:
        "The retry orchestrator stalled on Wednesday while Priya was out and nobody else could restart it safely. Freshness dropped to 99.6% for the month. Can we get a second owner trained?",
      sentAfterHours: false,
      responseLatencyHours: 2.0,
      managerCcFlag: false,
      tags: ["consequence", "bus-factor"],
    });
  }
  if (events.boardMismatch) {
    out.push({
      id: "em-cons-2",
      date: "2027-01-21 08:50",
      from: "Head of Finance (Martin Král)",
      to: [managerName, "VP Product (Claire Meyer)"],
      cc: ["Elena Vasquez", "Tomas Novak"],
      subject: "Board question: why two different Active Clinic numbers?",
      snippet:
        "A board member asked why Active Clinics read 412 on the Product slide and 377 on ours. We need one definition before the Q1 deck.",
      sentAfterHours: false,
      responseLatencyHours: 1.5,
      managerCcFlag: false,
      tags: ["consequence", "goal-conflict"],
    });
  }
  if (events.calibrationMissed) {
    out.push({
      id: "em-cons-3",
      date: "2027-01-25 09:05",
      from: "HRBP (Petra Dvořáková)",
      to: [managerName],
      cc: [],
      subject: "Q1 calibration closed — summary for your team",
      snippet:
        "Calibration closed on Jan 22. We received no off-cycle pay or promotion packets from your team; the next window opens in July.",
      sentAfterHours: false,
      responseLatencyHours: 6.0,
      managerCcFlag: false,
      tags: ["consequence", "comp-cycle"],
    });
  }
  if (events.elenaMobility) {
    out.push({
      id: "em-cons-4",
      date: "2027-02-15 14:20",
      from: "HRBP (Petra Dvořáková)",
      to: [managerName],
      cc: [],
      subject: "Internal mobility notice: Elena Vasquez",
      snippet:
        "Per our internal mobility policy, a heads-up: Elena Vasquez applied for the Lead Product Analyst role in the Data Platform org. Happy to talk through a retention conversation.",
      sentAfterHours: false,
      responseLatencyHours: 3.0,
      managerCcFlag: false,
      tags: ["consequence", "hris"],
    });
  }
  if (events.davidPartialRamp) {
    out.push({
      id: "em-cons-5",
      date: "2027-02-09 10:00",
      from: "HRBP (Petra Dvořáková)",
      to: [managerName],
      cc: [],
      subject: "David Okafor — Day-90 onboarding review",
      snippet:
        "David's Day-90 readiness came back as 'partially ramped': strong on SQL, but few working contacts in Clinical Ops and Product. Suggest extending his onboarding plan by 30 days.",
      sentAfterHours: false,
      responseLatencyHours: 4.0,
      managerCcFlag: false,
      tags: ["consequence", "onboarding"],
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// World at a checkpoint
// ---------------------------------------------------------------------------

/**
 * Reconstructs the simulated world at a checkpoint: ages the seed to that week,
 * hides records dated after it, applies drift and the manager's recorded decisions.
 */
export function buildWorldForSession(managerName: string, currentDay: number, actions: RecordedAction[]): WorldState {
  const world = JSON.parse(JSON.stringify(createBaseWorld(managerName, currentDay))) as WorldState;
  const cp = getCheckpoint(currentDay);
  const w = cp.week;
  const asOf = cp.date;
  const m = (id: string) => metricValue(id, w, actions, w);
  const dec = (id: string) => getDecision(actions, id, w);
  const decisionDate = (d: Decision) => addDays(asOf, -7 * (w - (d.decidedWeek ?? w)));

  const emp = (id: string) => world.employees.find((e) => e.id === id)!;
  const cal = (id: string) => world.calendarMetrics.find((c) => c.employeeId === id)!;
  const chat = (id: string) => world.chatActivity.find((c) => c.employeeId === id)!;
  const del = (id: string) => world.deliveryMetrics.find((x) => x.employeeId === id)!;

  const overload = dec("sig-day1-overload");
  const mirror = dec("sig-day1-mirror");
  const onboarding = dec("sig-day2-onboarding");
  const recognition = dec("sig-day2-recognition");
  const justice = dec("sig-day3-justice");
  const goals = dec("sig-day3-goals");
  const climate = dec("sig-day4-climate");
  const transfer = dec("sig-day4-transfer");
  const events = quarterEvents(actions, w);

  // --- Time passes for everyone ----------------------------------------------
  const daysElapsed = (w - 1) * 7;
  const monthsElapsed = Math.floor(daysElapsed / 30.4);
  for (const e of world.employees) {
    if (e.id === "david") continue;
    e.companyTenureYears = Number((e.companyTenureYears + daysElapsed / 365).toFixed(1));
    e.positionTenureMonths += monthsElapsed;
    if (e.lastPromotionMonthsAgo !== null) e.lastPromotionMonthsAgo += monthsElapsed;
  }
  const david = emp("david");
  david.onboardingDay = 28 + daysElapsed;
  david.companyTenureYears = Number((david.onboardingDay / 365).toFixed(2));
  david.positionTenureMonths = Math.max(1, Math.round(david.onboardingDay / 30.4));

  // --- Only what has happened by the checkpoint is visible -------------------
  const happened = (date: string) => date.slice(0, 10) <= asOf;
  world.emailThreads = [...world.emailThreads, ...consequenceEmails(events, world.managerName)].filter((t) => happened(t.date));
  world.chatExcerpts = world.chatExcerpts.filter((c) => happened(c.date));
  world.socialPosts = world.socialPosts.filter((p) => happened(p.date));
  world.calendarEvents = world.calendarEvents
    .filter((ev) => ev.date <= addDays(asOf, 7))
    .map((ev) => (ev.status === "upcoming" && ev.date < asOf ? { ...ev, status: "completed" as const } : ev));
  world.learningActivity = world.learningActivity
    .filter((l) => happened(l.completedDate))
    .map((l) => ({ ...l, weeksSinceCompletion: round1(daysBetween(l.completedDate, asOf) / 7) }));

  // --- Collaborative overload (Priya) ---------------------------------------
  const priyaChat = chat("priya");
  priyaChat.afterHoursHoursPerWeek = m("priya-after-hours");
  priyaChat.afterHoursDeltaPct = Math.round(((priyaChat.afterHoursHoursPerWeek - 2.6) / 2.6) * 100);
  priyaChat.inboundHelpMentions30d = m("priya-inbound");
  const priyaCal = cal("priya");
  priyaCal.backToBackHoursPerWeek = m("priya-b2b");
  priyaCal.dailyFocusBlockHours = m("priya-focus");
  priyaCal.weeklyMeetingHours = m("priya-meetings");
  del("priya").activeWipItems = m("priya-wip");
  del("priya").blockingReviewsOwned = m("priya-reviews");
  del("meiling").blockingReviewsOwned = m("meiling-reviews");
  del("hannah").blockingReviewsOwned = m("hannah-reviews");
  const totalReviews = world.deliveryMetrics.reduce((s, r) => s + r.blockingReviewsOwned, 0);
  for (const r of world.deliveryMetrics) {
    r.shareOfTeamBlockingReviewsPct = totalReviews > 0 ? Math.round((r.blockingReviewsOwned / totalReviews) * 100) : 0;
  }

  const okr2 = world.teamGoals.find((g) => g.id === "okr-2");
  if (overload.kind === "acted") {
    const rotationLive = progress(overload, w, 2) >= 0.5;
    if (rotationLive) {
      const extEng = world.collaborationEdges.find((e) => e.fromId === "ext-eng" && e.toId === "priya");
      if (extEng) extEng.weight = 5;
      world.collaborationEdges.push({
        fromId: "ext-eng",
        fromName: "Platform Eng",
        toId: "meiling",
        toName: "Mei-Ling Zhou",
        toExternalTeam: "Platform Eng",
        weight: 5,
        direction: "inbound_help",
      });
    }
    if (okr2) {
      okr2.status = rotationLive ? "on_track" : "at_risk";
      okr2.clarityScore = rotationLive ? 4.4 : 3.8;
      okr2.conflictNote = rotationLive
        ? "Review rotation running with Mei-Ling & Hannah; Mei-Ling paired on the retry orchestrator."
        : `Review rotation agreed in Week ${overload.decidedWeek}; it starts next week.`;
    }
    world.calendarEvents.unshift({
      id: "cal-act-1",
      date: decisionDate(overload),
      title: "Protected Deep-Work Block & PR Triage Rotation (Priya → Mei-Ling / Hannah)",
      participants: [world.managerName, "Priya Nair", "Mei-Ling Zhou", "Hannah Lindqvist"],
      type: "focus_block",
      status: decisionDate(overload) < asOf ? "completed" : "upcoming",
      note: `Added by you via Manager Agent in Week ${overload.decidedWeek}.`,
    });
  } else if (okr2 && events.freshnessIncident && w >= 6) {
    okr2.clarityScore = 3.4;
    okr2.conflictNote =
      "Freshness fell to 99.6% after a 9-hour retry-orchestrator outage on Jan 6 while its only owner was out; still only one person can run it.";
  }

  // --- Manager mirror (Marcus & Hannah) --------------------------------------
  const marcusCal = cal("marcus");
  marcusCal.managerAttendedRoutineMeetingsPct = m("marcus-attend");
  marcusCal.managerCcOutboundEmailsPct = m("marcus-cc");
  const hannahCal = cal("hannah");
  if (mirror.kind === "acted" && mirror.effectStart !== null && w > mirror.effectStart) {
    hannahCal.oneOnOnesCompletedLast4Weeks = Math.min(4, 2 + (w - mirror.effectStart));
  }
  hannahCal.oneOnOnesCancelledByManager = 4 - hannahCal.oneOnOnesCompletedLast4Weeks;
  chat("hannah").publicChannelMessages30d = m("hannah-msgs");
  if (mirror.kind === "acted") {
    world.calendarEvents.unshift({
      id: "cal-act-2",
      date: addDays(decisionDate(mirror), 1),
      title: `Protected Needs-Focused 1:1 — ${world.managerName} & Hannah Lindqvist`,
      participants: [world.managerName, "Hannah Lindqvist"],
      type: "1:1",
      status: addDays(decisionDate(mirror), 1) < asOf ? "completed" : "upcoming",
      note: "Recurring Tuesday slot; you stepped back from Marcus's routine Intake Squad syncs.",
    });
  }

  // --- Remote onboarding (David) ---------------------------------------------
  const davidChat = chat("david");
  davidChat.unansweredQuestionsWaitHoursAvg = m("david-wait");
  davidChat.publicChannelMessages30d = m("david-msgs");
  const okr4 = world.teamGoals.find((g) => g.id === "okr-4");
  if (onboarding.kind === "acted") {
    if (onboarding.effectStart !== null && w > onboarding.effectStart) {
      world.collaborationEdges.push(
        {
          fromId: "david",
          fromName: "David Okafor",
          toId: "ext-clin",
          toName: "Clinical Ops",
          toExternalTeam: "Clinical Ops",
          weight: 4,
          direction: "cross_team_bridge",
        },
        { fromId: "david", fromName: "David Okafor", toId: "tomas", toName: "Tomas Novak", weight: 5, direction: "peer_collab" }
      );
    }
    if (okr4) {
      okr4.status = "on_track";
      okr4.clarityScore = 4.3;
      okr4.conflictNote = "Tomas assigned as peer buddy; Clinical Ops & Product onboarding intros booked.";
    }
  } else if (okr4) {
    okr4.conflictNote = `Compliance completed, but cross-functional Clinical Ops introductions and peer shadowing are unscheduled at Day ${david.onboardingDay}.`;
    if (events.davidPartialRamp && happened("2027-02-09")) {
      okr4.clarityScore = 2.6;
      okr4.conflictNote = "Day-90 review: 'partially ramped'. Onboarding plan extended by 30 days.";
    }
  }

  // --- Recognition (Mei-Ling) -------------------------------------------------
  if (recognition.kind === "acted" && recognition.decidedWeek !== null) {
    const meilingDel = del("meiling");
    meilingDel.publicRecognitionsQuarter = w >= recognition.decidedWeek + 3 ? 2 : 1;
    world.socialPosts.unshift({
      id: "soc-act-1",
      date: addDays(decisionDate(recognition), 1),
      author: world.managerName,
      channel: "Viva Engage · #wins-and-kudos",
      category: "recognition",
      mentionedEmployees: ["Mei-Ling Zhou"],
      workModeOfRecognized: "Remote",
      excerpt:
        "Task-specific shoutout to @Mei-Ling Zhou: her zero-downtime migration of the clinical billing & ingestion tables cut nightly failure alerts by 62% across all EU clinics.",
      reactions: 29,
    });
  }

  // --- Fairness (Elena) --------------------------------------------------------
  if (justice.kind === "acted" && justice.decidedWeek !== null) {
    const elena = emp("elena");
    const skipDate = addDays(decisionDate(justice), 3);
    if (skipDate <= asOf) elena.skipLevelMeetingsLast9Months += 1;
    // A packet submitted before the Jan 22 deadline is decided in calibration and approved from Week 9.
    if (actedBy(justice, 7) && w >= 9) {
      elena.salaryEur = 81600;
      elena.compaRatio = 0.96;
    }
    world.calendarEvents.unshift({
      id: "cal-act-3",
      date: skipDate,
      title: "Skip-Level Career & Scope Discussion — Elena Vasquez + VP Data",
      participants: ["Elena Vasquez", "VP Data", world.managerName],
      type: "skip_level",
      status: skipDate < asOf ? "completed" : "upcoming",
      note: actedBy(justice, 7)
        ? "Booked alongside the HRBP Q1 calibration packet (target 0.96 of band midpoint)."
        : "Booked after the Jan 22 calibration deadline; the pay case goes to the July cycle.",
    });
    world.emailThreads.unshift({
      id: "em-act-1",
      date: `${addDays(decisionDate(justice), 1)} 10:15`,
      from: world.managerName,
      to: ["HRBP (Petra Dvořáková)"],
      cc: [],
      subject: "Pay & Lead Scope Calibration — Elena Vasquez",
      snippet: actedBy(justice, 7)
        ? "Submitting a compa-ratio adjustment & Lead Product Analyst progression review before the Jan 22 deadline."
        : "Submitting a compa-ratio adjustment & Lead progression case for the July calibration window.",
      sentAfterHours: false,
      responseLatencyHours: 1.0,
      managerCcFlag: false,
      tags: ["comp-cycle", "justice-action"],
    });
  }

  // --- Conflicting goals (Active Clinic KPI) ------------------------------------
  const okr1 = world.teamGoals.find((g) => g.id === "okr-1");
  const conflictStarted = happened("2027-01-06");
  if (okr1) {
    if (!conflictStarted) {
      okr1.status = "on_track";
      okr1.clarityScore = 3.8;
      okr1.conflictNote = "Draft reconciliation table in review; Q4 board deck due Jan 20.";
    } else if (goals.kind === "acted") {
      okr1.status = "aligned";
      okr1.clarityScore = 4.4;
      okr1.conflictNote =
        "Product/Finance agreed: 30-day billed clinic = canonical board metric; 7-day sign-off = secondary onboarding leading KPI.";
    } else if (events.boardMismatch && happened("2027-01-21")) {
      okr1.clarityScore = 2.0;
      okr1.conflictNote = "Board deck shipped Jan 20 with two different Active Clinic numbers; the board asked Finance why.";
    }
  }
  const duplicateWork = conflictStarted && !(goals.kind === "acted" && goals.effectStart !== null && w > goals.effectStart);
  del("elena").duplicateMetricWorkFlag = duplicateWork;
  del("tomas").duplicateMetricWorkFlag = duplicateWork;

  // --- Voice climate -------------------------------------------------------------
  const top2 = m("top2-voice");
  const voice: Record<string, number> = {
    hannah: Math.max(m("hannah-voice"), m("hannah-voice-climate")),
    samir: m("samir-voice"),
    david: m("david-voice"),
  };
  voice.priya = Math.round((top2 * 27) / 48);
  voice.elena = top2 - voice.priya;
  const flex: Array<[string, number]> = [
    ["marcus", 14],
    ["meiling", 9],
    ["tomas", 11],
  ];
  const remaining = 100 - top2 - voice.hannah - voice.samir - voice.david;
  const flexTotal = flex.reduce((s, [, v]) => s + v, 0);
  let assigned = 0;
  for (const [id, base] of flex.slice(1)) {
    voice[id] = Math.round((remaining * base) / flexTotal);
    assigned += voice[id];
  }
  voice.marcus = remaining - assigned;
  for (const row of world.chatActivity) {
    if (voice[row.employeeId] !== undefined) row.voiceSharePct = voice[row.employeeId];
  }
  if (climate.kind === "acted") {
    const retroDate = addDays(decisionDate(climate), 3);
    world.calendarEvents.unshift({
      id: "cal-act-4",
      date: retroDate,
      title: "Blameless Retro Reset & Rotating Devil's-Advocate Norm",
      participants: [world.managerName, "All 8 Direct Reports"],
      type: "team_sync",
      status: retroDate < asOf ? "completed" : "upcoming",
      note: "Structured around Englmaier et al. (2024) needs-focused check-ins + system-focused post-mortem charter.",
    });
  }

  // --- Skill transfer & bus factor ---------------------------------------------
  if (transfer.kind === "acted" && transfer.effectStart !== null) {
    const samirLearn = world.learningActivity.find((l) => l.employeeId === "samir");
    if (samirLearn) samirLearn.appliedToLiveTicket = true;
    const okr3 = world.teamGoals.find((g) => g.id === "okr-3");
    if (okr3) okr3.conflictNote = "Samir co-owns the experiment design with Hannah as reviewer.";
    if (w >= transfer.effectStart + 3) {
      const pipe = emp("meiling").skills.find((s) => s.skill === "Data Pipeline Architecture");
      if (pipe) pipe.current = 4;
      const causal = emp("samir").skills.find((s) => s.skill === "Causal Experimentation");
      if (causal) causal.current = 3;
    }
  }

  world.metricTrends = buildTrends(actions, w);
  return world;
}
