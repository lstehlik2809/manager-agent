import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, ExternalLink, RotateCcw } from "lucide-react";
import { checkpointLabel, weekOfCheckpoint } from "../../shared/timeline";
import type {
  ActionType,
  DataSourceId,
  FollowUpItem,
  HeldBackItem,
  ProactiveSignal,
  RecordedAction,
  ReviewRow,
  SignalActionOption,
  SignalReasons,
  WorldState,
} from "../../shared/types";
import { ARTICLE_URL } from "../links";
import { TrendChart } from "./Charts";

type TakeAction = (params: {
  signalId: string;
  day: number;
  actionId: string;
  actionType: ActionType;
  actionLabel: string;
}) => Promise<void>;

interface TodayBriefViewProps {
  world: WorldState;
  currentDay: number;
  selectedDay: number;
  focusSignalId: string | null;
  signals: ProactiveSignal[];
  followUps: FollowUpItem[];
  heldBack: HeldBackItem[];
  review: ReviewRow[];
  actions: RecordedAction[];
  busyActionSignalId: string | null;
  advancing: boolean;
  onTakeAction: TakeAction;
  onOpenSource: (source: DataSourceId) => void;
  onGoToSignal: (day: number, signalId: string) => void;
  onGoToDay: (day: number) => void;
  onAdvance: () => void;
  onReset: () => void;
}

const SEVERITY_LABEL: Record<ProactiveSignal["severity"], string> = {
  attention: "Needs attention",
  watch: "Worth watching",
  agreed: "Step agreed",
  positive: "Improving",
};

const CONFIDENCE_LABEL: Record<ProactiveSignal["confidence"], string> = {
  high: "Fairly sure",
  moderate: "Somewhat sure",
  exploratory: "Not sure",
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
  steady: "No clear change",
};

const TONE_ORDER: Record<FollowUpItem["tone"], number> = { worse: 0, better: 1, steady: 2 };

const BUTTON_LABEL: Record<ActionType, string> = {
  approve: "Approve",
  adapt: "Choose this",
  snooze: "Snooze",
  dismiss: "Dismiss",
};

const REASON_LABEL: Array<[keyof SignalReasons, string]> = [
  ["sources", "Sources"],
  ["comparison", "Compared with"],
  ["duration", "For how long"],
  ["timing", "Why now"],
];

const isActed = (a: RecordedAction | undefined) => a?.actionType === "approve" || a?.actionType === "adapt";

