import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Database,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { CadenceMode } from "../../shared/types";
import { NetworkBlockedError, type HealthResponse } from "../api";

interface LandingPageProps {
  health: HealthResponse | null;
  onStart: (params: {
    managerName: string;
    email?: string;
    cadence: CadenceMode;
    website?: string;
  }) => Promise<void>;
}

const RESEARCH_PILLARS = [
  {
    cite: "Frazier et al. (2017) · Englmaier RCT (2024)",
    title: "Psychological Safety & Voice",
    desc: "Spots silent voice concentration & survey dispersion behind passable team means.",
  },
  {
    cite: "Cross et al. (2016) · Bakker JD-R",
    title: "Collaborative Overload",
    desc: "Finds hidden bottlenecks where 3–5% of helpers carry ~40% of blocking reviews.",
  },
  {
    cite: "Google Project Oxygen · Seibert (2011)",
    title: "Coaching vs. Micromanagement",
    desc: "Turns a mirror on your own meeting attendance, CC habits, and cancelled 1:1s.",
  },
  {
    cite: "Colquitt (2001) · Rubenstein (2018)",
    title: "Fairness & Progression",
    desc: "Audits compa-ratio compression and stalled promotion paths—without black-box flight-risk scores.",
  },
  {
    cite: "Bauer et al. (2007) Meta-Analysis (k=70)",
    title: "Newcomer Socialization",
    desc: "Catches remote new hires still at 0 cross-team ties six weeks in, after finishing compliance.",
  },
  {
    cite: "Kluger & DeNisi (1996) · Gallup Q12",
    title: "Task-Focused Recognition",
    desc: "Flags onsite visibility bias when remote reliability work ships without credit.",
  },
  {
    cite: "Kleingeld (2011) · DeChurch (2010)",
    title: "Groupcentric Goal Clarity",
    desc: "Surfaces conflicting stakeholder KPI asks before analysts duplicate SQL models.",
  },
  {
    cite: "Blume et al. (2010) · Salas 7 C's",
    title: "Skill Transfer & Bus Factor",
    desc: "Matches unused LMS courses to live projects and detects single-point skill gaps.",
  },
];

