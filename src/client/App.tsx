import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ActionType, CadenceMode, SessionSnapshot } from "../shared/types";
import {
  advanceDay,
  createSession,
  fetchHealth,
  fetchSession,
  recordAction,
  resetSession,
  unsubscribeSession,
  type HealthResponse,
} from "./api";
import { DashboardShell } from "./components/DashboardShell";
import {
  advanceLocalSandbox,
  createLocalSandbox,
  isLocalSandboxToken,
  loadLocalSandbox,
  recordLocalAction,
  resetLocalSandbox,
} from "./localSandbox";
import { LandingPage } from "./components/LandingPage";

function extractTokenFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/s\/([A-Za-z0-9_-]+)\/?$/);
  return match ? match[1] : null;
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [token, setToken] = useState<string | null>(() => extractTokenFromPath(window.location.pathname));
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(token));
  const [loadError, setLoadError] = useState<string | null>(null);

  // Opening a dashboard (or going back home) swaps the page without a real page
  // load, so the browser would keep the old scroll position. Start each view at
  // the top; a reload keeps the browser's own scroll restoration.
  const previousToken = useRef(token);
  useLayoutEffect(() => {
    if (previousToken.current === token) return;
    previousToken.current = token;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [token]);

  useEffect(() => {
    fetchHealth().then(setHealth).catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    const onPop = () => {
      const nextToken = extractTokenFromPath(window.location.pathname);
      setToken(nextToken);
      if (!nextToken) {
        setSnapshot(null);
        setLoadError(null);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    if (snapshot && snapshot.session.token === token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    const load = isLocalSandboxToken(token)
      ? Promise.resolve().then(() => loadLocalSandbox(token))
      : fetchSession(token);
    load
      .then((snap) => {
        if (!cancelled) {
          setSnapshot(snap);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load simulation.");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleStart = async (params: {
    managerName: string;
    email?: string;
    cadence: CadenceMode;
    website?: string;
  }) => {
    // The no-email sandbox runs in the browser, so it works even where a company
    // network blocks requests to the API.
    const res =
      params.cadence === "sandbox" ? createLocalSandbox(params.managerName) : await createSession(params);
    setSnapshot(res.snapshot);
    setToken(res.token);
    window.history.pushState({}, "", `/s/${res.token}`);
  };

  const handleTakeAction = async (params: {
    signalId: string;
    day: number;
    actionId: string;
    actionType: ActionType;
    actionLabel: string;
    customNote?: string;
  }) => {
    if (!token) return;
    const updated = isLocalSandboxToken(token) ? recordLocalAction(token, params) : await recordAction(token, params);
    setSnapshot(updated);
  };

  const handleAdvanceDay = async (sendRealEmail: boolean) => {
    if (!token) return;
    const updated = isLocalSandboxToken(token) ? advanceLocalSandbox(token) : await advanceDay(token, sendRealEmail);
    setSnapshot(updated);
  };

  const handleReset = async () => {
    if (!token) return;
    const updated = isLocalSandboxToken(token) ? resetLocalSandbox(token) : await resetSession(token);
    setSnapshot(updated);
  };

  const handleUnsubscribe = async () => {
    if (!token || isLocalSandboxToken(token)) return;
    await unsubscribeSession(token);
    const updated = await fetchSession(token);
    setSnapshot(updated);
  };

  const handleLeaveToHome = () => {
    setToken(null);
    setSnapshot(null);
    setLoadError(null);
    window.history.pushState({}, "", "/");
  };

  if (token && loading) {
    return (
      <div className="container" style={{ padding: "80px 20px", textAlign: "center" }}>
        <div className="serif" style={{ fontSize: 26, marginBottom: 8 }}>
          Loading your Manager Agent workspace...
        </div>
        <div style={{ color: "var(--ink-secondary)", fontSize: 14 }}>
          Reconstructing the 10-source simulated team state and proactive briefs.
        </div>
      </div>
    );
  }

  if (token && loadError) {
    return (
      <div className="container" style={{ padding: "80px 20px", maxWidth: 540 }}>
        <div className="card">
          <h2 className="serif" style={{ marginTop: 0 }}>
            Simulation link unavailable
          </h2>
          <p style={{ color: "var(--ink-secondary)" }}>{loadError}</p>
          <button type="button" className="btn btn-primary" onClick={handleLeaveToHome}>
            Start a new simulation
          </button>
        </div>
      </div>
    );
  }

  if (token && snapshot) {
    return (
      <DashboardShell
        snapshot={snapshot}
        onTakeAction={handleTakeAction}
        onAdvanceDay={handleAdvanceDay}
        onReset={handleReset}
        onUnsubscribe={handleUnsubscribe}
        onLeaveToHome={handleLeaveToHome}
      />
    );
  }

  return <LandingPage health={health} onStart={handleStart} />;
}
