import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { CHECKPOINTS, formatShortDate, getCheckpoint } from "../../shared/timeline";
import type { EmailLogItem, EmailThreadRecord, WorldState } from "../../shared/types";

interface InboxViewProps {
  world: WorldState;
  emails: EmailLogItem[];
  selectedDay: number;
  emailMasked: string | null;
  onGoToSignal: (day: number, signalId: string) => void;
  onGoToDay: (day: number) => void;
}

interface InboxItem {
  key: string;
  date: string;
  from: string;
  subject: string;
  preview: string;
  brief?: EmailLogItem;
  thread?: EmailThreadRecord;
}

const briefKey = (day: number) => `brief-${day}`;

/** The manager's inbox: the agent's briefs among the ordinary email of the story. */
export function InboxView({ world, emails, selectedDay, emailMasked, onGoToSignal, onGoToDay }: InboxViewProps) {
  const items = useMemo<InboxItem[]>(() => {
    const briefs = CHECKPOINTS.flatMap((cp) => {
      const brief = emails.find((e) => e.day === cp.index);
      return brief
        ? [{ key: briefKey(cp.index), date: `${cp.date} 08:00`, from: "Manager Agent", subject: brief.subject, preview: brief.preheader, brief }]
        : [];
    });
    const threads = world.emailThreads
      .filter((t) => t.to.includes(world.managerName) && t.date >= CHECKPOINTS[0].date)
      .map((t) => ({ key: t.id, date: t.date, from: t.from, subject: t.subject, preview: t.snippet, thread: t }));
    return [...briefs, ...threads].sort((a, b) => b.date.localeCompare(a.date));
  }, [emails, world]);

  const [selectedKey, setSelectedKey] = useState(briefKey(selectedDay));
  // Phones show either the list or one message.
  const [reading, setReading] = useState(true);
  useEffect(() => {
    setSelectedKey(briefKey(selectedDay));
    setReading(true);
  }, [selectedDay]);

  const active = items.find((i) => i.key === selectedKey) ?? items[0];
  const cp = getCheckpoint(selectedDay);

  return (
    <div>
      <header className="page-head">
        <p className="eyebrow">
          {cp.dateLabel} · Week {cp.week} of 12
        </p>
        <h1 className="page-title">Your inbox</h1>
        <p className="page-lead">
          {selectedDay === 1
            ? "It's Monday morning and Manager Agent has written to you. Open an item in its email to see the numbers and decide."
            : "There is a new brief from Manager Agent, next to the other email of the past weeks."}
        </p>
      </header>

      <div className={`inbox ${reading ? "is-reading" : ""}`}>
        <ul className="inbox-list" aria-label="Messages">
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                className={`inbox-item ${active?.key === item.key ? "selected" : ""}`}
                aria-current={active?.key === item.key ? "true" : undefined}
                onClick={() => {
                  setSelectedKey(item.key);
                  setReading(true);
                }}
              >
                <span className="inbox-row">
                  <span className={`inbox-from ${item.brief ? "agent" : ""}`}>{item.from}</span>
                  <span className="inbox-date">{formatShortDate(item.date)}</span>
                </span>
                <span className="inbox-subject">{item.subject}</span>
                <span className="inbox-preview">{item.preview}</span>
              </button>
            </li>
          ))}
        </ul>

        {active && (
          <article className="inbox-message">
            <button type="button" className="btn btn-ghost btn-sm inbox-back" onClick={() => setReading(false)}>
              <ArrowLeft size={14} aria-hidden="true" /> All messages ({items.length})
            </button>
            <header className="inbox-message-head">
              <h2 className="inbox-message-subject">{active.subject}</h2>
              <p className="inbox-message-meta">
                {active.from} to {active.brief ? "you" : active.thread!.to.join(", ")}
                {active.thread && active.thread.cc.length > 0 && `, cc ${active.thread.cc.join(", ")}`}
                {active.brief?.deliveryStatus === "sent" && emailMasked && ` (also sent to ${emailMasked})`}
                {active.brief?.deliveryStatus === "failed" && " (the real email could not be delivered, so read it here)"}
              </p>
            </header>
            {active.brief ? (
              <BriefEmail email={active.brief} onGoToSignal={onGoToSignal} onGoToDay={onGoToDay} />
            ) : (
              <p className="inbox-body">{active.thread!.snippet}</p>
            )}
          </article>
        )}
      </div>
    </div>
  );
}

/**
 * The email exactly as it is sent. The frame may not run scripts, so the page around it handles the
 * clicks: a link to a signal opens it here instead of loading the whole app inside the frame.
 */
function BriefEmail({
  email,
  onGoToSignal,
  onGoToDay,
}: {
  email: EmailLogItem;
  onGoToSignal: (day: number, signalId: string) => void;
  onGoToDay: (day: number) => void;
}) {
  const [height, setHeight] = useState(900);

  const onLoad = (e: SyntheticEvent<HTMLIFrameElement>) => {
    const frame = e.currentTarget;
    const doc = frame.contentDocument;
    if (!doc) return;
    const fit = () => setHeight(doc.documentElement.offsetHeight);
    fit();
    new ResizeObserver(fit).observe(doc.documentElement);
    doc.addEventListener("click", (ev) => {
      const link = (ev.target as Element | null)?.closest("a");
      if (!link) return;
      ev.preventDefault();
      const url = new URL(link.href);
      const day = Number(url.searchParams.get("day"));
      const signal = url.searchParams.get("signal");
      if (day && signal) onGoToSignal(day, signal);
      else if (day) onGoToDay(day);
      else window.open(link.href, "_blank", "noopener");
    });
  };

  return (
    <iframe
      key={email.id}
      title={email.subject}
      className="email-iframe"
      sandbox="allow-same-origin"
      srcDoc={email.htmlBody}
      style={{ height }}
      onLoad={onLoad}
    />
  );
}