export function LandingPage({ health, onStart }: LandingPageProps) {
  const [managerName, setManagerName] = useState("Alex");
  const [email, setEmail] = useState("");
  const [cadence, setCadence] = useState<CadenceMode>("5day");
  const [userPickedCadence, setUserPickedCadence] = useState(false);
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // The message sits above the form, so after a failed submit it is often off screen.
  useEffect(() => {
    const el = errorRef.current;
    if (!error || !el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top >= 0 && rect.bottom <= window.innerHeight) return;
    el.scrollIntoView({ block: "center", behavior: "instant" });
  }, [error]);

  useEffect(() => {
    if (!userPickedCadence && health && !health.realEmailConfigured) {
      setCadence("sandbox");
    }
  }, [health, userPickedCadence]);

  const selectCadence = (mode: CadenceMode) => {
    setUserPickedCadence(true);
    setCadence(mode);
  };

  const realEmailAvailable = health?.realEmailConfigured ?? false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (cadence !== "sandbox" && !email.trim()) {
      setError("Please enter your email address to receive proactive briefs, or choose Instant Guest Sandbox.");
      return;
    }
    setSubmitting(true);
    try {
      await onStart({
        managerName: managerName.trim() || "Alex",
        email: cadence === "sandbox" ? undefined : email.trim(),
        cadence,
        website,
      });
    } catch (err) {
      if (err instanceof NetworkBlockedError) {
        // Only the email modes reach the server; the sandbox runs in the browser.
        setError(
          `${err.reason} Choose Instant Guest Sandbox below: it runs entirely in your browser, needs no email, and still shows each brief as it would look in your inbox.`
        );
        return;
      }
      setError(err instanceof Error ? err.message : "Could not start simulation.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <div className="brand-mark">
            <span className="brand-dot" aria-hidden="true">
              M
            </span>
            <div>
              <div className="brand-name">Manager Agent</div>
              <div className="brand-sub">A simulated AI agent for people managers</div>
            </div>
          </div>
          <div className="nav-badges">
            <span className="badge badge-neutral">
              <Database size={12} /> 10 Simulated Sources
            </span>
            <span className="badge badge-accent">
              <ShieldCheck size={12} /> Evidence-Based · Zero Surveillance
            </span>
          </div>
        </div>
      </header>

      <div className="hero-band">
        <section className="container hero-grid">
          <div>
            <div className="hero-kicker">Interactive People-Analytics Simulation · One Quarter in 5 Briefs</div>
            <h1 className="hero-title">
              Experience what an evidence-based background agent feels like in a manager&apos;s inbox.
            </h1>
            <p className="hero-lead">
              Step into the role of manager for an 8-person Product &amp; Clinical Analytics team at{" "}
              <strong>Northstar HealthTech</strong> for one simulated quarter. In Weeks 1, 3, 6, 9 and 12, Manager Agent
              scans 10 workplace datasets and sends a brief with transparent evidence and peer-reviewed
              research. You decide what to act on—or dismiss—and later briefs show what happened since.
            </p>

            <div className="pillars-list">
              <div className="pillar-item">
                <h3>
                  <Mail size={15} color="#2160C4" /> Inbox-First Experience
                </h3>
                <p>
                  Receive the five briefs by email, one a day or one every ~20 minutes, or read every
                  brief right in the dashboard.
                </p>
              </div>
              <div className="pillar-item">
                <h3>
                  <Sparkles size={15} color="#2160C4" /> Your Decisions Shape the Quarter
                </h3>
                <p>
                  Approve, adapt, snooze, or dismiss suggested drafts. What you approve improves over the
                  following weeks; what you leave alone tends to drift, and some missed deadlines can&apos;t be undone.
                </p>
              </div>
              <div className="pillar-item">
                <h3>
                  <BookOpen size={15} color="#2160C4" /> Grounded in I-O Psychology
                </h3>
                <p>
                  Every alert cites real meta-analyses (Frazier, Colquitt, Bauer, Kluger &amp; DeNisi,
                  Kleingeld, Blume, Ravid) and links to free open learning resources.
                </p>
              </div>
              <div className="pillar-item">
                <h3>
                  <ShieldCheck size={15} color="#2160C4" /> Honest Guardrails Built In
                </h3>
                <p>
                  Shows confidence levels, alternative explanations, and strict boundaries: no private
                  DM snooping, no keystroke telemetry, no black-box &ldquo;Flight Risk %&rdquo; labels.
                </p>
              </div>
            </div>
          </div>

          <aside className="enroll-card">
            <h2>Start your simulated quarter</h2>
            <p style={{ margin: "0 0 18px", fontSize: 13.5, color: "var(--ink-secondary)" }}>
              Get the Week 1 brief immediately plus a private dashboard link where you can also skip ahead
              to the next brief at your own pace.
            </p>

            {error && (
              <div ref={errorRef} className="alert-banner error" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="manager-name">Your first name (for personalized briefs)</label>
                <input
                  id="manager-name"
                  className="input"
                  type="text"
                  maxLength={48}
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  placeholder="e.g., Alex"
                  required
                />
              </div>

              <div className="field">
                <label>Choose your simulation cadence</label>
                <div className="cadence-options">
                  <label className={`cadence-option ${cadence === "5day" ? "selected" : ""}`}>
                    <input
                      type="radio"
                      name="cadence"
                      value="5day"
                      checked={cadence === "5day"}
                      onChange={() => selectCadence("5day")}
                    />
                    <div>
                      <div className="cadence-option-title">
                        One brief a day{" "}
                        <span className="badge badge-accent" style={{ marginLeft: 4 }}>
                          Inbox feel
                        </span>
                      </div>
                      <div className="cadence-option-desc">
                        Week 1 arrives now; Weeks 3, 6, 9 and 12 follow one a day over the next four days
                        (or skip ahead from the dashboard anytime).
                      </div>
                    </div>
                  </label>

                  <label className={`cadence-option ${cadence === "1day" ? "selected" : ""}`}>
                    <input
                      type="radio"
                      name="cadence"
                      value="1day"
                      checked={cadence === "1day"}
                      onChange={() => selectCadence("1day")}
                    />
                    <div>
                      <div className="cadence-option-title">Fast demo</div>
                      <div className="cadence-option-desc">
                        Week 1 arrives now; the other four briefs arrive every ~20 minutes, so the whole
                        quarter fits in one sitting.
                      </div>
                    </div>
                  </label>

                  <label className={`cadence-option ${cadence === "sandbox" ? "selected" : ""}`}>
                    <input
                      type="radio"
                      name="cadence"
                      value="sandbox"
                      checked={cadence === "sandbox"}
                      onChange={() => selectCadence("sandbox")}
                    />
                    <div>
                      <div className="cadence-option-title">Instant Guest Sandbox (No email needed)</div>
                      <div className="cadence-option-desc">
                        Try the dashboard, read the briefs in the app, and play the whole quarter right
                        now without sharing your email. &ldquo;See the email version&rdquo; shows each brief
                        just as it would look in your inbox. Runs in your browser and saves your progress
                        only there.
                      </div>
                    </div>
                  </label>
                </div>
                <p className="work-network-tip">
                  <strong>On a work computer?</strong> Some company networks block new websites like this
                  one, or hold back their emails. If signing up fails or no brief arrives, choose Instant
                  Guest Sandbox: it runs entirely in your browser, so it works there too.
                </p>
              </div>

              {cadence !== "sandbox" && (
                <div className="field">
                  <label htmlFor="visitor-email">Your email address</label>
                  <input
                    id="visitor-email"
                    className="input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    required
                  />
                  <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 5 }}>
                    {realEmailAvailable ? (
                      <>
                        Used only for the 5 simulation briefs. Every email has a one-click unsubscribe.
                      </>
                    ) : (
                      <>
                        Email delivery is paused right now, so your briefs will appear in the app instead.
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Honeypot anti-bot field */}
              <div className="hp-field" aria-hidden="true">
                <label htmlFor="website-field">Website</label>
                <input
                  id="website-field"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: "100%", padding: "11px 18px", marginTop: 4 }}
                disabled={submitting}
              >
                {submitting
                  ? "Preparing your Week 1 brief..."
                  : cadence === "sandbox"
                  ? "Launch Instant Sandbox"
                  : "Send Week 1 Brief & Open Dashboard"}
                <ArrowRight size={16} />
              </button>
            </form>

            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: "1px solid var(--border)",
                fontSize: 12,
                color: "var(--ink-muted)",
                display: "flex",
                alignItems: "center",
                gap: 7,
              }}
            >
              <CheckCircle2 size={14} color="#0B7A2B" />
              <span>Zero passwords. Zero tracking pixels. 100% synthetic company data.</span>
            </div>
          </aside>
        </section>
      </div>

      <main className="container">

        <section className="section-band">
          <h2 className="section-heading">What the background agent scans — and why</h2>
          <p className="section-sub">
            Instead of arbitrary &ldquo;productivity scores,&rdquo; Manager Agent maps 10 simulated workplace data
            sources (Email, Calendar, Teams/Slack, HRIS, 5-Year Engagement Surveys, LMS + Open Learning,
            Viva Engage, Jira/GitHub, ONA Collaboration Metadata, and Team OKRs) onto eight research-backed
            predictors of high-performing teams.
          </p>

          <div className="domain-grid">
            {RESEARCH_PILLARS.map((p) => (
              <article key={p.title} className="domain-tile">
                <div className="cite">{p.cite}</div>
                <h4>{p.title}</h4>
                <p>{p.desc}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section-band simple-maths">
          <h2 className="section-heading">Simple maths, carefully chosen</h2>
          <p className="section-sub">
            Every insight in Manager Agent comes from counts, shares, averages and week-by-week trends: the maths of a
            good spreadsheet. No machine learning, no predictive models, no hidden scores. What makes a number
            worth acting on is everything around it:
          </p>
          <ul className="simple-maths-list">
            <li>several sources pointing the same way</li>
            <li>a fair comparison: the team median, an even split, or the person&apos;s own past</li>
            <li>a pattern that holds for weeks, not a one-off spike</li>
            <li>the right moment, such as before a calibration deadline rather than after it</li>
            <li>research on why it matters, and one concrete next step</li>
          </ul>
          <p className="section-sub simple-maths-close">
            Simple numbers are also easy to check, to explain to the people they describe, and to challenge. In a
            real company the hard part isn&apos;t the statistics: it&apos;s clean data, clear definitions and earning
            people&apos;s trust.
          </p>
        </section>

        <section className="section-band" style={{ paddingTop: 24, paddingBottom: 42 }}>
          <div className="card-subtle" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Calendar size={18} color="#2160C4" />
              <span style={{ fontSize: 13.5, color: "var(--ink-secondary)" }}>
                <strong>Simulated World:</strong> Northstar HealthTech · Product &amp; Clinical Analytics (8 direct
                reports across Prague, London, Berlin &amp; Remote) · 5-year survey archive (2022–2026)
              </span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
