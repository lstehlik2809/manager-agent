# Architecture

This repo simulates a proactive agent for people managers. Nothing in it is an LLM or an agent framework: every brief is computed by plain TypeScript from synthetic data along a scripted quarter. What it does work out in detail is the layer that any proactive agent needs, whatever produces its insights:

1. **When** is something worth interrupting a person for?
2. **How** is it put to them as a decision?
3. **What happens next**, depending on what they decide?

That layer is described first. The plumbing (Cloudflare Worker, D1, cron, email) is at the end.

---

## 1. The pipeline at a glance

```
synthetic world      decisions so far          signals                   delivery
(10 datasets)   ──►  bend the numbers    ──►   (detector rules)    ──►   email brief + dashboard
syntheticWorld.ts    evolution.ts              detector.ts               emailRenderer.ts, client/
                          ▲                                                    │
                          └───────────── approve / adapt / snooze / dismiss ◄──┘
```

On every request the whole state is rebuilt from two inputs: the checkpoint the session is at, and the list of decisions the manager has recorded. There is no hidden state, so any brief can be replayed and explained.

| File | Role |
|---|---|
| `src/shared/syntheticWorld.ts` | The fictional team (8 people) and its 10 data sources at the start of the quarter. |
| `src/shared/timeline.ts` | Compresses a 12-week quarter into 5 briefs (Weeks 1, 3, 6, 9, 12). |
| `src/shared/evolution.ts` | How every time-varying number moves, with and without a decision, and which consequences happen. |
| `src/shared/detector.ts` | Turns the world into signals, follow-ups, the list of things left alone, and the quarter review. |
| `src/shared/emailRenderer.ts` | Renders a brief as an email. |
| `src/worker/` | API, session storage, scheduled sending. |
| `src/client/` | Landing page, dashboard and the in-browser sandbox. |

---

## 2. When a signal earns a brief

