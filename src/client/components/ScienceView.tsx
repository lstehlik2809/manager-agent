import { ARTICLE_URL } from "../links";

const CHECKS = [
  ["Do several sources agree?", "One source can always have a dull explanation. A nudge resting on a single source is marked “Not sure”."],
  ["Compared with what?", "The team median, an even split, or the person's own past. Never an invented target."],
  ["Has it lasted?", "The two people who dominate the team channel show up in the data in December. You hear about them in February, after a second retro."],
  ["Why this week?", "A pay gap matters most while calibration is still open."],
  ["Is there one small step?", "If the manager cannot do anything about it, it stays out of the inbox."],
];

const START_SMALL = [
  {
    source: "Your own calendar",
    nudge: "“You cancelled two of four 1:1s with Hannah this month.”",
    catch: "Shows your habits, not your reasons. Still the best place to start: it is about you, and you can check it yourself.",
  },
  {
    source: "HR records",
    nudge: "“Three years of top ratings, low in the pay band, and calibration closes in 11 days.”",
    catch: "Pay bands go out of date. HR has to be in the loop.",
  },
  {
    source: "Jira / GitHub",
    nudge: "“Almost half of the reviews that block others wait on one person.”",
    catch: "Work without a ticket is invisible, and tickets are not effort. This is where Samir's false alarm comes from.",
  },
  {
    source: "Public channels",
    nudge: "“Your new colleague waits 19 hours for an answer.”",
    catch: "Calls and corridor chats are missing. Tell people what is being counted before you count it.",
  },
  {
    source: "Yearly survey",
    nudge: "“Fewer people feel safe to speak up than two years ago.”",
    catch: "Slow, and shaky in a team of eight. Good as a second source, weak as the only one.",
  },
];

const RED_LINES = [
  ["No private messages, keystrokes or screens.", "Only public channels, and email you sent or received yourself."],
  ["No hidden scores.", "No flight risk, no sentiment, no overall rating of anyone. You see the same numbers the agent used."],
  ["No after-hours activity and no sick days.", "Not even as a hint. When someone is online is their business."],
  ["No survey details that could point to one person.", "Themes need at least five people. Lowest and highest scores and their spread are not shown."],
  ["No pay figures in email.", "They stay in the dashboard."],
  ["Nothing sent without you.", "Drafts for sensitive talks come as talking points, because an agent should not write your empathy for you."],
];

const RESEARCH = [
  {
    area: "Workload",
    found: "20–35% of valuable collaboration comes from 3–5% of people.",
    limit: "Shows that bottlenecks are common, not that a particular person is one.",
    study: "Cross, Rebele & Grant (2016)",
    url: "https://hbr.org/2016/01/collaborative-overload",
  },
  {
    area: "Autonomy",
    found: "People who feel empowered, autonomy included, report higher satisfaction and commitment, and lower strain.",
    limit: "Mostly correlations between survey answers.",
    study: "Seibert, Wang & Courtright (2011)",
    url: "https://doi.org/10.1037/a0022676",
  },
  {
    area: "Onboarding",
    found: "Role clarity, confidence and feeling accepted go with better performance and lower turnover (70 samples).",
    limit: "Does not say how long is too long to wait for an answer.",
    study: "Bauer et al. (2007)",
    url: "https://doi.org/10.1037/0021-9010.92.3.707",
  },
  {
    area: "Feedback",
    found: "Feedback helps on average, but more than a third of interventions made performance worse.",
    limit: "Says nothing about public against private praise.",
    study: "Kluger & DeNisi (1996)",
    url: "https://doi.org/10.1037/0033-2909.119.2.254",
  },
  {
    area: "Fair pay",
    found: "Fair outcomes and fair procedures both go with more trust and commitment.",
    limit: "Describes groups. It does not predict what one person will do.",
    study: "Colquitt et al. (2001)",
    url: "https://doi.org/10.1037/0021-9010.86.3.425",
  },
  {
    area: "Clear goals",
    found: "Unclear expectations go with somewhat lower performance (r ≈ −.21).",
    limit: "For conflicting demands the link was close to zero (r ≈ −.07).",
    study: "Tubre & Collins (2000)",
    url: "https://doi.org/10.1177/014920630002600104",
  },
  {
    area: "Speaking up",
    found: "Psychological safety goes with information sharing, learning and performance (136 samples).",
    limit: "Measured by surveys. Message counts are only a rough sign of it.",
    study: "Frazier et al. (2017)",
    url: "https://doi.org/10.1111/peps.12183",
  },
  {
    area: "1:1s",
    found: "In a field experiment, 1:1s about what people need raised psychological safety.",
    limit: "One healthcare company, and still a working paper.",
    study: "Castro, Englmaier & Guadalupe",
    url: "https://doi.org/10.2139/ssrn.4141538",
  },
  {
    area: "Skills",
    found: "People use what they learned more when their work environment supports it (89 studies).",
    limit: "Does not say when an unused skill is lost.",
    study: "Blume et al. (2010)",
    url: "https://doi.org/10.1177/0149206309352880",
  },
  {
    area: "Monitoring",
    found: "No evidence that electronic monitoring improves performance, and it goes with more stress (94 samples).",
    limit: "The reason for the red lines above.",
    study: "Ravid et al. (2023)",
    url: "https://doi.org/10.1111/peps.12514",
  },
];

