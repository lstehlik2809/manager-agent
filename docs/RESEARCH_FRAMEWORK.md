# Research & Scientific Architecture — Manager Agent Simulator

This document maps the peer-reviewed industrial-organizational (I-O) psychology, organizational behavior, and people-analytics research underlying **Manager Agent** to its 10 simulated datasets, deterministic signal detection rules, and ethical guardrails.

---

## 1. Eight Research-Backed Domains of Managerial & Team Effectiveness

| # | Domain | Core Meta-Analytic / Experimental Evidence | Key Proximal Indicators Across Sources | Ethical / Epistemic Guardrail |
|---|--------|--------------------------------------------|----------------------------------------|-------------------------------|
| 1 | **Psychological Safety & Voice Climate** | Edmondson (1999); Frazier et al. (2017) meta-analysis ($k = 136$, $N > 22{,}000$; strong incremental predictor of voice, learning, task performance, and creativity); Englmaier et al. (2024) field RCT ($N > 7{,}000$) showing structured needs-focused 1:1s causally raise psychological safety. | 5-year survey dip + rising dispersion; narrowing channel participation after tense retro; cancelled/skipped 1:1s. | Team-level climate signals only (`n >= 5` anonymity floor on survey comments); never infer individual "disloyalty" from quiet chat activity. |
| 2 | **Collaborative Overload & Burnout (JD-R Model)** | Bakker & Demerouti JD-R model; Cross, Rebele & Grant (2016) (20–35% of value-added collaborations fall on 3–5% of people); Bakker burnout crossover in networks; Rubenstein et al. (2018) turnover meta-analysis. | Inbound vs. outbound collaboration skew (ONA); blocking PR/Jira dependencies; back-to-back meetings; after-hours email/chat spikes; low uninterrupted focus blocks. | Frame as *workload redistribution & system bottleneck*, never personal time-tracking or productivity policing. |
| 3 | **Role Clarity, Groupcentric Goals & Shared Cognition** | Locke & Latham Goal-Setting Theory; Kleingeld et al. (2011) meta-analysis (groupcentric goals $d \approx 1.20$ vs. egocentric goals $d \approx -1.75$); DeChurch & Mesmer-Magnus (2010) team cognition meta-analysis ($\rho \approx .39$ performance, $\rho \approx .60$ teamwork processes). | Conflicting stakeholder email asks; diverging OKR definitions; duplicated work tickets; 5-year Role Clarity survey decline. | Surface structural ambiguity across stakeholders rather than blaming individual analysts. |
| 4 | **Coaching, Empowerment & Regular 1:1s (Manager Mirror)** | Google Project Oxygen (#1 Coach, #2 Empower / don't micromanage); Seibert, Wang & Courtright (2011) empowerment meta-analysis ($r \approx .50$ job satisfaction, $r \approx .51$ commitment); Martin et al. (2016) LMX meta-analysis ($\rho \approx .30$ task performance, $\rho \approx .34$ OCB); Rogelberg (*Glad We Met*, *The Surprising Science of Meetings*). | Manager presence in routine non-1:1 meetings; manager CC'd on outbound report emails; uneven 1:1 completion/cancellation rates across reports. | Turn the mirror on the *manager's own calendar & email habits* first—high agency, zero surveillance of subordinates. |
| 5 | **Organizational Justice, Pay Equity & Career Progression** | Colquitt et al. (2001) four-factor organizational justice meta-analysis (distributive, procedural, interpersonal, informational); Rubenstein et al. (2018) voluntary turnover meta-analysis; Kraimer & Seibert career support research. | Low compa-ratio relative to peers with equal performance ratings; long position tenure without promotion; stated career ambition unmatched by skip-level exposure. | Explicitly refuse black-box "Flight Risk %" scores; present objective HRIS fairness facts requiring human judgment & HRBP calibration. |
| 6 | **Newcomer Onboarding & Socialization** | Bauer et al. (2007) socialization meta-analysis ($k = 70$: role clarity, self-efficacy, social acceptance predict performance, commitment, retention); Bauer's 4 C's (Compliance, Clarification, Culture, Connection). | Remote new hire past Day 30 with zero cross-team ONA ties; completed compliance LMS but no peer shadowing; long wait times for answers in team channels. | Focus on structural connection opportunities and manager check-ins, not assessing newcomer "cultural fit." |
| 7 | **Task-Focused Feedback & Equitable Recognition** | Kluger & DeNisi (1996) Feedback Intervention Theory (35%+ of feedback interventions reduce performance when person-focused instead of task-focused); Heine et al. (2026) systematic review; Gallup Q12 (Harter et al. meta-analysis) on recognition & remote visibility. | Public recognition skew favoring onsite/hybrid staff on Viva Engage vs. high-impact reliability work shipped by remote staff in Jira/GitHub; stale feedback cadence. | Recommend specific, behavior/task-focused recognition (FIT) rather than automated "kudos bot" messages. |
| 8 | **Capability Building, Skill Transfer & Bus-Factor Resilience** | Salas & Tannenbaum 7 C's (*Capability*, *Coaching*); Blume, Ford, Baldwin & Huang (2010) training transfer meta-analysis (supervisor support & opportunity to perform drive transfer, not course completion alone). | LMS course completed 6+ weeks ago with zero applied project tickets (transfer decay); critical team skill held at Level 4–5 by only one employee (bus factor = 1). | Match learning to real work & peer pairing; avoid treating LMS completion counts as competence. |

---

## 2. Algorithmic Management & Privacy Boundaries (Ravid et al., 2020, 2023)

Meta-analytic evidence on Electronic Performance Monitoring (Ravid et al., 2023, *Personnel Psychology*) demonstrates that:
1. Pervasive monitoring increases employee stress regardless of framing and rarely improves task performance when used punitively.
2. Transparency, developmental purpose, and low invasiveness materially moderate employee trust and perceived procedural justice.

Accordingly, **Manager Agent** enforces four explicit design guardrails visible on every alert and dashboard view:
- **No Surveillance Telemetry:** Never reads private peer-to-peer DMs, keystrokes, screen captures, or webcam/idle telemetry.
- **No Automated Scoring of People:** Never produces opaque "Flight Risk %" or "Individual Engagement Scores."
- **Epistemic Humility:** Every proactive alert declares its confidence tier (`High`, `Moderate`, `Exploratory`), exact data provenance, and plausible alternative explanations/confounders.
- **Human-in-the-Loop Execution:** The agent drafts suggested notes, calendar shifts, or agendas, but never sends messages or modifies calendars without explicit manager approval.

---

## 3. Data Source Architecture (10 Integrated Datasets)

### Required Sources from Brief (7)
1. **Manager's Email** (`email_threads`): thread metadata, CC ratios, response latencies, stakeholder priority emails, after-hours timestamps.
2. **Manager's Calendar** (`calendar_events`): 1:1 attendance/cancellations, manager attendance in report-led syncs, focus blocks, back-to-back density, skip-levels.
3. **Manager's Chat — Teams/Slack** (`chat_activity`): public team-channel activity, participation equity, unanswered context questions, after-hours bursts (strictly excluding private peer DMs).
4. **Company HRIS** (`employees`): 8 direct reports with role, level, 6-skill proficiency matrix, salary, band midpoint & compa-ratio, bonus %, 3-year performance evaluations, company tenure, position tenure, career ambitions, work mode.
5. **5-Year Yearly Engagement Survey (2022–2026)** (`engagement_survey`): 8 validated dimensions, team mean, min–max dispersion, company benchmark, response rate (`n`), and anonymized open-text themes (suppressed whenever `n < 5`).
6. **Internal Learning Platform** (`learning_catalog` + `learning_records`): team course completions, skill-gap recommendations, and real verified free online articles/resources (Wikipedia, Google re:Work, open I-O psych summaries).
7. **Internal Social Media — Viva Engage** (`social_posts`): public shoutouts, cross-team knowledge shares, org announcements, onsite vs. remote recognition balance.

### Research-Identified Additions (3)
8. **Delivery & Work Tracker — Jira / GitHub** (`delivery_metrics`): active WIP, blocking PR/review dependencies, reliability shipments, duplicated metric tickets.
9. **Organizational Network Metadata — ONA** (`collaboration_edges`): inbound vs. outbound help-request ratios, cross-team bridge counts, newcomer integration density.
10. **Team OKRs & Goal Alignment** (`team_goals`): shared vs. conflicting objectives, goal clarity status, owner overlap.
