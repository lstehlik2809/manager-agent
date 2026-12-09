import { ExternalLink, ShieldCheck } from "lucide-react";
import { spreadShown } from "../../shared/privacy";
import type { DataSourceId, WorldState } from "../../shared/types";

const SOURCE_TABS: Array<{ id: DataSourceId; label: string; tag: string }> = [
  { id: "hris", label: "HRIS Roster & Comp", tag: "Core" },
  { id: "calendar", label: "Manager Calendar", tag: "Core" },
  { id: "email", label: "Manager Email", tag: "Core" },
  { id: "chat", label: "Teams / Slack", tag: "Core" },
  { id: "engagement_survey", label: "5-Year Survey", tag: "Core" },
  { id: "learning", label: "Learning & Open Wiki", tag: "Core" },
  { id: "social", label: "Viva Engage", tag: "Core" },
  { id: "delivery", label: "Jira / GitHub Delivery", tag: "Research+" },
  { id: "ona", label: "Collaboration Graph (ONA)", tag: "Research+" },
  { id: "goals", label: "Team OKRs & Goals", tag: "Research+" },
];

export function DataExplorerView({
  world,
  activeSource,
  onSelectSource,
}: {
  world: WorldState;
  activeSource: DataSourceId;
  onSelectSource: (src: DataSourceId) => void;
}) {
  return (
    <div>
      <p className="drawer-lead">
        The simulated records behind every number Manager Agent shows you. All people are fictional.
      </p>

      <div className="source-nav" role="tablist" aria-label="Data sources">
        {SOURCE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeSource === tab.id}
            className={`source-pill ${activeSource === tab.id ? "active" : ""}`}
            onClick={() => onSelectSource(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="card">
        {activeSource === "hris" && (
          <div>
            <h3 className="chart-title">Company HRIS — Direct Reports (n = 8)</h3>
            <p className="chart-subtitle">
              Role, level, work mode, tenure, compa-ratio (salary ÷ local band midpoint), bonus %,
              3-year evaluations, skip-levels, and stated career ambitions.
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Level / Mode</th>
                    <th className="num">Co. Tenure</th>
                    <th className="num">Role Tenure</th>
                    <th className="num">Salary (EUR)</th>
                    <th className="num">Compa</th>
                    <th className="num">Bonus</th>
                    <th>Evals (24–26)</th>
                    <th className="num">Skip-Lvls</th>
                    <th>Stated Career Ambition</th>
                  </tr>
                </thead>
                <tbody>
                  {world.employees.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <strong>{e.name}</strong>
                        <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          {e.role} · {e.location}
                        </div>
                      </td>
                      <td>
                        <span className="mono">{e.level}</span> · {e.workMode}
                      </td>
                      <td className="num">{e.companyTenureYears.toFixed(1)}y</td>
                      <td className="num">{e.positionTenureMonths}m</td>
                      <td className="num">€{e.salaryEur.toLocaleString()}</td>
                      <td
                        className="num"
                        style={{
                          fontWeight: 600,
                          color: e.compaRatio < 0.9 ? "#C0392B" : "var(--ink)",
                        }}
                      >
                        {e.compaRatio.toFixed(2)}
                      </td>
                      <td className="num">{e.lastBonusPct}%</td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {e.evalHistory.map((ev) => ev.rating).join(" / ")}
                      </td>
                      <td className="num">{e.skipLevelMeetingsLast9Months}</td>
                      <td style={{ fontSize: 12.5, maxWidth: 230 }}>{e.careerAmbition}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSource === "calendar" && (
          <div>
            <h3 className="chart-title">Manager&apos;s Calendar — 4-Week Telemetry &amp; Key Events</h3>
            <p className="chart-subtitle">
              1:1 cadence, manager cancellations, presence in routine squad working syncs, and focus
              block availability.
            </p>
            <div className="data-table-wrap" style={{ marginBottom: 20 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Direct Report</th>
                    <th className="num">1:1 Completed</th>
                    <th className="num">Mgr Cancelled</th>
                    <th className="num">Mgr in Working Syncs</th>
                    <th className="num">Weekly Mtgs</th>
                    <th className="num">Back-to-Back</th>
                    <th className="num">Daily Focus</th>
                  </tr>
                </thead>
                <tbody>
                  {world.calendarMetrics.map((c) => (
                    <tr key={c.employeeId}>
                      <td>
                        <strong>{c.employeeName}</strong>
                      </td>
                      <td className="num">
                        {c.oneOnOnesCompletedLast4Weeks}/{c.oneOnOnesScheduledLast4Weeks}
                      </td>
                      <td className="num" style={{ color: c.oneOnOnesCancelledByManager >= 2 ? "#C0392B" : undefined, fontWeight: c.oneOnOnesCancelledByManager >= 2 ? 600 : 400 }}>
                        {c.oneOnOnesCancelledByManager}
                      </td>
                      <td className="num" style={{ color: c.managerAttendedRoutineMeetingsPct >= 55 ? "#B45309" : undefined, fontWeight: c.managerAttendedRoutineMeetingsPct >= 55 ? 600 : 400 }}>
                        {c.managerAttendedRoutineMeetingsPct}%
                      </td>
                      <td className="num">{c.weeklyMeetingHours.toFixed(1)}h</td>
                      <td className="num">{c.backToBackHoursPerWeek.toFixed(1)}h</td>
                      <td className="num" style={{ color: c.dailyFocusBlockHours < 2 ? "#C0392B" : "#0B7A2B", fontWeight: 600 }}>
                        {c.dailyFocusBlockHours.toFixed(1)}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h4 style={{ margin: "0 0 8px", fontSize: 14 }}>Notable Calendar Events</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {world.calendarEvents.map((ev) => (
                <div key={ev.id} className="card-subtle">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <strong>{ev.title}</strong>
                    <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                      {ev.date} · {ev.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: "var(--ink-secondary)", marginTop: 3 }}>{ev.note}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSource === "email" && (
          <div>
            <h3 className="chart-title">Manager&apos;s Email — Metadata &amp; Key Threads</h3>
            <p className="chart-subtitle">
              Scoped strictly to threads sent to or CC&apos;ing you ({world.managerName}) — detects
              after-hours hotfixes, CC-micromanagement habits, and conflicting stakeholder requests.
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>From → To / CC</th>
                    <th>Subject &amp; Excerpt</th>
                    <th>Signals</th>
                  </tr>
                </thead>
                <tbody>
                  {world.emailThreads.map((em) => (
                    <tr key={em.id}>
                      <td className="mono" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                        {em.date}
                      </td>
                      <td style={{ fontSize: 12.5 }}>
                        <strong>{em.from}</strong>
                        <div style={{ color: "var(--ink-muted)" }}>To: {em.to.join(", ")}</div>
                        {em.cc.length > 0 && (
                          <div style={{ color: "var(--ink-muted)" }}>CC: {em.cc.join(", ")}</div>
                        )}
                      </td>
                      <td>
                        <strong>{em.subject}</strong>
                        <div style={{ fontSize: 12.5, color: "var(--ink-secondary)", marginTop: 2 }}>
                          {em.snippet}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {em.sentAfterHours && <span className="badge badge-attention">After-hours</span>}
                          {em.managerCcFlag && <span className="badge badge-watch">Manager CC</span>}
                          {em.tags
                            .filter(
                              (t) =>
                                !(em.sentAfterHours && t === "after-hours") &&
                                !(em.managerCcFlag && t === "manager-cc")
                            )
                            .map((t) => (
                              <span key={t} className="badge badge-neutral">
                                {t}
                              </span>
                            ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSource === "chat" && (
          <div>
            <h3 className="chart-title">Teams / Slack — Public Channel Metadata (No Private DMs)</h3>
            <div className="alert-banner info" style={{ marginBottom: 14 }}>
              <ShieldCheck size={16} color="#2160C4" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                <strong>Privacy boundary:</strong> Manager Agent reads public team-channel activity only.
                Per person it shows help requests and question wait times; who speaks up is shown
                for the team as a whole, and after-hours activity never appears as anyone&apos;s hours.
                Private DMs are excluded and no individual sentiment scoring is performed.
              </span>
            </div>
            <p className="chart-subtitle" style={{ marginBottom: 10 }}>
              Team level: the 2 most vocal people wrote{" "}
              <strong>
                {[...world.chatActivity]
                  .sort((a, b) => b.voiceSharePct - a.voiceSharePct)
                  .slice(0, 2)
                  .reduce((sum, c) => sum + c.voiceSharePct, 0)}
                %
              </strong>{" "}
              of team-channel messages in the last 30 days.
            </p>
            <div className="data-table-wrap" style={{ marginBottom: 18 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th className="num">Inbound Help</th>
                    <th className="num">Avg Question Wait</th>
                  </tr>
                </thead>
                <tbody>
                  {world.chatActivity.map((c) => (
                    <tr key={c.employeeId}>
                      <td>
                        <strong>{c.employeeName}</strong>
                      </td>
                      <td className="num">{c.inboundHelpMentions30d}</td>
                      <td className="num" style={{ color: c.unansweredQuestionsWaitHoursAvg >= 10 ? "#C0392B" : undefined, fontWeight: c.unansweredQuestionsWaitHoursAvg >= 10 ? 600 : 400 }}>
                        {c.unansweredQuestionsWaitHoursAvg.toFixed(1)}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h4 style={{ margin: "0 0 8px", fontSize: 14 }}>Public Channel Excerpts Cited in Briefs</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {world.chatExcerpts.map((ex) => (
                <div key={ex.id} className="card-subtle">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span>
                      <strong className="mono" style={{ color: "var(--accent)", fontSize: 12.5 }}>
                        {ex.channel}
                      </strong>{" "}
                      · <strong>{ex.author}</strong>
                    </span>
                    <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                      {ex.date}
                    </span>
                  </div>
                  <p style={{ margin: "6px 0", fontSize: 13.5 }}>&ldquo;{ex.message}&rdquo;</p>
                  <div style={{ fontSize: 12, color: "var(--ink-secondary)" }}>
                    <strong>Context:</strong> {ex.contextNote} · <em>{ex.privacyNote}</em>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSource === "engagement_survey" && (
          <div>
            <h3 className="chart-title">5-Year Engagement Survey Raw Table (2022–2026)</h3>
            <p className="chart-subtitle">
              All 40 topic-year results (1–5 scale). Individual lowest and highest scores are withheld, and the spread
              is hidden for any year with fewer than 5 respondents, to protect anonymity.
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Dimension</th>
                    <th className="num">Team Mean</th>
                    <th className="num">Spread (SD)</th>
                    <th className="num">Company Bench</th>
                    <th className="num">Respondents</th>
                  </tr>
                </thead>
                <tbody>
                  {world.engagementSurvey.map((s, idx) => (
                    <tr key={`${s.year}-${s.dimension}-${idx}`}>
                      <td className="mono">{s.year}</td>
                      <td>
                        <strong>{s.dimension}</strong>
                      </td>
                      <td className="num">{s.teamMean.toFixed(1)}</td>
                      <td className="num">{spreadShown(s) ? s.teamSd.toFixed(1) : "hidden (n<5)"}</td>
                      <td className="num">{s.companyBenchmark.toFixed(1)}</td>
                      <td className="num">
                        {s.respondents}/{s.teamSize}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSource === "learning" && (
          <div>
            <h3 className="chart-title">Internal Learning Platform (LMS) &amp; Curated Open Resources</h3>
            <p className="chart-subtitle">
              Tracks recent team course completions + real-work transfer status, paired with free
              open-access articles from Wikipedia, Google re:Work and Frontiers in Education.
            </p>
            <div className="data-table-wrap" style={{ marginBottom: 20 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Completed Course</th>
                    <th>Skill Mapped</th>
                    <th className="num">Weeks Ago</th>
                    <th>Applied Live?</th>
                  </tr>
                </thead>
                <tbody>
                  {world.learningActivity.map((l) => (
                    <tr key={`${l.employeeId}-${l.courseTitle}`}>
                      <td>
                        <strong>{l.employeeName}</strong>
                      </td>
                      <td>{l.courseTitle}</td>
                      <td>{l.skillMapped}</td>
                      <td className="num">{l.weeksSinceCompletion.toFixed(1)}w</td>
                      <td>
                        {l.appliedToLiveTicket ? (
                          <span className="badge badge-healthy">Applied to live work</span>
                        ) : (
                          <span className="badge badge-attention">Transfer decay risk (0 tickets)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h4 style={{ margin: "0 0 10px", fontSize: 14 }}>Curated Open Learning Library (Clickable)</h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 10 }}>
              {world.learningCatalog.map((res) => (
                <div key={res.id} className="card-subtle">
                  <div className="mono" style={{ fontSize: 11, color: "var(--accent)", marginBottom: 4 }}>
                    {res.source} · {res.durationMinutes} min
                  </div>
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontWeight: 600, fontSize: 14, display: "inline-flex", alignItems: "center", gap: 5 }}
                  >
                    {res.title} <ExternalLink size={12} />
                  </a>
                  <p style={{ margin: "5px 0 0", fontSize: 12.5, color: "var(--ink-secondary)" }}>
                    {res.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSource === "social" && (
          <div>
            <h3 className="chart-title">Internal Social Media — Viva Engage Feed</h3>
            <p className="chart-subtitle">
              Public recognition shoutouts, knowledge shares, and org updates—used to detect remote
              visibility disparities.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {world.socialPosts.map((p) => (
                <div key={p.id} className="card-subtle">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                    <div>
                      <strong>{p.author}</strong>{" "}
                      <span className="mono" style={{ fontSize: 12, color: "var(--accent)" }}>
                        in {p.channel}
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {p.workModeOfRecognized && (
                        <span className="badge badge-neutral">Recognized: {p.workModeOfRecognized}</span>
                      )}
                      <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                        {p.date} · {p.reactions} reactions
                      </span>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5 }}>{p.excerpt}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSource === "delivery" && (
          <div>
            <h3 className="chart-title">Work &amp; Delivery Tracker (Jira / GitHub — Research Addition)</h3>
            <p className="chart-subtitle">
              Added based on JD-R &amp; collaborative-overload evidence: measures blocking review
              concentration, duplicated work flags, and shipped reliability impact.
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th className="num">Active WIP</th>
                    <th className="num">Blocking Reviews</th>
                    <th className="num">Share of Team Reviews</th>
                    <th className="num">Q4 High-Impact Shipments</th>
                    <th className="num">Public Shoutouts</th>
                    <th className="num">Cycle Time</th>
                    <th>Duplicate KPI Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {world.deliveryMetrics.map((d) => (
                    <tr key={d.employeeId}>
                      <td>
                        <strong>{d.employeeName}</strong>
                      </td>
                      <td className="num">{d.activeWipItems}</td>
                      <td className="num">{d.blockingReviewsOwned}</td>
                      <td className="num" style={{ fontWeight: d.shareOfTeamBlockingReviewsPct >= 35 ? 600 : 400, color: d.shareOfTeamBlockingReviewsPct >= 35 ? "#C0392B" : undefined }}>
                        {d.shareOfTeamBlockingReviewsPct}%
                      </td>
                      <td className="num">{d.highImpactShipmentsQuarter}</td>
                      <td className="num" style={{ color: d.highImpactShipmentsQuarter >= 3 && d.publicRecognitionsQuarter === 0 ? "#B45309" : undefined, fontWeight: d.highImpactShipmentsQuarter >= 3 && d.publicRecognitionsQuarter === 0 ? 600 : 400 }}>
                        {d.publicRecognitionsQuarter}
                      </td>
                      <td className="num">{d.cycleTimeDaysAvg.toFixed(1)}d</td>
                      <td>
                        {d.duplicateMetricWorkFlag ? (
                          <span className="badge badge-watch">Diverging KPI model</span>
                        ) : (
                          <span style={{ color: "var(--ink-muted)", fontSize: 12 }}>Clean</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSource === "ona" && (
          <div>
            <h3 className="chart-title">Organizational Network Metadata (ONA — Research Addition)</h3>
            <p className="chart-subtitle">
              Added based on Cross et al. (2016) &amp; Bauer et al. (2007): captures recurring weekly
              help flows and cross-team bridges without reading private messages.
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>From</th>
                    <th>To</th>
                    <th>Tie Type</th>
                    <th className="num">Weekly Intensity (1–10)</th>
                  </tr>
                </thead>
                <tbody>
                  {world.collaborationEdges.map((e, i) => (
                    <tr key={`${e.fromId}-${e.toId}-${i}`}>
                      <td>{e.fromName}</td>
                      <td>
                        <strong>{e.toName}</strong>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{e.direction.replace(/_/g, " ")}</span>
                      </td>
                      <td className="num">{e.weight}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSource === "goals" && (
          <div>
            <h3 className="chart-title">Team OKRs &amp; Goal Alignment (Research Addition)</h3>
            <p className="chart-subtitle">
              Added based on Locke &amp; Latham and Kleingeld et al. (2011): monitors groupcentric goal
              clarity and conflicting stakeholder definitions.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {world.teamGoals.map((g) => (
                <div key={g.id} className="card-subtle">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
                    <strong>{g.objective}</strong>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <span className="mono" style={{ fontSize: 12 }}>
                        Clarity: {g.clarityScore.toFixed(1)}/5
                      </span>
                      <span
                        className={`badge ${
                          g.status === "conflicting_definition"
                            ? "badge-attention"
                            : g.status === "at_risk"
                            ? "badge-watch"
                            : "badge-healthy"
                        }`}
                      >
                        {g.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                    Sponsor: {g.sponsor} · Owners: {g.owners.join(", ")}
                  </div>
                  {g.conflictNote && (
                    <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--ink-secondary)" }}>
                      {g.conflictNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