export function TodayBriefView({
  world,
  currentDay,
  selectedDay,
  focusSignalId,
  signals,
  followUps,
  heldBack,
  review,
  actions,
  busyActionSignalId,
  advancing,
  onTakeAction,
  onOpenSource,
  onGoToSignal,
  onGoToDay,
  onAdvance,
  onReset,
}: TodayBriefViewProps) {
  const daySignals = signals.filter((s) => s.day === selectedDay);
  const isCurrent = selectedDay === currentDay;
  const isReview = selectedDay === 5;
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

  const countWord = ["Nothing", "One thing", "Two things", "Three things"][daySignals.length] ?? `${daySignals.length} things`;
  const followUpList = isCurrent && followUps.length > 0 && (
    <FollowUps
      title={isReview ? "What happened to each nudge" : "Since your last brief"}
      items={followUps}
      canDecide={(f) => !isReview && !isActed(getRecorded(f.signalId)) && signals.some((s) => s.id === f.signalId && s.statusLabel !== "False alarm")}
      onGoToSignal={onGoToSignal}
    />
  );

  return (
    <div className="today-layout">
      <div>
        <header className="page-head">
          <p className="eyebrow">
            Brief {selectedDay} of 5 · {checkpointLabel(selectedDay)}
          </p>
          <h1 className="page-title">{isReview ? "Your quarter" : `${countWord} worth your attention`}</h1>
          <p className="page-lead">
            {isReview
              ? "What you decided, what happened next, and how much of it was really down to you."
              : "Nothing is sent or changed unless you approve it."}
          </p>
        </header>

        {!isReview && followUpList}

        {daySignals.map((sig) =>
          sig.actions.length === 0 ? (
            <section key={sig.id} id={sig.id} className="signal">
              <h2 className="signal-title">{sig.title}</h2>
              <p className="signal-summary">{sig.summary}</p>
            </section>
          ) : (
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
          )
        )}

        {isReview && followUpList}
        {isReview && review.length > 0 && <QuarterReview world={world} rows={review} />}

        {isCurrent && heldBack.length > 0 && (
          <details className="held-back">
            <summary>Also checked, and left alone ({heldBack.length})</summary>
            <ul>
              {heldBack.map((h) => (
                <li key={h.noticed}>
                  {h.noticed} <span className="muted">{h.reason}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="next-step">
          {!isCurrent ? (
            <button type="button" className="btn btn-secondary" onClick={() => onGoToDay(currentDay)}>
              Back to Week {weekOfCheckpoint(currentDay)}
            </button>
          ) : isReview ? (
            <>
              <p>Play it again with other decisions, or read the thinking behind it.</p>
              <div className="button-row">
                <button type="button" className="btn btn-primary" onClick={onReset}>
                  <RotateCcw size={15} aria-hidden="true" /> Replay the quarter
                </button>
                <a className="btn btn-secondary" href={ARTICLE_URL} target="_blank" rel="noreferrer">
                  Read the article <ExternalLink size={14} aria-hidden="true" />
                </a>
              </div>
            </>
          ) : (
            <>
              <p>
                {daySignals.every((s) => getRecorded(s.id))
                  ? "All decided. See what happens next."
                  : "You can also move on without deciding, as people often do."}
              </p>
              <button type="button" className="btn btn-primary" disabled={advancing} onClick={onAdvance}>
                {advancing ? "Working…" : `Go to Week ${weekOfCheckpoint(currentDay + 1)}`} <ArrowRight size={15} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      <aside className="week-panel" aria-label="This quarter's signals">
        <h2 className="aside-title">This quarter</h2>
        <ol className="week-list">
          {signals.map((s) => {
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
                  {s.actions.length > 0 && (
                    <span className={`week-item-status ${rec ? "done" : ""}`}>
                      {rec ? (
                        <>
                          <CheckCircle2 size={13} aria-hidden="true" /> {DECIDED_LABEL[rec.actionType]}
                        </>
                      ) : (
                        "Open"
                      )}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </aside>
    </div>
  );
}

function FollowUps({
  title,
  items,
  canDecide,
  onGoToSignal,
}: {
  title: string;
  items: FollowUpItem[];
  canDecide: (f: FollowUpItem) => boolean;
  onGoToSignal: (day: number, signalId: string) => void;
}) {
  const sorted = [...items].sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);
  return (
    <section className="followups" aria-label={title}>
      <h2 className="followups-title">{title}</h2>
      <ul className="followup-list">
        {sorted.map((f) => (
          <li key={f.signalId} className="followup-item">
            <span className={`followup-tone tone-${f.tone}`}>{f.label ?? TONE_LABEL[f.tone]}</span>
            <div>
              <p className="followup-line">
                <strong>{f.topic}.</strong> {f.line}
              </p>
              <p className="followup-meta">
                {f.decision} ·{" "}
                <button type="button" className="link-btn small" onClick={() => onGoToSignal(f.raisedDay, f.signalId)}>
                  {canDecide(f) ? "Decide now" : "Open"}
                </button>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function QuarterReview({ world, rows }: { world: WorldState; rows: ReviewRow[] }) {
  const anyActed = rows.some((r) => r.acted);
  return (
    <section className="signal" aria-label="Was it your decision?">
      <h2 className="signal-title">Was it your decision, or would it have happened anyway?</h2>
      <p className="signal-summary">
        {anyActed
          ? "The dashed line shows the same quarter without your step. Only a simulator can draw it. In a real company, you would need a similar team that did not get the nudge, or a rollout in stages."
          : "You took no steps, so these lines show what happens by itself. Without them, it is easy to credit a nudge for something that would have come anyway."}
      </p>
      <div className="trend-grid">
        {rows.map((r) => {
          const trend = world.metricTrends.find((t) => t.id === r.trendId)!;
          return (
            <figure key={r.trendId} className="trend-cell">
              <figcaption className="trend-cell-title">{trend.label}</figcaption>
              <TrendChart trend={trend} currentWeek={world.week} showWithoutStep small />
              <p className="review-text">{r.text}</p>
            </figure>
          );
        })}
      </div>
    </section>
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

  const chosen = sig.actions.find((a) => a.id === recorded?.actionId);
  const main = chosen ?? sig.actions.find((a) => a.type === "approve") ?? sig.actions[0];
  const others = sig.actions.filter((a) => a.id !== main.id);
  // A step taken in an earlier week has already played out; changing it now would rewrite history.
  const settled = isActed(recorded) && recorded!.day < currentDay;
  const quarterOver = currentDay === 5;
  const closed = settled || quarterOver || sig.statusLabel === "False alarm";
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
    });

  const draft = (opt: SignalActionOption) =>
    opt.draftBody && openDraftId === opt.id ? (
      <div className="draft-preview">
        <p className="draft-title">{opt.draftTitle ?? "Draft"}</p>
        {opt.draftBody}
        <p className="draft-note">A starting point. Put it in your own words before you use it.</p>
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
        {openDraftId === opt.id ? "Hide draft" : "See draft"}
      </button>
    ) : null;

  return (
    <article id={sig.id} className={`signal ${focused ? "is-focused" : ""}`}>
      <p className="signal-kicker">
        <span className={`sev sev-${sig.severity}`}>{sig.statusLabel ?? SEVERITY_LABEL[sig.severity]}</span>
        <span className="muted"> · {sig.domainLabel}</span>
        {sig.reasons && <span className="muted"> · {CONFIDENCE_LABEL[sig.confidence]}</span>}
      </p>
      <h2 className="signal-title">{sig.title}</h2>
      <p className="signal-summary">{sig.summary}</p>
      {sig.adaptiveNote && <p className="signal-note">{sig.adaptiveNote}</p>}

      {trend && (
        <figure className="signal-trend">
          <figcaption className="signal-trend-title">{trend.label}</figcaption>
          <TrendChart trend={trend} currentWeek={world.week} />
        </figure>
      )}

      {sig.reasons && (
        <section className="reasons" aria-label="Why this is worth your attention">
          <h3 className="reasons-title">Why this is worth your attention</h3>
          <dl>
            {REASON_LABEL.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{sig.reasons![key]}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {!(closed && !chosen) && (
        <section className="suggestion" aria-label={chosen ? "Your decision" : "Suggested next step"}>
          <p className="suggestion-label">
            {chosen ? (
              <>
                <CheckCircle2 size={13} aria-hidden="true" /> Your decision: {DECIDED_LABEL[chosen.type]} in Week {weekOfCheckpoint(recorded!.day)}
              </>
            ) : (
              "Suggested next step"
            )}
          </p>
          <p className="suggestion-title">{main.label}</p>
          <p className="suggestion-desc">{main.description}</p>
          {draft(main)}
          <div className="suggestion-actions">
            {!chosen && (
              <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => choose(main)}>
                {busy ? "Saving…" : BUTTON_LABEL[main.type]}
              </button>
            )}
            {draftToggle(main)}
          </div>
        </section>
      )}

      {!closed && (
        <details className="more">
          <summary>{chosen ? "Change your mind" : "Other options"}</summary>
          <div className="more-body">
            {others.map((opt) => (
              <div key={opt.id} className="option-row">
                <div className="option-text">
                  <p className="option-title">{opt.label}</p>
                  <p className="option-desc">{opt.description}</p>
                  {draft(opt)}
                </div>
                <div className="option-actions">
                  {draftToggle(opt)}
                  <button type="button" className="btn btn-sm btn-secondary" disabled={busy} onClick={() => choose(opt)}>
                    {BUTTON_LABEL[opt.type]}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      <details className="more">
        <summary>The numbers, the doubts and the research</summary>
        <div className="more-body prose-sm">
          <dl className="key-numbers">
            {sig.evidence.map((ev) => (
              <div key={ev.metric}>
                <dt>{ev.metric}</dt>
                <dd className="key-value">{ev.value}</dd>
                <dd className="key-compare">{ev.comparator}</dd>
              </div>
            ))}
          </dl>
          <p>
            <button type="button" className="link-btn small" onClick={() => onOpenSource(sig.evidence[0]?.source ?? "hris")}>
              See the source data
            </button>
          </p>
          <p>
            <strong>Why it matters.</strong> {sig.whyItMatters}
          </p>
          <p>
            <strong>{CONFIDENCE_LABEL[sig.confidence]}.</strong> {sig.confidenceRationale}
          </p>
          <p>
            <strong>Other possible explanations:</strong>
          </p>
          <ul>
            {sig.alternativeExplanations.map((alt) => (
              <li key={alt}>{alt}</li>
            ))}
          </ul>
          <p>
            <strong>Privacy.</strong> {sig.privacyGuardrail}
          </p>
          <p>
            <strong>Research.</strong> {sig.research.citation}: {sig.research.finding} <em>{sig.research.limit}</em>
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
