import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { FastForward, RotateCcw, UserX } from "lucide-react";
import { CHECKPOINTS, weekOfCheckpoint } from "../../shared/timeline";
import type { ActionType, DataSourceId, SessionSnapshot } from "../../shared/types";
import { AgentInboxView } from "./AgentInboxView";
import { DataExplorerView } from "./DataExplorerView";
import { Drawer } from "./Drawer";
import { ScienceView } from "./ScienceView";
import { TeamSignalsView } from "./TeamSignalsView";
import { TodayBriefView } from "./TodayBriefView";

type TabId = "today" | "team" | "how";
type DrawerId = "data" | "emails" | null;

interface DashboardShellProps {
  snapshot: SessionSnapshot;
  onTakeAction: (params: {
    signalId: string;
    day: number;
    actionId: string;
    actionType: ActionType;
    actionLabel: string;
    customNote?: string;
  }) => Promise<void>;
  onAdvanceDay: (sendRealEmail: boolean) => Promise<void>;
  onReset: () => Promise<void>;
  onUnsubscribe: () => Promise<void>;
  onLeaveToHome: () => void;
}

function readInitialLink(currentDay: number): { day: number; signalId: string | null } {
  const params = new URLSearchParams(window.location.search);
  const qDay = Number(params.get("day"));
  const day = Number.isInteger(qDay) && qDay >= 1 && qDay <= currentDay ? qDay : currentDay;
  return { day, signalId: params.get("signal") };
}

