import { ExternalLink } from "lucide-react";

const CITATIONS = [
  {
    domain: "Psychological Safety & Voice",
    authors: "Edmondson (1999); Frazier et al. (2017); Englmaier et al. (2024)",
    evidence:
      "Frazier et al. (k = 136, N > 22,000) established incremental validity over general engagement for voice, learning, task performance, and creativity. Englmaier et al. (field RCT, N > 7,000) proved needs-focused regular 1:1s causally raise psychological safety.",
    study: { label: "Frazier et al. (2017)", url: "https://doi.org/10.1111/peps.12183" },
  },
  {
    domain: "Collaborative Overload & Burnout (JD-R)",
    authors: "Bakker & Demerouti (JD-R); Cross, Rebele & Grant (2016); Rubenstein et al. (2018)",
    evidence:
      "Chronic job demands drive exhaustion and burnout crossover across collaboration networks. Cross et al. found 20–35% of value-added collaborations concentrate on just 3–5% of employees.",
    study: { label: "Bakker & Demerouti (2007)", url: "https://doi.org/10.1108/02683940710733115" },
  },
  {
    domain: "Groupcentric Goals & Shared Cognition",
    authors: "Locke & Latham; Kleingeld et al. (2011); DeChurch & Mesmer-Magnus (2010)",
    evidence:
      "Specific, groupcentric goals strongly lift team performance (d ≈ +1.20), whereas competing egocentric/siloed targets depress it (d ≈ −1.75). Shared team cognition predicts performance (ρ ≈ .39) and teamwork behaviors (ρ ≈ .60).",
    study: { label: "Kleingeld et al. (2011)", url: "https://doi.org/10.1037/a0024315" },
  },
  {
    domain: "Coaching, Empowerment & LMX",
    authors: "Google Project Oxygen; Seibert, Wang & Courtright (2011); Martin et al. (2016); Rogelberg",
    evidence:
      "Psychological empowerment correlates strongly with satisfaction (r ≈ .50) and commitment (r ≈ .51). High-quality LMX predicts task performance (ρ ≈ .30) and citizenship (ρ ≈ .34). Effective 1:1s anchor trust and autonomy.",
    study: { label: "Seibert et al. (2011)", url: "https://doi.org/10.1037/a0022676" },
  },
  {
    domain: "Organizational Justice & Retention",
    authors: "Colquitt et al. (2001); Rubenstein et al. (2018)",
    evidence:
      "Distributive, procedural, interpersonal, and informational justice each explain unique variance in trust, commitment, performance, and voluntary turnover.",
    study: { label: "Colquitt et al. (2001)", url: "https://doi.org/10.1037/0021-9010.86.3.425" },
  },
  {
    domain: "Newcomer Onboarding & Socialization",
    authors: "Bauer, Bodner, Erdogan, Truxillo & Tucker (2007) Meta-Analysis (k = 70)",
    evidence:
      "Role clarity, self-efficacy, and social acceptance (Bauer's 4 C's: Compliance, Clarification, Culture, Connection) mediate onboarding into higher performance and lower early attrition.",
    study: { label: "Bauer et al. (2007)", url: "https://doi.org/10.1037/0021-9010.92.3.707" },
  },
  {
    domain: "Task-Focused Feedback & Recognition",
    authors: "Kluger & DeNisi (1996); Heine et al. (2026); Harter et al. (Gallup Q12)",
    evidence:
      "Over 35% of poorly framed feedback interventions reduce performance when directed at the self rather than task execution; specific, behavior-anchored positive feedback counters remote invisibility.",
    study: { label: "Kluger & DeNisi (1996)", url: "https://doi.org/10.1037/0033-2909.119.2.254" },
  },
  {
    domain: "Capability Building & Training Transfer",
    authors: "Blume, Ford, Baldwin & Huang (2010); Salas & Tannenbaum (7 C's)",
    evidence:
      "Formal training fails to transfer without supervisor support and timely opportunity to perform on real work.",
    study: { label: "Blume et al. (2010)", url: "https://doi.org/10.1177/0149206309352880" },
  },
];

