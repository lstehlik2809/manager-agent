import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ExternalLink } from "lucide-react";
import { buildBrief } from "../../shared/detector";
import type { CadenceMode } from "../../shared/types";
import { NetworkBlockedError, type HealthResponse } from "../api";
import { ARTICLE_URL } from "../links";

interface LandingPageProps {
  health: HealthResponse | null;
  onStart: (params: {
    managerName: string;
    email?: string;
    cadence: CadenceMode;
    website?: string;
  }) => Promise<void>;
}

const WORTH_IT = [
  ["Several sources agree.", "The calendar, the reviews and an email all point the same way."],
  ["The comparison is fair.", "Against the team, an even split, or the person's own past."],
  ["It has lasted.", "Weeks, not one bad Tuesday."],
  ["The moment is right.", "Before the pay calibration closes, not after."],
  ["There is one next step.", "Small, concrete, and yours to turn down."],
];

const RED_LINES = [
  "No reading of private messages",
  "No flight-risk scores, or any other hidden score",
  "No tracking of after-hours activity or sick days",
  "No survey details that could point to one person",
  "Nothing goes to anyone without your approval",
];

export function LandingPage({ health, onStart }: LandingPageProps) {
  const [managerName, setManagerName] = useState("Alex");
  const [email, setEmail] = useState("");
  const [cadence, setCadence] = useState<CadenceMode>("sandbox");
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

  const byEmail = cadence !== "sandbox";
  const emailPaused = health !== null && !health.realEmailConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (byEmail && !email.trim()) {
      setError("Please enter your email address, or choose to read the briefs in your browser.");
      return;
    }
    setSubmitting(true);
    try {
      await onStart({
        managerName: managerName.trim() || "Alex",
        email: byEmail ? email.trim() : undefined,
        cadence,
        website,
      });
    } catch (err) {
      if (err instanceof NetworkBlockedError) {
        // Only the email modes reach the server; the other one runs in the browser.
        setError(`${err.reason} Choose “In your browser” below: it needs no email and works on this network too.`);
        return;
      }
      setError(err instanceof Error ? err.message : "Could not start the simulation.");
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
              <div className="brand-sub">A simulation with a fictional team</div>
            </div>
          </div>
          <a href={ARTICLE_URL} target="_blank" rel="noreferrer" className="inline-link">
            Read the article <ExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
      </header>

      <div className="hero-band">
        <section className="container hero-grid">
          <div>
            <h1 className="hero-title">People analytics that comes to you</h1>
            <p className="hero-lead">
              Nobody has to open a dashboard. An agent goes through the data a company already has and writes to the manager
              only when something needs attention.
            </p>
            <p className="hero-lead">
              Try it from the manager&apos;s side: you have a team of eight, one quarter and five short briefs. You decide what to
              do about each nudge, and the next brief shows what happened since.
            </p>
            <BriefPreview />
          </div>

          <aside className="enroll-card">
            <h2>Start your quarter</h2>

            {error && (
              <div ref={errorRef} className="alert-banner error" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="field">
                <label className="field-label" htmlFor="manager-name">
                  Your first name
                </label>
                <input
                  id="manager-name"
                  className="input"
                  type="text"
                  maxLength={48}
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  required
                />
              </div>

              <fieldset className="field">
                <legend className="field-label">Where do you want to read the briefs?</legend>
                <div className="cadence-options">
                  <RadioOption
                    name="channel"
                    value="sandbox"
                    checked={!byEmail}
                    onChange={() => setCadence("sandbox")}
                    title="In your browser"
                    desc="The whole quarter in one sitting, about 15 minutes. No email address, and it works on company networks."
                  />
                  <RadioOption
                    name="channel"
                    value="email"
                    checked={byEmail}
                    disabled={emailPaused}
                    onChange={() => setCadence("5day")}
                    title="In your real inbox"
                    desc={
                      emailPaused
                        ? "Email delivery is paused right now."
                        : "Closest to the real thing. The first brief arrives right away."
                    }
                  />
                </div>
              </fieldset>

              {byEmail && (
                <>
                  <div className="field">
                    <label className="field-label" htmlFor="visitor-email">
                      Your email address
                    </label>
                    <input
                      id="visitor-email"
                      className="input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                    />
                    <p className="field-help">Used only for these five briefs. You can stop them with one click.</p>
                  </div>
                  <fieldset className="field">
                    <legend className="field-label">How often?</legend>
                    <div className="pace-options">
                      <label>
                        <input type="radio" name="pace" checked={cadence === "5day"} onChange={() => setCadence("5day")} /> One a day
                      </label>
                      <label>
                        <input type="radio" name="pace" checked={cadence === "1day"} onChange={() => setCadence("1day")} /> Every 20
                        minutes or so
                      </label>
                    </div>
                  </fieldset>
                </>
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

              <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                {submitting ? "Preparing your first brief…" : byEmail ? "Send me the first brief" : "Open my inbox"}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </form>
          </aside>
        </section>
      </div>

      <main className="container">
        <section className="section-band">
          <h2 className="section-heading">What makes a number worth your attention</h2>
          <p className="section-sub">
            Behind every nudge are counts, shares, averages and trends. There is no machine learning and no hidden score, so
            you can check each number, explain it, and argue with it.
          </p>
          <ol className="criteria">
            {WORTH_IT.map(([title, text]) => (
              <li key={title}>
                <strong>{title}</strong> {text}
              </li>
            ))}
          </ol>
        </section>

        <section className="section-band">
          <h2 className="section-heading">What it will not do</h2>
          <ul className="red-lines">
            {RED_LINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="section-sub">
            Not every nudge is right either. When Manager Agent is not sure, it says so. The company, the people and all the
            data are made up.
          </p>
        </section>
      </main>
    </div>
  );
}

function RadioOption({
  title,
  desc,
  ...input
}: { title: string; desc: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "title" | "type">) {
  return (
    <label className={`cadence-option ${input.checked ? "selected" : ""} ${input.disabled ? "disabled" : ""}`}>
      <input type="radio" {...input} />
      <span>
        <span className="cadence-option-title">{title}</span>
        <span className="cadence-option-desc">{desc}</span>
      </span>
    </label>
  );
}

/** A real piece of the first brief, computed the same way as in the simulation. */
function BriefPreview() {
  const signal = useMemo(() => buildBrief("Alex", 1, []).signals[0], []);
  const step = signal.actions.find((a) => a.type === "approve");
  return (
    <figure className="brief-preview" aria-label="Example from the first brief">
      <figcaption>
        <strong>Manager Agent</strong> <span>Mon 7 Dec, 08:00</span>
      </figcaption>
      <p className="brief-preview-title">{signal.title}</p>
      <p>{signal.summary}</p>
      <p>
        <strong>Why now:</strong> {signal.reasons?.timing}
      </p>
      <p>
        <strong>Suggested next step:</strong> {step?.label}
      </p>
    </figure>
  );
}
