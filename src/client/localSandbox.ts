/**
 * Instant Guest Sandbox, run entirely in the browser.
 *
 * The no-email mode needs nothing from the server: the synthetic world, the
 * detector and the email renderer are shared, deterministic code. Running it
 * here means the sandbox still works where a company network blocks requests
 * to the API (the page loads, but POST /api/... gets a proxy block page).
 *
 * State lives in localStorage, so a sandbox link opens only in the browser that
 * started it. Mirrors the server's session logic in src/worker/index.ts.
 */
import { buildFollowUps, buildWorldForSession, computeDomainHealth, detectSignalsUpToDay } from "../shared/detector";
import { renderDailyEmail } from "../shared/emailRenderer";
import type { ActionType, EmailLogItem, RecordedAction, SessionSnapshot, SessionStatus } from "../shared/types";

const TOKEN_PREFIX = "local-";
const STORAGE_PREFIX = "manager-agent:sandbox:";
const LAST_DAY = 5;
const CADENCE_LABEL = "one quarter in 5 briefs, in the app only";

interface LocalSandboxState {
  token: string;
  managerName: string;
  createdAt: string;
  currentDay: number;
  status: SessionStatus;
  lastSentAt: string | null;
  actions: RecordedAction[];
  /** Oldest first. */
  emails: EmailLogItem[];
}

// Fallback when localStorage is unavailable (private mode, disabled storage): the
// sandbox still works for this page load, it just won't survive a reload.
const memoryStore = new Map<string, LocalSandboxState>();

export function isLocalSandboxToken(token: string): boolean {
  return token.startsWith(TOKEN_PREFIX);
}

function newToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  const id = [...bytes].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 24);
  return `${TOKEN_PREFIX}${id}`;
}

function newId(): string {
  return typeof crypto.randomUUID === "function" ? crypto.randomUUID() : newToken();
}

function save(state: LocalSandboxState): void {
  memoryStore.set(state.token, state);
  try {
    localStorage.setItem(STORAGE_PREFIX + state.token, JSON.stringify(state));
  } catch {
    // storage full or blocked: keep the in-memory copy
  }
}

function load(token: string): LocalSandboxState {
  const inMemory = memoryStore.get(token);
  if (inMemory) return inMemory;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_PREFIX + token);
  } catch {
    raw = null;
  }
  if (!raw) {
    throw new Error(
      "This sandbox was saved in another browser, or its data was cleared. Sandbox runs are kept only in the browser that started them. Start a new one from the home page."
    );
  }
  const state = JSON.parse(raw) as LocalSandboxState;
  memoryStore.set(token, state);
  return state;
}

function sendDayEmail(state: LocalSandboxState, day: number): void {
  const world = buildWorldForSession(state.managerName, day, state.actions);
  const daySignals = detectSignalsUpToDay(world, state.actions, day).filter((s) => s.day === day);
  const origin = window.location.origin;
  const rendered = renderDailyEmail({
    world,
    day,
    daySignals,
    followUps: buildFollowUps(world, state.actions, day),
    dashboardUrl: `${origin}/s/${state.token}`,
    unsubscribeUrl: `${origin}/`,
    cadenceLabel: CADENCE_LABEL,
  });

  const nowIso = new Date().toISOString();
  state.emails.push({
    id: newId(),
    day,
    subject: rendered.subject,
    preheader: rendered.preheader,
    htmlBody: rendered.html,
    textBody: rendered.text,
    recipientEmail: null,
    provider: "simulated",
    deliveryStatus: "simulated",
    errorMessage: null,
    sentAt: nowIso,
  });
  state.currentDay = day;
  state.lastSentAt = nowIso;
  if (day >= LAST_DAY) state.status = "completed";
}

function buildSnapshot(state: LocalSandboxState): SessionSnapshot {
  const { actions, currentDay, managerName } = state;
  // Baseline = the start of the quarter (Week 1) before any decision.
  const baseWorld = buildWorldForSession(managerName, 1, []);
  const world = buildWorldForSession(managerName, currentDay, actions);

  return {
    session: {
      token: state.token,
      managerName,
      emailMasked: null,
      cadence: "sandbox",
      currentDay,
      status: state.status,
      realEmailEnabled: false,
      createdAt: state.createdAt,
      nextSendAt: null,
      lastSentAt: state.lastSentAt,
    },
    world,
    signals: detectSignalsUpToDay(world, actions, currentDay),
    actions,
    domainHealth: computeDomainHealth(baseWorld, world, actions),
    followUps: buildFollowUps(world, actions, currentDay),
    // Newest first, as the server returns them.
    emails: [...state.emails].sort((a, b) => b.day - a.day || b.sentAt.localeCompare(a.sentAt)),
    systemCapabilities: { realEmailConfigured: false, emailProviderName: "In-App Simulated Inbox" },
  };
}

export function createLocalSandbox(managerName: string): { token: string; snapshot: SessionSnapshot } {
  const state: LocalSandboxState = {
    token: newToken(),
    managerName: managerName.trim().slice(0, 48) || "Alex",
    createdAt: new Date().toISOString(),
    currentDay: 1,
    status: "active",
    lastSentAt: null,
    actions: [],
    emails: [],
  };
  sendDayEmail(state, 1);
  save(state);
  return { token: state.token, snapshot: buildSnapshot(state) };
}

export function loadLocalSandbox(token: string): SessionSnapshot {
  return buildSnapshot(load(token));
}

export function recordLocalAction(
  token: string,
  payload: {
    signalId: string;
    day: number;
    actionId: string;
    actionType: ActionType;
    actionLabel: string;
    customNote?: string;
  }
): SessionSnapshot {
  const state = load(token);
  // `day` is the checkpoint at which the manager decided; clamp it like the server does.
  const day = payload.day >= 1 && payload.day <= state.currentDay ? payload.day : state.currentDay;
  // One decision per signal: a new one replaces the old and moves to the end.
  state.actions = state.actions.filter((a) => a.signalId !== payload.signalId);
  state.actions.push({
    signalId: payload.signalId,
    day,
    actionType: payload.actionType,
    actionId: payload.actionId,
    actionLabel: payload.actionLabel.slice(0, 140),
    customNote: payload.customNote ? payload.customNote.slice(0, 500) : null,
    createdAt: new Date().toISOString(),
  });
  save(state);
  return buildSnapshot(state);
}

export function advanceLocalSandbox(token: string): SessionSnapshot {
  const state = load(token);
  if (state.currentDay < LAST_DAY) {
    sendDayEmail(state, state.currentDay + 1);
    save(state);
  }
  return buildSnapshot(state);
}

export function resetLocalSandbox(token: string): SessionSnapshot {
  const state = load(token);
  state.actions = [];
  state.emails = state.emails.filter((e) => e.day === 1);
  state.currentDay = 1;
  state.status = "active";
  state.lastSentAt = new Date().toISOString();
  save(state);
  return buildSnapshot(state);
}
