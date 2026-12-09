import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink } from "lucide-react";
import { checkpointLabel, weekOfCheckpoint } from "../../shared/timeline";
import { TrendChart } from "./Charts";
import type {
  ActionType,
  DataSourceId,
  FollowUpItem,
  ProactiveSignal,
  RecordedAction,
  SignalActionOption,
  WorldState,
} from "../../shared/types";

type TakeAction = (params: {
  signalId: string;
  day: number;
  actionId: string;
  actionType: ActionType;
  actionLabel: string;
  customNote?: string;
}) => Promise<void>;

interface TodayBriefViewProps {
  world: WorldState;
  currentDay: number;
  selectedDay: number;
  focusSignalId: string | null;
  signals: ProactiveSignal[];
  followUps: FollowUpItem[];
  actions: RecordedAction[];
  busyActionSignalId: string | null;
  emailCount: number;
  onTakeAction: TakeAction;
  onOpenSource: (source: DataSourceId) => void;
  onOpenEmails: () => void;
  onGoToSignal: (day: number, signalId: string) => void;
}

const SEVERITY_LABEL: Record<ProactiveSignal["severity"], string> = {
  attention: "Needs attention",
  watch: "Worth watching",
  positive: "Improving",
};

const CONFIDENCE_LABEL: Record<ProactiveSignal["confidence"], string> = {
  high: "Fairly sure",
  moderate: "Somewhat sure",
  exploratory: "Unsure — check before acting",
};

const DECIDED_LABEL: Record<ActionType, string> = {
  approve: "Approved",
  adapt: "Adapted",
  snooze: "Snoozed",
  dismiss: "Dismissed",
};

const TONE_LABEL: Record<FollowUpItem["tone"], string> = {
  worse: "Worse",
  better: "Better",
  steady: "No change",
};

const TONE_ORDER: Record<FollowUpItem["tone"], number> = { worse: 0, better: 1, steady: 2 };

const BUTTON_LABEL: Record<ActionType, string> = {
  approve: "Approve",
  adapt: "Choose this",
  snooze: "Snooze",
  dismiss: "Dismiss",
};

