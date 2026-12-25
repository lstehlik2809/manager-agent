import { describe, expect, it } from "vitest";
import { buildBrief, buildFollowUps, buildWorldForSession, detectSignalsUpToDay, SIGNAL_CHECKPOINT } from "./detector";
import { renderDailyEmail } from "./emailRenderer";
import { createBaseWorld } from "./syntheticWorld";
import type { ActionType, RecordedAction } from "./types";

const act = (signalId: string, day: number, actionType: ActionType): RecordedAction => ({
  signalId,
  day,
  actionType,
  actionId: `act-${signalId}`,
  actionLabel: actionType,
  createdAt: "2026-12-07T09:00:00Z",
});

/** Every nudge answered the same way in the week it arrives. */
const everyNudge = (actionType: ActionType) => Object.entries(SIGNAL_CHECKPOINT).map(([id, day]) => act(id, day, actionType));

const PATHS: Array<RecordedAction[]> = [[], everyNudge("approve"), everyNudge("adapt"), everyNudge("snooze"), everyNudge("dismiss")];

describe("Manager Agent synthetic world & deterministic detection engine", () => {
  it("initializes all 10 data sources with 8 direct reports and 5-year survey archive", () => {
    const world = createBaseWorld("Ludek", 1);
    expect(world.employees).toHaveLength(8);
    expect(world.calendarMetrics).toHaveLength(8);
    expect(world.chatActivity).toHaveLength(8);
    expect(world.deliveryMetrics).toHaveLength(8);
    expect(world.engagementSurvey).toHaveLength(40); // 8 dimensions * 5 years
    expect(world.emailThreads.length).toBeGreaterThanOrEqual(6);
    expect(world.learningCatalog.every((r) => r.url.startsWith("https://"))).toBe(true);
    expect(world.socialPosts.length).toBeGreaterThanOrEqual(5);
    expect(world.collaborationEdges.length).toBeGreaterThanOrEqual(10);
    expect(world.teamGoals.length).toBe(4);
  });

  it("maps the five briefs onto weeks 1, 3, 6, 9 and 12 of one quarter", () => {
    const weeks = [1, 2, 3, 4, 5].map((d) => buildWorldForSession("Alex", d, []).week);
    expect(weeks).toEqual([1, 3, 6, 9, 12]);
    const w1 = buildWorldForSession("Alex", 1, []);
    expect(w1.simulatedDateLabel).toContain("Week 1 of 12");
    // Records dated later in the quarter are not visible yet.
    expect(w1.emailThreads.some((t) => t.id === "em-103")).toBe(false);
    expect(buildWorldForSession("Alex", 3, []).emailThreads.some((t) => t.id === "em-103")).toBe(true);
    // David is Day 28 at the start of the quarter and Day 42 at the Week 3 brief.
    expect(w1.employees.find((e) => e.id === "david")!.onboardingDay).toBe(28);
    expect(buildWorldForSession("Alex", 2, []).employees.find((e) => e.id === "david")!.onboardingDay).toBe(42);
  });

  it("emits calibrated cross-source signals across all five briefs", () => {
    const world5 = buildWorldForSession("Alex", 5, []);
    const signals = detectSignalsUpToDay(world5, [], 5);
    expect(signals.filter((s) => s.day === 1)).toHaveLength(2);
    expect(signals.filter((s) => s.day === 2)).toHaveLength(2);
    expect(signals.filter((s) => s.day === 3)).toHaveLength(2);
    expect(signals.filter((s) => s.day === 4)).toHaveLength(2);
    expect(signals.filter((s) => s.day === 5)).toHaveLength(1);

    for (const sig of signals.filter((x) => x.day < 5)) {
      expect(sig.evidence.length).toBeGreaterThanOrEqual(2);
      expect(sig.alternativeExplanations.length).toBeGreaterThanOrEqual(1);
      expect(sig.privacyGuardrail.length).toBeGreaterThan(20);
      expect(sig.research.limit.length).toBeGreaterThan(20);
      expect(sig.actions.map((a) => a.type)).toEqual(["approve", "adapt", "snooze", "dismiss"]);
      if (sig.trendId) expect(world5.metricTrends.some((t) => t.id === sig.trendId)).toBe(true);
    }
  });

  it("answers all four reasons whenever a nudge is raised", () => {
    for (let day = 1; day <= 4; day++) {
      const { signals } = buildBrief("Alex", day, []);
      for (const sig of signals.filter((s) => s.day === day)) {
        expect(Object.values(sig.reasons!).every((r) => r.length > 10)).toBe(true);
      }
    }
  });

  it("moves numbers only in the weeks after a decision, and further the longer ago it was", () => {
    const reviews = (day: number, actions: RecordedAction[]) =>
      buildWorldForSession("Alex", day, actions).deliveryMetrics.find((d) => d.employeeId === "priya")!.blockingReviewsOwned;
    const early = [act("sig-day1-overload", 1, "approve")];
    expect(reviews(1, early)).toBe(12); // decided this week: nothing has changed yet
    expect(reviews(2, early)).toBeLessThan(12);
    expect(reviews(3, early)).toBeLessThan(reviews(2, early));
    // The gentler option starts a week later.
    expect(reviews(2, [act("sig-day1-overload", 1, "adapt")])).toBeGreaterThan(reviews(2, early));
  });

  it("does not claim success on the day of the decision, and tells the two steps apart", () => {
    for (const [id, day] of Object.entries(SIGNAL_CHECKPOINT)) {
      const after = (type: ActionType) => buildBrief("Alex", day, [act(id, day, type)]).signals.find((s) => s.id === id)!;
      expect(after("approve").severity).toBe("agreed");
      expect(after("adapt").severity).toBe("agreed");
      expect(after("adapt").title + after("adapt").summary).not.toBe(after("approve").title + after("approve").summary);
    }
  });

  it("changes the underlying data when steps are approved", () => {
    const updated = buildWorldForSession("Alex", 5, everyNudge("approve"));
    const priya = updated.deliveryMetrics.find((d) => d.employeeId === "priya")!;
    expect(priya.blockingReviewsOwned).toBe(5);
    // The work moved rather than vanished.
    expect(updated.deliveryMetrics.find((d) => d.employeeId === "meiling")!.blockingReviewsOwned).toBe(7);
    expect(updated.collaborationEdges.some((e) => e.fromId === "david" && Boolean(e.toExternalTeam))).toBe(true);
    const pipelineExperts = updated.employees.filter((e) =>
      e.skills.some((s) => s.skill === "Data Pipeline Architecture" && s.current >= 4)
    );
    expect(pipelineExperts).toHaveLength(2);
  });

  it("does not reward approving everything, nor punish every dismissal", () => {
    const approved = buildBrief("Alex", 5, everyNudge("approve"));
    expect(approved.followUps.filter((f) => f.tone === "better").length).toBeLessThan(8);
    expect(approved.followUps.find((f) => f.signalId === "sig-day3-justice")!.label).toBe("Partly");
    expect(approved.followUps.find((f) => f.signalId === "sig-day4-climate")!.label).toBe("Too early to tell");

    const dismissed = buildBrief("Alex", 5, everyNudge("dismiss"));
    const queue = dismissed.world.metricTrends.find((t) => t.id === "priya-reviews")!.points;
    expect(queue[queue.length - 1].value).toBeLessThan(12); // eases on its own after the release
    expect(dismissed.signals.at(-1)!.summary).toContain("you were right");
  });

  it("admits the false alarm about Samir on every path", () => {
    for (const actions of PATHS) {
      const { signals, followUps } = buildBrief("Alex", 5, actions);
      expect(signals.find((s) => s.id === "sig-day4-transfer")!.statusLabel).toBe("False alarm");
      expect(followUps.find((f) => f.signalId === "sig-day4-transfer")!.label).toBe("False alarm");
      // Not given away before it is known.
      const week9 = buildBrief("Alex", 4, actions.filter((a) => a.day < 4));
      expect(week9.signals.find((s) => s.id === "sig-day4-transfer")!.statusLabel).toBeUndefined();
    }
  });

  it("compares the outcome with the same quarter without the step", () => {
    const actions = everyNudge("approve");
    const { review, world } = buildBrief("Alex", 5, actions);
    const untouched = buildWorldForSession("Alex", 5, []);
    const last = (w: typeof world, id: string) => w.metricTrends.find((t) => t.id === id)!.points.at(-1)!.value;
    for (const t of world.metricTrends) expect(t.withoutStep!.at(-1)!.value).toBe(last(untouched, t.id));
    expect(review.find((r) => r.trendId === "priya-reviews")!.text).toBe(
      "From 12 to 5 reviews, which looks like 7 reviews. It would have dropped to 9 anyway, so your step is worth 4."
    );
    expect(buildBrief("Alex", 4, actions).review).toHaveLength(0);
  });

  it("lets unaddressed signals turn into later consequences", () => {
    const week6 = buildWorldForSession("Alex", 3, [act("sig-day1-overload", 1, "snooze")]);
    expect(week6.emailThreads.some((t) => t.id === "em-cons-1")).toBe(true); // pipeline outage

    const week12 = buildWorldForSession("Alex", 5, []);
    expect(week12.emailThreads.some((t) => t.id === "em-cons-4")).toBe(true); // Elena's internal application
    const followUps = buildFollowUps(week12, [], 5);
    expect(followUps).toHaveLength(8);
    expect(followUps.find((f) => f.signalId === "sig-day3-justice")!.tone).toBe("worse");

    // Acting on Elena's case before the Jan 22 deadline prevents both consequences.
    const handled = buildWorldForSession("Alex", 5, [act("sig-day3-justice", 3, "approve")]);
    expect(handled.emailThreads.some((t) => t.id === "em-cons-3" || t.id === "em-cons-4")).toBe(false);
    expect(handled.employees.find((e) => e.id === "elena")!.compaRatio).toBe(0.92);
  });

  const email = (day: number, name = "Alex", actions: RecordedAction[] = []) => {
    const { world, signals, followUps, heldBack } = buildBrief(name, day, actions);
    return renderDailyEmail({
      world,
      day,
      daySignals: signals.filter((s) => s.day === day),
      followUps,
      heldBackCount: heldBack.length,
      dashboardUrl: "https://example.com/s/tok123",
      unsubscribeUrl: "https://example.com/unsubscribe/tok123",
      cadenceLabel: "one quarter in 5 briefs, one a day",
    });
  };

  it("renders valid HTML and plain-text emails with deep links, follow-ups and unsubscribe links", () => {
    const week1 = email(1, "Alex <Manager>");
    expect(week1.subject).toContain("Week 1");
    expect(week1.html).toContain("Alex &lt;Manager&gt;");
    expect(week1.html).toContain("https://example.com/s/tok123?day=1&amp;signal=sig-day1-overload");
    expect(week1.html).toContain("https://example.com/unsubscribe/tok123");
    expect(week1.text).toContain("https://example.com/unsubscribe/tok123");
    expect(week1.text).toContain("Why now:");
    expect(week1.text).toContain("Also checked and left alone: 2 patterns.");
    expect(email(3).text).toContain("SINCE YOUR LAST BRIEF");
    expect(email(5).text).toContain("See the full review");
  });

  it("keeps pay figures out of every email", () => {
    for (const actions of PATHS) {
      for (let day = 1; day <= 5; day++) {
        const { subject, preheader, text, html } = email(day, "Alex", actions);
        expect([subject, preheader, text, html].join(" ")).not.toMatch(/compa-ratio|€|midpoint|8[0-9]%|9[0-9]%/i);
      }
    }
  });

  it("keeps personal-life details out of everything the agent says, on every path", () => {
    for (const actions of PATHS) {
      for (let day = 1; day <= 5; day++) {
        const { signals, followUps } = buildBrief("Alex", day, actions);
        const said = JSON.stringify([signals, followUps]);
        expect(said).not.toMatch(/off sick|sick leave|holiday leave/i);
        expect(said).not.toMatch(/disengagement/i);
        expect(JSON.stringify(followUps)).not.toMatch(/applied for/i);
      }
    }
  });

  it("holds no after-hours data and no hidden scores at all", () => {
    for (const actions of PATHS) {
      const brief = JSON.stringify(buildBrief("Alex", 5, actions));
      expect(brief).not.toMatch(/after-?hours/i);
      expect(brief).not.toMatch(/healthScore|domainHealth|riskScore/i);
    }
  });

  it("never shows how far survey answers are spread, and asks not to guess who scored low", () => {
    const brief = buildBrief("Alex", 4, []);
    expect(JSON.stringify(brief)).not.toMatch(/teamSd|\bSD\b|standard deviation/i);
    expect(brief.signals.find((x) => x.id === "sig-day4-climate")!.privacyGuardrail).toContain("don't try to work out who scored low");
  });
});