export function DashboardShell({
  snapshot,
  onTakeAction,
  onAdvanceDay,
  onReset,
  onUnsubscribe,
  onLeaveToHome,
}: DashboardShellProps) {
  const { session, world, signals, actions, emails } = snapshot;

  const [initialLink] = useState(() => readInitialLink(session.currentDay));
  const [activeTab, setActiveTab] = useState<TabId>("today");
  const [selectedDay, setSelectedDay] = useState<number>(initialLink.day);
  const [focusSignalId, setFocusSignalId] = useState<string | null>(initialLink.signalId);
  const [drawer, setDrawer] = useState<DrawerId>(null);
  const [activeSource, setActiveSource] = useState<DataSourceId>("hris");
  const [busyActionSignalId, setBusyActionSignalId] = useState<string | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [sendRealOnAdvance, setSendRealOnAdvance] = useState<boolean>(session.realEmailEnabled);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const closeDrawer = useCallback(() => setDrawer(null), []);

  // A new week or tab starts at the top of the page. When a specific signal is
  // being opened (email deep link, "This quarter" list), TodayBriefView scrolls
  // to that card instead.
  const previousView = useRef({ day: selectedDay, tab: activeTab });
  useLayoutEffect(() => {
    const prev = previousView.current;
    if (prev.day === selectedDay && prev.tab === activeTab) return;
    previousView.current = { day: selectedDay, tab: activeTab };
    if (focusSignalId) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [selectedDay, activeTab, focusSignalId]);

  const handleAdvance = async () => {
    setAdvancing(true);
    setBannerMessage(null);
    try {
      const targetDay = Math.min(5, session.currentDay + 1);
      await onAdvanceDay(sendRealOnAdvance);
      setSelectedDay(targetDay);
      setFocusSignalId(null);
      setActiveTab("today");
      setBannerMessage(
        `Week ${weekOfCheckpoint(targetDay)} is here.${sendRealOnAdvance && session.realEmailEnabled ? " The brief is also on its way to your inbox." : ""}`
      );
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : "Could not move to the next brief.");
    } finally {
      setAdvancing(false);
    }
  };

  const handleAction = async (params: {
    signalId: string;
    day: number;
    actionId: string;
    actionType: ActionType;
    actionLabel: string;
    customNote?: string;
  }) => {
    setBusyActionSignalId(params.signalId);
    setBannerMessage(null);
    try {
      await onTakeAction(params);
    } finally {
      setBusyActionSignalId(null);
    }
  };

  const handleReset = async () => {
    setBannerMessage(null);
    await onReset();
    setSelectedDay(1);
    setFocusSignalId(null);
    setActiveTab("today");
    setBannerMessage("Back to Week 1. Try different decisions and see how the quarter changes.");
  };

  const handleUnsub = async () => {
    await onUnsubscribe();
    setBannerMessage("Emails stopped. You can keep using this dashboard.");
  };

  const openSource = (src: DataSourceId) => {
    setActiveSource(src);
    setDrawer("data");
  };

  const goToSignal = (day: number, signalId: string) => {
    setSelectedDay(day);
    setFocusSignalId(signalId);
    setActiveTab("today");
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "today", label: "Today" },
    { id: "team", label: "Team" },
    { id: "how", label: "How it works" },
  ];

  return (
    <div>
      <header className="dash-header">
        <div className="dash-top">
          <div className="dash-top-left">
            <button
              type="button"
              onClick={onLeaveToHome}
              className="brand-mark brand-button"
              title="Back to the Manager Agent home page"
            >
              <span className="brand-dot" aria-hidden="true">
                M
              </span>
              <span>
                <span className="brand-name">Manager Agent</span>
                <span className="brand-sub">
                  {world.companyName} · fictional team
                </span>
              </span>
            </button>

            <div className="day-stepper" role="group" aria-label="Brief (week of the quarter)">
              {CHECKPOINTS.map(({ index: d, week }) => {
                const locked = d > session.currentDay;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={locked}
                    aria-pressed={selectedDay === d}
                    className={`day-pill ${selectedDay === d ? "active" : ""} ${locked ? "locked" : ""}`}
                    onClick={() => {
                      setSelectedDay(d);
                      setFocusSignalId(null);
                      setActiveTab("today");
                    }}
                  >
                    Wk {week}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="dash-top-right">
            {session.currentDay < 5 && (
              <>
                {session.realEmailEnabled && (
                  <label className="inline-check">
                    <input
                      type="checkbox"
                      checked={sendRealOnAdvance}
                      onChange={(e) => setSendRealOnAdvance(e.target.checked)}
                    />
                    Also email me
                  </label>
                )}
                <button type="button" className="btn btn-primary btn-sm" disabled={advancing} onClick={handleAdvance}>
                  <FastForward size={14} />
                  {advancing ? "Working…" : `Go to Week ${weekOfCheckpoint(session.currentDay + 1)}`}
                </button>
              </>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleReset} title="Start the quarter again">
              <RotateCcw size={14} /> Reset
            </button>
            {session.emailMasked && session.status === "active" && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleUnsub} title="Stop simulation emails">
                <UserX size={14} /> Stop emails
              </button>
            )}
          </div>
        </div>

        <nav className="dash-tabs" aria-label="Dashboard sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={activeTab === t.id ? "page" : undefined}
              className={`dash-tab ${activeTab === t.id ? "active" : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="dash-main">
        {session.realEmailEnabled && session.emailMasked && session.currentDay === 1 && !bannerMessage && (
          <div className="alert-banner info" role="status">
            Your Week 1 brief was sent to {session.emailMasked}. If it landed in Spam or Promotions, mark it
            “Not spam” so the next briefs reach your main inbox.
          </div>
        )}

        {bannerMessage && (
          <div className="alert-banner info" role="status">
            {bannerMessage}
          </div>
        )}

        {activeTab === "today" && (
          <TodayBriefView
            world={world}
            currentDay={session.currentDay}
            selectedDay={selectedDay}
            focusSignalId={focusSignalId}
            signals={signals}
            followUps={snapshot.followUps ?? []}
            actions={actions}
            busyActionSignalId={busyActionSignalId}
            emailCount={emails.length}
            onTakeAction={handleAction}
            onOpenSource={openSource}
            onOpenEmails={() => setDrawer("emails")}
            onGoToSignal={goToSignal}
          />
        )}

        {activeTab === "team" && <TeamSignalsView world={world} />}

        {activeTab === "how" && (
          <ScienceView onOpenData={() => openSource("hris")} onOpenEmails={() => setDrawer("emails")} />
        )}
      </main>

      <Drawer open={drawer === "data"} title="Source data" onClose={closeDrawer}>
        <DataExplorerView world={world} activeSource={activeSource} onSelectSource={setActiveSource} />
      </Drawer>

      <Drawer open={drawer === "emails"} title="Emails Manager Agent sent you" onClose={closeDrawer}>
        <AgentInboxView
          emails={emails}
          realEmailEnabled={session.realEmailEnabled}
          emailMasked={session.emailMasked}
        />
      </Drawer>
    </div>
  );
}
