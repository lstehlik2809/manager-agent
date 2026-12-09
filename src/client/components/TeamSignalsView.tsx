import { useState } from "react";
import type { WorldState } from "../../shared/types";
import {
  CollaborationNetworkChart,
  CollaborativeLoadChart,
  ManagerMirrorChart,
  PayEquityScatterChart,
  SurveyTrendChart,
  TrendChart,
} from "./Charts";

export function TeamSignalsView({ world }: { world: WorldState }) {
  const skillNames = world.employees[0]?.skills.map((s) => s.skill) ?? [];
  const dimensions = Array.from(new Set(world.engagementSurvey.map((r) => r.dimension)));
  const [dimension, setDimension] = useState<string>("Psychological Safety");
  const latestYear = Math.max(...world.engagementSurvey.map((r) => r.year));
  const latest = world.engagementSurvey.find((r) => r.dimension === dimension && r.year === latestYear);
  const themes = world.surveyThemes.filter((t) => t.year === latestYear);

  const levelClass = (lvl: number) => `skill-cell skill-l${Math.max(1, Math.min(5, lvl))}`;

  return (
    <div>
      <header className="page-head">
        <h1 className="page-title">Your team</h1>
        <p className="page-lead">
          The patterns behind Manager Agent&apos;s suggestions, as of Week {world.week} of 12. Numbers change in the
          weeks after you decide, not the moment you click.
        </p>
      </header>

      <section className="chart-panel quarter-panel">
        <h2 className="chart-title">How the key numbers have moved, week by week</h2>
        <p className="chart-subtitle">
          The shaded part is the weeks before the quarter, for context. A green line marks the week your step
          started to take effect.
        </p>
        <div className="trend-grid">
          {world.metricTrends.map((t) => (
            <figure key={t.id} className="trend-cell">
              <figcaption className="trend-cell-title">{t.label}</figcaption>
              <TrendChart trend={t} currentWeek={world.week} />
            </figure>
          ))}
        </div>
        <p className="chart-footnote">Source: Jira/GitHub, your email headers, public channels.</p>
      </section>

      <div className="charts-grid">
        <section className="chart-panel">
          <h2 className="chart-title">Who carries the most review and help work?</h2>
          <p className="chart-subtitle">
            Share of the team&apos;s blocking reviews, back-to-back meeting hours per week, and focus time per day.
          </p>
          <CollaborativeLoadChart
            delivery={world.deliveryMetrics}
            calendar={world.calendarMetrics}
          />
          <p className="chart-footnote">Source: Jira/GitHub and calendar. Manager Agent never charts anyone&apos;s after-hours time.</p>
        </section>

        <section className="chart-panel">
          <h2 className="chart-title">Where are you most present, and which 1:1s slipped?</h2>
          <p className="chart-subtitle">
            Your attendance in each person&apos;s project meetings, how often you are CC&apos;d, and 1:1s held
            in the last 4 weeks.
          </p>
          <ManagerMirrorChart calendar={world.calendarMetrics} />
          <p className="chart-footnote">Source: your own calendar and email headers.</p>
        </section>

        <section className="chart-panel">
          <div className="chart-title-row">
            <h2 className="chart-title">How has the team&apos;s experience changed since 2022?</h2>
            <label className="select-label">
              <span className="visually-hidden">Survey topic</span>
              <select value={dimension} onChange={(e) => setDimension(e.target.value)} className="select">
                {dimensions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="chart-subtitle">
            Average score (1–5). Shaded band: how far apart people&apos;s answers are (±1 standard deviation).
          </p>
          <SurveyTrendChart rows={world.engagementSurvey} dimension={dimension} />
          {latest && (
            <p className="chart-footnote">
              Source: annual engagement survey. {latest.respondents} of {latest.teamSize} people answered in{" "}
              {latestYear}; with so few, one person changing their answer by 2 points moves the average by about{" "}
              {(2 / latest.respondents).toFixed(1)}. Individual
              lowest and highest scores are not shown, to protect anonymity.
            </p>
          )}
        </section>

        <section className="chart-panel">
          <h2 className="chart-title">What people wrote in the {latestYear} survey</h2>
          <p className="chart-subtitle">Only themes mentioned by at least 5 people are shown.</p>
          <ul className="theme-list">
            {themes.map((t, i) => (
              <li key={i}>
                <p className="theme-head">
                  <span className={`sev ${t.sentiment === "concern" ? "sev-attention" : "sev-positive"}`}>
                    {t.sentiment === "concern" ? "Concern" : "Strength"}
                  </span>
                  <span className="muted"> · {t.mentions} people</span>
                </p>
                <p className="theme-title">{t.theme}</p>
                <p className="theme-desc">{t.anonymizedSummary}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="chart-panel">
          <h2 className="chart-title">Is pay keeping up with time in role?</h2>
          <p className="chart-subtitle">
            Salary as a share of the local pay-band midpoint (1.00 = midpoint) against months in the current
            role. Shape shows the latest rating.
          </p>
          <PayEquityScatterChart employees={world.employees} />
          <p className="chart-footnote">Source: HRIS pay and performance records. Check band recency with HR.</p>
        </section>

        <section className="chart-panel">
          <h2 className="chart-title">Who works with whom each week?</h2>
          <p className="chart-subtitle">Recurring interactions between your 8 people and 4 partner teams.</p>
          <CollaborationNetworkChart employees={world.employees} edges={world.collaborationEdges} />
          <p className="chart-footnote">Source: calendar invites and public channels (no private messages).</p>
        </section>

        <section className="chart-panel full-span">
          <h2 className="chart-title">Where does the team depend on a single expert?</h2>
          <p className="chart-subtitle">
            Each cell shows current / target skill level (1–5). Columns marked in red have only one person at
            level 4 or above.
          </p>
          <div className="data-table-wrap">
            <table className="data-table skill-matrix-table">
              <thead>
                <tr>
                  <th>Person</th>
                  {skillNames.map((sk) => {
                    const experts = world.employees.filter((e) =>
                      e.skills.some((x) => x.skill === sk && x.current >= 4)
                    ).length;
                    return (
                      <th key={sk} className="center">
                        {sk}
                        <span className={`expert-count ${experts <= 1 ? "risk" : ""}`}>
                          {experts === 1 ? "1 expert" : `${experts} experts`}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {world.employees.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <strong>{e.name}</strong>
                      <span className="cell-sub">{e.role}</span>
                    </td>
                    {skillNames.map((sk) => {
                      const rating = e.skills.find((x) => x.skill === sk);
                      if (!rating) return <td key={sk}>—</td>;
                      const gap = rating.target - rating.current >= 2;
                      return (
                        <td key={sk} className="center">
                          <span
                            className={levelClass(rating.current)}
                            title={`Current ${rating.current}, target ${rating.target}`}
                          >
                            {rating.current} / {rating.target}
                          </span>
                          {gap && <span className="gap-note">gap</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="chart-footnote">Source: HRIS skills inventory and learning platform.</p>
        </section>
      </div>
    </div>
  );
}