export function ScienceView({ onOpenData }: { onOpenData: () => void }) {
  return (
    <div className="how-page">
      <header className="page-head">
        <h1 className="page-title">How it works</h1>
        <p className="page-lead">
          Counts, shares, averages and trends. The work is in choosing which of them deserve a manager&apos;s attention.
        </p>
      </header>

      <section className="plain-section">
        <h2 className="section-title">Five questions before it writes to you</h2>
        <dl className="check-list">
          {CHECKS.map(([q, a]) => (
            <div key={q}>
              <dt>{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenData}>
          Browse the source data
        </button>
      </section>

      <section className="plain-section">
        <h2 className="section-title">You do not need ten sources</h2>
        <p className="section-note">
          This fictional company has ten sources in good order. Most real ones do not, and one or two are enough to begin.
        </p>
        <div className="data-table-wrap">
          <table className="data-table stack-table">
            <thead>
              <tr>
                <th>If all you have is…</th>
                <th>…you can already send</th>
                <th>The catch</th>
              </tr>
            </thead>
            <tbody>
              {START_SMALL.map((r) => (
                <tr key={r.source}>
                  <td>
                    <strong>{r.source}</strong>
                  </td>
                  <td>{r.nudge}</td>
                  <td>{r.catch}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="plain-section">
        <h2 className="section-title">What it will not do</h2>
        <ul className="rule-list">
          {RED_LINES.map(([title, detail]) => (
            <li key={title}>
              <strong>{title}</strong> {detail}
            </li>
          ))}
        </ul>
      </section>

      <section className="plain-section">
        <h2 className="section-title">What this simulation simplifies</h2>
        <ul className="rule-list">
          <li>
            <strong>The topics are written in advance.</strong> The numbers, texts and outcomes react to your decisions, but every
            visitor gets the same eight nudges. No AI model runs in the background.
          </li>
          <li>
            <strong>The effects are assumptions.</strong> How fast a queue shrinks after your step is our guess, not a research
            finding.
          </li>
          <li>
            <strong>The data are clean.</strong> In a real company, getting there is most of the work.
          </li>
          <li>
            <strong>It knows what would have happened without you.</strong> The review in Week 12 shows it. A real company never
            sees that line and has to compare similar teams instead.
          </li>
        </ul>
        <p className="section-note">
          More in{" "}
          <a href={ARTICLE_URL} target="_blank" rel="noreferrer">
            the article
          </a>
          .
        </p>
      </section>

      <section className="plain-section">
        <h2 className="section-title">Research, and what it does not tell you</h2>
        <p className="section-note">
          Research says which patterns are worth looking at. It cannot tell you what is going on with one person in your team.
        </p>
        <div className="data-table-wrap">
          <table className="data-table stack-table">
            <thead>
              <tr>
                <th>Area</th>
                <th>What was found</th>
                <th>What it does not tell you</th>
              </tr>
            </thead>
            <tbody>
              {RESEARCH.map((r) => (
                <tr key={r.area}>
                  <td>
                    <strong>{r.area}</strong>
                    <span className="cell-sub">
                      <a href={r.url} target="_blank" rel="noreferrer">
                        {r.study}
                      </a>
                    </span>
                  </td>
                  <td>{r.found}</td>
                  <td>{r.limit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
