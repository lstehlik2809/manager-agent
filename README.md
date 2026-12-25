# Manager Agent — a simulated AI agent for people managers

> **What this is (and isn't).** A demo of the *experience* of a proactive background agent for people managers, live at [manageragent.org](https://manageragent.org). It is **not** an agentic system: there is no LLM, no orchestration and no tool calling. A deterministic rule engine reads 10 synthetic datasets along a scripted 12-week storyline, and a scheduled job emails the briefs. The company, the people and the data are fictional. The part most likely to carry over to real agents is the decision-point design, described in [`ARCHITECTURE.md`](ARCHITECTURE.md).

An interactive, publicly deployable simulator of a background AI agent that reads 10 workplace data sources, flags team patterns that organizational research considers worth a look, emails managers one suggested next step per issue, and pairs each email with a simple dashboard (Inbox · Brief · Team · How it works). The idea behind it is described in [People analytics that comes to you](https://blog-about-people-analytics.netlify.app/posts/2026-12-08-people-analytics-that-comes-to-you/).

## Highlights

- **One Quarter in Five Briefs**: The simulation covers a 12-week quarter (7 Dec 2026 – 22 Feb 2027) with briefs in **Weeks 1, 3, 6, 9 and 12**. Each topic arrives when a real agent could first be confident about it: fast signals (review load, your own calendar) in Week 1, slow ones (who speaks up) only once a pattern has held for weeks. Weekly trend lines with 8–12 weeks of history back each slow-moving signal.
- **Inbox-First Experience**: Visitors read the five briefs **in the browser**, in a simulated inbox (the default, no email needed), or get them **by real email**, one a day or every ~20 minutes. A **"Go to Week N"** button moves the quarter on. (Internally a session still counts checkpoints 1–5 in the `day` column; `src/shared/timeline.ts` maps them to weeks.)
- **Scripted, Data-Backed Scenario**: The quarter follows a fixed storyline for a fictional 8-person analytics team (**Northstar HealthTech**); every number, follow-up and the Week 12 quarter review is computed from 10 simulated datasets and changes with the visitor's decisions. Zero per-visitor LLM API cost:
  1. Manager's Email
  2. Manager's Calendar
  3. Manager's Chat (Teams / Slack public channels only — private DMs excluded)
  4. Company HRIS (skills, levels, salary, compa-ratio, bonuses, 3-year evals, tenure, ambitions)
  5. 5-Year Yearly Engagement Survey Archive (2022–2026, team averages only, plus a `k >= 5` floor on open-text themes)
  6. Internal Learning Platform (LMS completions + curated open Wikipedia, Google re:Work & open-access review links)
  7. Internal Social Media (Viva Engage)
  8. Work & Delivery Tracker (Jira / GitHub blocking reviews & shipments)
  9. Organizational Network Metadata (ONA collaboration graph)
  10. Team OKRs & Goal Alignment
- **Decisions Play Out Over Weeks**: An approved step changes the numbers over the following weeks (calendar changes in 1–2 weeks, who speaks up over a couple of months); the gentler "adapt" option starts a week later; a step decided late starts late. Without a step, some problems persist, some ease on their own, and some turn into consequences that cannot be undone (a pipeline outage, a missed calibration window, a board deck with two numbers, an internal job application). Every later brief opens with **"Since your last brief"** follow-ups. The Week 12 review compares each result with the same quarter without the step. See `src/shared/evolution.ts`.
- **Not Always Right**: Every nudge shows why it is worth attention (sources, comparison, duration, timing), what else could explain it and how sure the agent is. Two of the eight are marked as unsure, and one of those is a false alarm. Each brief also lists what was checked and left alone.
- **Research With Its Limits**: Each area names one key study, what it found and what it does not tell you (see [`docs/RESEARCH_FRAMEWORK.md`](docs/RESEARCH_FRAMEWORK.md)).
- **Red Lines**: No private messages, no flight-risk or other hidden scores, no after-hours activity or sick days, no survey details that could point to one person, and nothing sent without approval.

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

### Automatic deployment from GitHub

Every push to `main` runs the tests, builds the app, deploys it and checks the live site ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). It needs two repository secrets (Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token made from the *Edit Cloudflare Workers* template, limited to your account and domain.
- `PRODUCTION_CONFIG`: one line of JSON with the values that differ from `wrangler.jsonc`; the format is in [`scripts/production-config.mjs`](scripts/production-config.mjs).

`RESEND_API_KEY` stays in Cloudflare. Database migrations are not applied automatically: run `npm run db:migrate:remote` yourself before pushing a change that needs one.

## Further reading

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — how data becomes a brief, how a brief becomes a decision, and how decisions play out.
- [`docs/RESEARCH_FRAMEWORK.md`](docs/RESEARCH_FRAMEWORK.md) — the I-O psychology evidence map and guardrails.

## License

MIT — see [`LICENSE`](LICENSE).
