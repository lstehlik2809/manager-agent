import { describe, expect, it } from "vitest";
import { buildFollowUps, buildWorldForSession, computeDomainHealth, detectSignalsUpToDay } from "./detector";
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

    for (const sig of signals) {
      expect(sig.evidence.length).toBeGreaterThanOrEqual(2);
      expect(sig.alternativeExplanations.length).toBeGreaterThanOrEqual(1);
      expect(sig.privacyGuardrail.length).toBeGreaterThan(20);
      expect(sig.research.resourceUrl.startsWith("https://")).toBe(true);
      if (sig.trendId) expect(world5.metricTrends.some((t) => t.id === sig.trendId)).toBe(true);
    }
  });

  it("moves numbers only in the weeks after a decision, and further the longer ago it was", () => {
    const actions = [act("sig-day1-overload", 1, "approve")];
    const afterHours = (day: number) =>
      buildWorldForSession("Alex", day, actions).chatActivity.find((c) => c.employeeId === "priya")!.afterHoursHoursPerWeek;
    expect(afterHours(1)).toBe(6.2); // decided this week: nothing has changed yet
    expect(afterHours(2)).toBeLessThan(6.2);
    expect(afterHours(3)).toBeLessThan(afterHours(2));

    const late = [act("sig-day1-overload", 3, "approve")];
    const lateWorld = buildWorldForSession("Alex", 3, late);
    expect(lateWorld.chatActivity.find((c) => c.employeeId === "priya")!.afterHoursHoursPerWeek).toBeGreaterThan(6.2);
  });

  it("mutates underlying datasets and improves leading indicators when actions are approved", () => {
    const base = buildWorldForSession("Alex", 1, []);
    const actions = [
      act("sig-day1-overload", 1, "approve"),
      act("sig-day2-onboarding", 2, "approve"),
      act("sig-day4-transfer", 4, "approve"),
    ];

    const updated = buildWorldForSession("Alex", 5, actions);
    const priyaDel = updated.deliveryMetrics.find((d) => d.employeeId === "priya")!;
    const priyaCal = updated.calendarMetrics.find((c) => c.employeeId === "priya")!;
    expect(priyaDel.shareOfTeamBlockingReviewsPct).toBe(23);
    expect(priyaCal.dailyFocusBlockHours).toBe(3.4);

    const davidCross = updated.collaborationEdges.filter(
      (e) => (e.fromId === "david" || e.toId === "david") && Boolean(e.toExternalTeam)
    );
    expect(davidCross.length).toBeGreaterThanOrEqual(1);

    const pipeExperts = updated.employees.filter((e) =>
      e.skills.some((s) => s.skill === "Data Pipeline Architecture" && s.current >= 4)
    );
    expect(pipeExperts.length).toBe(2);

    const health = computeDomainHealth(base, updated, actions);
    const overloadHealth = health.find((h) => h.domainId === "collaborative_overload")!;
    expect(overloadHealth.delta).toBeGreaterThan(20);
  });

  it("lets unaddressed signals drift and turn into later consequences", () => {
    const snooze = [act("sig-day1-overload", 1, "snooze")];
    const week6 = buildWorldForSession("Alex", 3, snooze);
    expect(week6.chatActivity.find((c) => c.employeeId === "priya")!.afterHoursHoursPerWeek).toBeGreaterThan(6.2);
    expect(week6.emailThreads.some((t) => t.id === "em-cons-1")).toBe(true); // freshness outage

    const week12 = buildWorldForSession("Alex", 5, []);
    expect(week12.emailThreads.some((t) => t.id === "em-cons-4")).toBe(true); // Elena's internal application
    const followUps = buildFollowUps(week12, [], 5);
    expect(followUps).toHaveLength(8);
    expect(followUps.find((f) => f.signalId === "sig-day3-justice")!.tone).toBe("worse");

    // Acting on Elena's case before the Jan 22 deadline prevents both consequences.
    const justice = [act("sig-day3-justice", 3, "approve")];
    const handled = buildWorldForSession("Alex", 5, justice);
    expect(handled.emailThreads.some((t) => t.id === "em-cons-3" || t.id === "em-cons-4")).toBe(false);
    expect(handled.employees.find((e) => e.id === "elena")!.compaRatio).toBe(0.96);
  });

  it("renders valid HTML and plain-text emails with deep links, follow-ups and unsubscribe links", () => {
    const world = buildWorldForSession("Alex <Manager>", 1, []);
    const day1Signals = detectSignalsUpToDay(world, [], 1).filter((s) => s.day === 1);
    const rendered = renderDailyEmail({
      world,
      day: 1,
      daySignals: day1Signals,
      dashboardUrl: "https://example.com/s/tok123",
      unsubscribeUrl: "https://example.com/unsubscribe/tok123",
      cadenceLabel: "one quarter in 5 briefs, one a day",
    });

    expect(rendered.subject).toContain("Week 1");
    expect(rendered.html).toContain("Alex &lt;Manager&gt;");
    expect(rendered.html).toContain("https://example.com/s/tok123?day=1&amp;signal=sig-day1-overload");
    expect(rendered.html).toContain("https://example.com/unsubscribe/tok123");
    expect(rendered.text).toContain("https://example.com/unsubscribe/tok123");
    expect(rendered.text).toContain("Blocking reviews waiting on Priya each week: 11 weeks ago: 7 reviews");
    expect(rendered.text).not.toMatch(/after-hours[^.]*\d+(\.\d+)?\s*h/i);

    const world3 = buildWorldForSession("Alex", 3, []);
    const week6 = renderDailyEmail({
      world: world3,
      day: 3,
      daySignals: detectSignalsUpToDay(world3, [], 3).filter((s) => s.day === 3),
      followUps: buildFollowUps(world3, [], 3),
      dashboardUrl: "https://example.com/s/tok123",
      unsubscribeUrl: "https://example.com/unsubscribe/tok123",
      cadenceLabel: "one quarter in 5 briefs, one a day",
    });
    expect(week6.subject).toContain("Week 6");
    expect(week6.text).toContain("SINCE YOUR LAST BRIEF");
    // Pay figures stay in the dashboard, out of the inbox
    expect(week6.preheader).not.toMatch(/compa/i);
    expect(week6.text).not.toMatch(/compa-ratio|€/i);
    expect(week6.html).not.toMatch(/compa-ratio|€/i);
  });

  it("keeps personal-life details out of everything the agent says, on every path", () => {
    const paths: Array<RecordedAction[]> = [[]];
    for (const t of ["approve", "snooze", "dismiss"] as ActionType[]) {
      paths.push(
        ["sig-day1-overload", "sig-day1-mirror", "sig-day2-onboarding", "sig-day2-recognition", "sig-day3-justice", "sig-day3-goals", "sig-day4-climate", "sig-day4-transfer"].map(
          (signalId, i) => ({ signalId, day: Math.min(4, 1 + Math.floor(i / 2)), actionId: `x-${i}`, actionType: t, actionLabel: t, createdAt: "2026-12-07T09:00:00Z" })
        )
      );
    }
    for (const actions of paths) {
      for (let day = 1; day <= 5; day++) {
        const world = buildWorldForSession("Alex", day, actions);
        const said = JSON.stringify([detectSignalsUpToDay(world, actions, day), buildFollowUps(world, actions, day)]);
        expect(said).not.toMatch(/off sick|sick leave|holiday leave/i);
        expect(said).not.toMatch(/Viva Engage posting|disengagement/i);
        expect(said).not.toMatch(/senior contributors|mid\/junior/i);
        expect(said).not.toMatch(/fairness gap came first/i);
        expect(JSON.stringify(buildFollowUps(world, actions, day))).not.toMatch(/applied for/i);
      }
    }
  });

  it("hides the survey spread when fewer than 5 people responded", () => {
    const world = buildWorldForSession("Alex", 4, []);
    const full = JSON.stringify(detectSignalsUpToDay(world, [], 4).find((x) => x.id === "sig-day4-climate"));
    expect(full).toMatch(/SD \d/);
    expect(full).toContain("Don't try to work out who scored low");
    for (const row of world.engagementSurvey) if (row.domainId === "psychological_safety") row.respondents = 4;
    const small = JSON.stringify(detectSignalsUpToDay(world, [], 4).find((x) => x.id === "sig-day4-climate"));
    expect(small).not.toMatch(/SD \d|dispersion|spread of individual scores/);
    expect(small).toContain("spread hidden below 5 respondents");
  });
});