const RED_LINES = [
  {
    title: "No reading of private messages, keystrokes or screens",
    detail:
      "Ravid et al.'s (2023) meta-analysis of Electronic Performance Monitoring shows intrusive surveillance universally increases stress without reliably lifting performance.",
  },
  {
    title: "No hidden scores such as \"flight risk\" or personal sentiment",
    detail:
      "Scoring people secretly invites confirmation bias and destroys procedural justice. Manager Agent surfaces transparent structural facts (e.g., compa-ratio vs. peer median, tenure, skip-levels) instead.",
  },
  {
    title: "No personal-life details in briefs",
    detail:
      "When someone is online is shown only as a direction of change, never as hours or a team ranking. Sickness, leave and internal job applications are never used as signals, and pay figures stay in the dashboard, out of email.",
  },
  {
    title: "No messages sent or meetings changed without your approval",
    detail:
      "Every suggested Slack note, Viva Engage post, or HRBP calibration draft requires explicit human review and approval. Apologies and check-ins come as talking points for you to say in your own words: an agent prepares better judgment, never impersonates empathy.",
  },
  {
    title: "No survey result from fewer than 5 people, and no false certainty",
    detail:
      "Survey comments from fewer than 5 people are hidden, and individual lowest or highest scores are never shown. Every signal states its confidence tier, plausible confounders, and leading-vs-lagging caveats to guard against Goodhart's Law.",
  },
];

const SOURCES = [
  "Your email",
  "Your calendar",
  "Team chat (public channels only)",
  "HRIS: skills, pay, ratings, tenure, ambitions",
  "5 years of engagement surveys",
  "Learning platform",
  "Internal social (Viva Engage)",
  "Jira / GitHub delivery data",
  "Collaboration network (who works with whom)",
  "Team OKRs",
];

export function ScienceView({ onOpenData, onOpenEmails }: { onOpenData: () => void; onOpenEmails: () => void }) {
  return (
    <div className="how-page">
      <header className="page-head">
        <h1 className="page-title">How Manager Agent works</h1>
        <p className="page-lead">
          A simulated background agent for managers. It looks for patterns that research links to how well
          teams work, and suggests one small next step. You decide what happens.
        </p>
      </header>

      <section className="plain-section">
        <h2 className="section-title">What it reads</h2>
        <ul className="source-list">
          {SOURCES.map((src) => (
            <li key={src}>{src}</li>
          ))}
        </ul>
        <p className="section-note">
          The simulator compresses one quarter into five briefs (Weeks 1, 3, 6, 9 and 12) for a fictional team.
          Each brief&apos;s topics are fixed, and each arrives when a real agent could first be confident about
          it: fast signals such as review load early, slow ones such as who speaks up only after a pattern
          has held for weeks. The numbers, follow-ups and the quarter review change with your decisions: steps
          you approve improve things over the following weeks, problems left alone drift, and some missed
          deadlines cannot be undone. Every number is computed from the simulated data, so you can check it.
          No AI model runs per visitor.
        </p>
        <div className="button-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenData}>
            Browse the source data
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenEmails}>
            See the emails
          </button>
        </div>
      </section>

      <section className="plain-section">
        <h2 className="section-title">What it will not do</h2>
        <ul className="rule-list">
          {RED_LINES.map((r) => (
            <li key={r.title}>
              <strong>{r.title}.</strong> {r.detail}
            </li>
          ))}
        </ul>
      </section>

      <section className="plain-section">
        <h2 className="section-title">The research behind each area</h2>
        <div className="data-table-wrap">
          <table className="data-table research-table">
            <thead>
              <tr>
                <th>Area</th>
                <th>What the research found</th>
                <th>
                  Key study
                </th>
              </tr>
            </thead>
            <tbody>
              {CITATIONS.map((c) => (
                <tr key={c.domain}>
                  <td>
                    <strong>{c.domain}</strong>
                    <span className="cell-sub">{c.authors}</span>
                  </td>
                  <td>{c.evidence}</td>
                  <td>
                    <a
                      href={c.study.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-link"
                      aria-label={`Read the study: ${c.study.label} (opens in a new tab)`}
                    >
                      {c.study.label} <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