export function TodayBriefView({
  world,
  currentDay,
  selectedDay,
  focusSignalId,
  signals,
  followUps,
  actions,
  busyActionSignalId,
  emailCount,
  onTakeAction,
  onOpenSource,
  onOpenEmails,
  onGoToSignal,
}: TodayBriefViewProps) {
  const daySignals = signals.filter((s) => s.day === selectedDay);
  const quarterSignals = signals.filter((s) => s.day <= currentDay).sort((a, b) => a.day - b.day);
  const showFollowUps = selectedDay === currentDay && followUps.length > 0;
  const sortedFollowUps = [...followUps].sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);
  const getRecorded = (signalId: string) => actions.find((a) => a.signalId === signalId);

  // Honour deep links from the email (?signal=…) and clicks in the "This quarter" list.
  useEffect(() => {
    if (!focusSignalId) return;
    // Wait a frame so the day's cards are laid out before scrolling.
    const timer = window.setTimeout(() => {
      const el = document.getElementById(focusSignalId);
      if (!el) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusSignalId, selectedDay]);

  const NUMBER_WORDS = ["No things", "One thing", "Two things", "Three things"];
  const countWord = NUMBER_WORDS[daySignals.length] ?? `${daySignals.length} things`;

  return (
    <div className="today-layout">
      <div>
        <header className="page-head">
          <p className="eyebrow">
            Brief {selectedDay} of 5 · {checkpointLabel(selectedDay)}
          </p>
          <h1 className="page-title">{countWord} worth your attention this week</h1>
          <p className="page-lead">
            Manager Agent went through your calendar, email, chat and team data. Nothing is sent or changed
            unless you approve it.
            {emailCount > 0 && (
              <>
                {" "}
                <button type="button" className="link-btn" onClick={onOpenEmails}>
                  See the email version
                </button>
              </>
            )}
          </p>
        </header>

        {showFollowUps && (
          <section className="followups" aria-label="Since your last brief">
            <h2 className="followups-title">Since your last brief</h2>
            <ul className="followup-list">
              {sortedFollowUps.map((f) => (
                <li key={f.signalId} className="followup-item">
                  <span className={`followup-tone tone-${f.tone}`}>{TONE_LABEL[f.tone]}</span>
                  <div>
                    <p className="followup-line">
                      <strong>{f.topic}.</strong> {f.line}
                    </p>
                    <p className="followup-meta">
                      Raised in Week {f.raisedWeek} · {f.decision} ·{" "}
                      <button type="button" className="link-btn small" onClick={() => onGoToSignal(f.raisedDay, f.signalId)}>
                        Open
                      </button>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {daySignals.map((sig) => (
          <SignalCard
            key={sig.id}
            signal={sig}
            currentDay={currentDay}
            world={world}
            recorded={getRecorded(sig.id)}
            focused={focusSignalId === sig.id}
            busy={busyActionSignalId === sig.id}
            onTakeAction={onTakeAction}
            onOpenSource={onOpenSource}
          />
        ))}
      </div>

      <aside className="week-panel" aria-label="This quarter's signals">
        <h2 className="aside-title">This quarter</h2>
        <ol className="week-list">
          {quarterSignals.map((s) => {
            const rec = getRecorded(s.id);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  className={`week-item ${s.day === selectedDay ? "current" : ""}`}
                  onClick={() => onGoToSignal(s.day, s.id)}
                >
                  <span className="week-item-day">Week {weekOfCheckpoint(s.day)}</span>
                  <span className="week-item-title">{s.title}</span>
                  <span className={`week-item-status ${rec ? "done" : ""}`}>
                    {rec ? (
                      <>
                        <CheckCircle2 size={13} aria-hidden="true" /> {DECIDED_LABEL[rec.actionType]}
                      </>
                    ) : (
                      "Open"
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </aside>
    </div>
  );
}

function SignalCard({
  signal: sig,
  currentDay,
  world,
  recorded,
  focused,
  busy,
  onTakeAction,
  onOpenSource,
}: {
  signal: ProactiveSignal;
  currentDay: number;
  world: WorldState;
  recorded: RecordedAction | undefined;
  focused: boolean;
  busy: boolean;
  onTakeAction: TakeAction;
  onOpenSource: (source: DataSourceId) => void;
}) {
  const [openDraftId, setOpenDraftId] = useState<string | null>(null);
  const [note, setNote] = useState<string>(recorded?.customNote ?? "");

  const primary = sig.actions.find((a) => a.type === "approve") ?? sig.actions[0];
  const others = sig.actions.filter((a) => a.id !== primary?.id);
  const learning = world.learningCatalog.find((r) => r.id === sig.learningResourceId);
  const trend = sig.trendId ? world.metricTrends.find((t) => t.id === sig.trendId) : undefined;

  const choose = (opt: SignalActionOption) =>
    onTakeAction({
      signalId: sig.id,
      // The week you decide in is when the step starts to change things.
      day: currentDay,
      actionId: opt.id,
      actionType: opt.type,
      actionLabel: opt.label,
      customNote: note || undefined,
    });

  const draft = (opt: SignalActionOption) =>
    opt.draftBody && openDraftId === opt.id ? (
      <div className="draft-preview">
        <p className="draft-title">{opt.draftTitle ?? "Draft — you can edit it before sending"}</p>
        {opt.draftBody}
        <p className="draft-note">A starting point: put it in your own words before you send it.</p>
      </div>
    ) : null;

  const draftToggle = (opt: SignalActionOption) =>
    opt.draftBody ? (
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-expanded={openDraftId === opt.id}
        onClick={() => setOpenDraftId(openDraftId === opt.id ? null : opt.id)}
      >
        {openDraftId === opt.id ? "Hide draft" : "Preview draft"}
      </button>
    ) : null;

  const actionButton = (opt: SignalActionOption, primaryStyle: boolean) => {
    const chosen = recorded?.actionId === opt.id;
    return (
      <button
        type="button"
        className={`btn btn-sm ${primaryStyle && !chosen ? "btn-primary" : "btn-secondary"}`}
        disabled={busy || chosen}
        onClick={() => choose(opt)}
      >
        {chosen ? (
          <>
            <CheckCircle2 size={14} aria-hidden="true" /> {DECIDED_LABEL[opt.type]}
          </>
        ) : busy ? (
          "Saving…"
        ) : (
          BUTTON_LABEL[opt.type]
        )}
      </button>
    );
  };

  return (
    <article id={sig.id} className={`signal ${focused ? "is-focused" : ""}`}>
      <p className="signal-kicker">
        <span className={`sev sev-${sig.severity}`}>{SEVERITY_LABEL[sig.severity]}</span>
        <span className="muted"> · {sig.domainLabel}</span>
        {recorded && <span className="muted"> · You decided: {DECIDED_LABEL[recorded.actionType]}</span>}
      </p>
      <h2 className="signal-title">{sig.title}</h2>
      <p className="signal-summary">{sig.summary}</p>
      {sig.adaptiveNote && <p className="signal-note">{sig.adaptiveNote}</p>}

      {trend && (
        <figure className="signal-trend">
          <figcaption className="signal-trend-title">{trend.label}, week by week</figcaption>
          <TrendChart trend={trend} currentWeek={world.week} />
        </figure>
      )}

      <dl className="key-numbers">
        {sig.evidence.slice(0, 3).map((ev, i) => (
          <div key={`${ev.recordRef}-${i}`}>
            <dt>{ev.metric}</dt>
            <dd className="key-value">{ev.value}</dd>
            <dd className="key-compare">{ev.comparator}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className="link-btn small" onClick={() => onOpenSource(sig.evidence[0]?.source ?? "hris")}>
        See the source data
      </button>

      {primary && (
        <section className="suggestion" aria-label="Suggested next step">
          <p className="suggestion-label">
            {recorded?.actionId === primary.id ? "Your decision" : "Suggested next step"}
          </p>
          <p className="suggestion-title">{primary.label}</p>
          <p className="suggestion-desc">{primary.description}</p>
          {draft(primary)}
          <div className="suggestion-actions">
            {actionButton(primary, true)}
            {draftToggle(primary)}
          </div>
        </section>
      )}

      {others.length > 0 && (
        <details className="more">
          <summary>Other options</summary>
          <div className="more-body">
            {others.map((opt) => (
              <div key={opt.id} className={`option-row ${recorded?.actionId === opt.id ? "chosen" : ""}`}>
                <div className="option-text">
                  <p className="option-title">{opt.label}</p>
                  <p className="option-desc">{opt.description}</p>
                  {draft(opt)}
                </div>
                <div className="option-actions">
                  {draftToggle(opt)}
                  {actionButton(opt, false)}
                </div>
              </div>
            ))}
            <label className="note-field">
              <span>Private note for your decision log (optional)</span>
              <input
                type="text"
                className="input"
                placeholder="e.g. Ask Priya in Tuesday's 1:1 first"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
        </details>
      )}

      <details className="more">
        <summary>Why Manager Agent flagged this, and how sure it is</summary>
        <div className="more-body prose-sm">
          <p>
            <strong>Why it matters.</strong> {sig.whyItMatters}
          </p>
          <p>
            <strong>How sure: {CONFIDENCE_LABEL[sig.confidence]}.</strong> {sig.confidenceRationale}
          </p>
          {sig.alternativeExplanations.length > 0 && (
            <>
              <p>
                <strong>It could also be:</strong>
              </p>
              <ul>
                {sig.alternativeExplanations.map((alt, i) => (
                  <li key={i}>{alt}</li>
                ))}
              </ul>
            </>
          )}
          <p>
            <strong>Privacy.</strong> {sig.privacyGuardrail}
          </p>
          <p>
            <strong>Research.</strong> {sig.research.citation}: {sig.research.effectSize}
          </p>
          {learning && (
            <p>
              <a href={learning.url} target="_blank" rel="noreferrer" className="inline-link">
                {learning.title} ({learning.durationMinutes} min read) <ExternalLink size={12} aria-hidden="true" />
              </a>
            </p>
          )}
        </div>
      </details>
    </article>
  );
}