A pattern is only raised once a real agent could be confident about it. Fast signals (a manager's own calendar, a workload bottleneck) appear in Week 1; slow ones (who speaks up in meetings, whether training turns into skills) only in Week 9, after the pattern has held for weeks. `SIGNAL_CHECKPOINT` in `detector.ts` fixes this schedule, and each slow signal carries 8–12 weeks of history to show the pattern is not a one-off spike.

The gates the rules encode, and that a real system would need to check as well:

- **Convergence.** Several independent sources point the same way (e.g. calendar + chat metadata + review queue + collaboration graph), not one metric crossing a line.
- **Persistence.** A trend that held for weeks, not a single bad week.
- **A fair comparison.** Every number comes with a comparator: team median, equal-share baseline, band midpoint, last year.
- **Timing.** The brief arrives while the decision can still change the outcome: before the pay calibration window closes, before the board deck ships, before Day 90 of an onboarding.
- **Budget.** At most two items per brief. Each item gets one suggested next step.

The first four gates are shown on every card as `reasons` (sources, comparison, duration, timing). A weak answer is written down as weak and lowers the confidence. What did not pass is listed under "Also checked, and left alone" (`buildHeldBack()`): the agent sees the change in the team channel in Week 1, but raises it only in Week 9, after a second retro.

Not every nudge is right. Two of the eight are marked as unsure; one turns out to be real, the other (Samir's course) is a false alarm on every path, because the work was done without a ticket.

Each signal also states its own **confidence** (`high` / `moderate` / `exploratory`) with a one-line rationale, and its **alternative explanations**. The email shows the most likely one next to the confidence ("Fairly sure. Another possibility: …"), so the manager is invited to check, not just to comply.

## 3. How a decision is put to the manager

A signal (`ProactiveSignal` in `types.ts`) is a self-contained decision record:

| Part | Purpose |
|---|---|
| `title`, `summary` | What was noticed, in one line and one paragraph. |
| `reasons` | Why it is worth attention: sources, comparison, duration, timing. |
| `evidence[]` | Each item names its source, the metric, the value, the comparator and a record reference, so every claim can be traced. |
| `alternativeExplanations[]` | What else could explain the pattern. |
| `research` | The finding that makes the pattern worth a look, and what that finding does not tell you. |
| `privacyGuardrail` | What was used, and what was deliberately not used. |
| `actions[]` | Four options, each with a description and, where relevant, draft text. |

The four options are always the same shape:

- **Approve** the suggested step.
- **Adapt**: a gentler version that usually starts with a conversation (e.g. ask the person first before changing their work).
- **Snooze**: re-check at the next brief.
- **Dismiss**: record the manager's judgment (e.g. "expected crunch").

The agent never acts on its own. Approving produces talking points or a draft that the manager uses themselves; nothing is sent to anyone else.

The email is the interruption; the dashboard is where the decision is made. The email carries the headline, why it matters now, the suggested step and a "Review and decide" button. In the browser-only mode the visitor starts in a simulated inbox, so the brief still arrives instead of being looked up. Evidence, research, guardrails and all four options live in the dashboard. For sensitive topics (pay) the email uses a neutral `emailTitle` / `emailSummary`, and the details stay behind the link.

## 4. What happens after the decision

`evolution.ts` gives every time-varying metric two paths:

- **Drift**: what happens if nobody acts. Some problems persist, some ease on their own: the year-end review queue shrinks in January, and a new hire slowly finds people.
- **Recovery**: once a step is approved, the metric moves from wherever it had drifted to towards a target over `rampWeeks`. Calendar changes ramp in 1–2 weeks; behaviour (who speaks up) takes about nine, longer than the quarter has left. A little fixed week-to-week noise keeps the lines from looking like a brochure.

How each decision maps onto those paths:

| Decision | Effect |
|---|---|
| Approve | Recovery starts in the week of the decision. |
| Adapt | Recovery starts one week later (the conversation comes first). |
| Snooze / dismiss / no decision | Drift continues, for better or worse. |
| Decided late | Recovery starts late, from a worse point. |

Some problems have **deadlines**. `quarterEvents()` checks whether a step had started by a given week; if not, a consequence happens that cannot be undone. Examples include a pipeline outage while the only owner is out, a calibration window that closes without a promotion packet, a board deck with two different numbers for the same metric, and a strong performer applying for a role elsewhere. These consequences arrive as emails in the simulated inbox, just as they would in real life.

**Follow-through.** Every later brief opens with *"Since your last brief"* (`buildFollowUps()` in `detector.ts`): for each earlier signal, what was decided and how its numbers moved (`better` / `worse` / `steady`). The signal text itself also changes with the decision. Right after approval it says the numbers will move from next week instead of claiming an effect that cannot exist yet; later it reports what actually changed. A step can also succeed in part (calibration approves the pay adjustment but not the title) or in a way the metric cannot see (Mei-Ling asks for her work to go into her promotion case instead of a public post, so her count of thank-yous stays at zero).

**What was really down to the decision.** The quarter review in Week 12 (`buildQuarterReview()`) puts each before/after next to the same quarter without the step (`MetricTrend.withoutStep`). The simulator can compute that line because it knows the drift path. A real company cannot, and needs a comparable team without the nudge or a staggered rollout. The effect sizes themselves are assumptions, not research findings.

## 5. Guardrails

These are design constraints, not settings:

- No reading of private messages; chat data is public-channel metadata only.
- No individual risk scores ("flight risk %") and no hidden ranking of people.
- No after-hours activity and no sick days: the data model does not contain them.
- Survey results are team averages, without the spread or extremes, and no open-text themes below 5 mentions.
- Pay figures never appear in an email.
- Nothing goes to anyone without the manager's approval.

---

## 6. Mapping this to a real agent

| In this simulator | In a real system |
|---|---|
| `syntheticWorld.ts` | Connectors to email, calendar, chat, HRIS, trackers, documents. |
| Hand-written rules in `detector.ts` | Detectors of any kind: rules, statistics, LLM agents, retrieval. |
| `SIGNAL_CHECKPOINT` | A confidence and persistence gate before anything is raised. |
| `ProactiveSignal` | The contract between whatever finds an issue and the human who decides. |
| `evolution.ts` | Outcome tracking: did the decision change the numbers? |
| `buildFollowUps()` | Closing the loop in the next interaction. |

The detection side is the part a real system would rebuild completely. The decision contract (reasons, evidence, confidence, alternatives, a small set of options, follow-up) is the part meant to be reused.

---

## 7. Plumbing

- **Runtime:** one Cloudflare Worker (Hono) serves the API and the built React client; D1 (SQLite) stores sessions, decisions and the email log (`migrations/0001_init.sql`).
- **Sessions:** a visitor gets an unguessable token; the dashboard lives at `/s/<token>`. Email addresses are stored for sending and masked in the UI.
- **Scheduling:** a cron trigger runs every 5 minutes and sends the next brief to sessions whose `next_send_at` has passed (24 hours apart in daily mode, ~20 minutes in fast mode).
- **Email:** Cloudflare Email Sending binding or the Resend API (`src/worker/emailTransport.ts`); without either, briefs are shown in the browser only.
- **Sandbox:** the no-email mode runs the same shared code entirely in the browser (`src/client/localSandbox.ts`), with state in `localStorage`.
- **Tests:** `src/shared/detector.test.ts` (Vitest).
