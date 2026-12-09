# Manager Agent — a simulated AI agent for people managers

> **What this is (and isn't).** A demo of the *experience* of a proactive background agent for people managers, live at [manageragent.org](https://manageragent.org). It is **not** an agentic system: there is no LLM, no orchestration and no tool calling. A deterministic rule engine reads 10 synthetic datasets along a scripted 12-week storyline, and a scheduled job emails the briefs. The company, the people and the data are fictional. The part most likely to carry over to real agents is the decision-point design, described in [`ARCHITECTURE.md`](ARCHITECTURE.md).

An interactive, publicly deployable simulator of a background AI agent that reads 10 workplace data sources, flags team patterns grounded in organizational psychology meta-analyses, emails managers one suggested next step per issue, and pairs each email with a simple three-tab dashboard (Today · Team · How it works).

## Highlights

- **One Quarter in Five Briefs**: The simulation covers a 12-week quarter (7 Dec 2026 – 22 Feb 2027) with briefs in **Weeks 1, 3, 6, 9 and 12**. Each topic arrives when a real agent could first be confident about it: fast signals (after-hours load, your own calendar) in Week 1, slow ones (who speaks up, skill-transfer decay) only once a pattern has held for weeks. Weekly trend lines with 8–12 weeks of history back each slow-moving signal.
- **Inbox-First Experience**: Visitors get the five briefs **one a day**, as a **fast demo** (every ~20 minutes), or in an **Instant Guest Sandbox** (zero email needed) — with the Week 1 brief delivered instantly and a **"Go to Week N"** control in the dashboard. (Internally a session still counts checkpoints 1–5 in the `day` column; `src/shared/timeline.ts` maps them to weeks.)
- **Scripted, Data-Backed Scenario**: The quarter follows a fixed storyline for a fictional 8-person analytics team (**Northstar HealthTech**); every number, follow-up and the Week 12 quarter review is computed from 10 simulated datasets and changes with the visitor's decisions. Zero per-visitor LLM API cost:
  1. Manager's Email
  2. Manager's Calendar
  3. Manager's Chat (Teams / Slack public channels only — private DMs excluded)
  4. Company HRIS (skills, levels, salary, compa-ratio, bonuses, 3-year evals, tenure, ambitions)
  5. 5-Year Yearly Engagement Survey Archive (2022–2026, team mean and standard deviation only — individual min/max are withheld — plus a `k >= 5` floor on open-text themes)
  6. Internal Learning Platform (LMS completions + curated open Wikipedia, Google re:Work & open-access review links)
  7. Internal Social Media (Viva Engage)
  8. Work & Delivery Tracker (Jira / GitHub blocking reviews & shipments)
  9. Organizational Network Metadata (ONA collaboration graph)
  10. Team OKRs & Goal Alignment
- **Decisions Play Out Over Weeks**: An approved step changes the numbers over the following weeks (calendar changes in 1–2 weeks, after-hours habits and voice climate over 4–6); the gentler "adapt" option starts a week later; a step decided late starts late. Snoozed or dismissed signals keep drifting, and some turn into consequences that cannot be undone (a pipeline outage, a missed calibration window, a board deck with two numbers, an internal job application). Every later brief opens with **"Since your last brief"** follow-ups. See `src/shared/evolution.ts`.
- **Evidence-Based & Ethically Bounded**: Grounded in Frazier et al. (2017), Englmaier et al. (2024), Bakker & Demerouti (JD-R), Cross et al. (2016), Kleingeld et al. (2011), DeChurch & Mesmer-Magnus (2010), Seibert et al. (2011), Colquitt et al. (2001), Bauer et al. (2007), Kluger & DeNisi (1996), Blume et al. (2010), and Ravid et al. (2023). Explicitly refuses private-DM reading, keystroke surveillance, black-box "Flight Risk %" scores, and autonomous unapproved messaging.

## Local Development

```bash
npm install
npm run db:migrate:local
npm run cf-typegen
npm run build
npx wrangler dev
```

## Testing & Verification

```bash
npm run typecheck
npm test
npm run build
```

## Deploying your own copy (Cloudflare Workers + D1 + Cron)

1. Create a D1 database and put its id into `database_id` in `wrangler.jsonc`:
   ```bash
   npx wrangler d1 create cadence-simulator-db
   npm run db:migrate:remote
   ```
2. Set `EMAIL_FROM`, `EMAIL_REPLY_TO` and `PUBLIC_BASE_URL` in `wrangler.jsonc`, then configure outbound email (without either option, briefs are only shown in the browser):
   - **Option A — Cloudflare Email Sending binding**: onboard a Cloudflare domain (`npx wrangler email sending enable yourdomain.com`), add `"send_email": [{ "name": "EMAIL" }]` to `wrangler.jsonc`, then re-run `npm run cf-typegen`.
   - **Option B — Resend API**: verify your sending domain in Resend and store the API key as a secret:
     ```bash
     npx wrangler secret put RESEND_API_KEY
     ```
3. Deploy:
   ```bash
   npm run deploy
   ```

## Further reading

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — how data becomes a brief, how a brief becomes a decision, and how decisions play out.
- [`docs/RESEARCH_FRAMEWORK.md`](docs/RESEARCH_FRAMEWORK.md) — the I-O psychology evidence map and guardrails.

## License

MIT — see [`LICENSE`](LICENSE).
