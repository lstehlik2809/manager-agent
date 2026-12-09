import type { ActionType, CadenceMode, SessionSnapshot } from "../shared/types";

export interface HealthResponse {
  ok: boolean;
  app: string;
  realEmailConfigured: boolean;
  emailProviderName: string;
  timestamp: string;
}

const NETWORK_BLOCKED_MESSAGE =
  "Your network blocked the connection to Manager Agent. This often happens on work computers, where a company web filter or proxy stops requests to new websites.";

const NETWORK_UNREACHABLE_MESSAGE =
  "Could not reach Manager Agent. Check your internet connection. On a work network, a company firewall may be blocking this site.";

const NETWORK_GENERIC_ADVICE =
  "Try again from your phone or a personal computer, or ask your IT team to allow this site.";

/**
 * Thrown when the request never reached our server or something else answered it.
 * `reason` is the bare explanation, so a screen can add its own advice
 * (the landing page suggests the no-email sandbox); `message` includes generic advice.
 */
export class NetworkBlockedError extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(`${reason} ${NETWORK_GENERIC_ADVICE}`);
    this.name = "NetworkBlockedError";
    this.reason = reason;
  }
}

const SERVER_UNAVAILABLE_MESSAGE =
  "Manager Agent is having trouble right now. Please try again in a few minutes.";

/**
 * fetch() that turns a network-level failure (offline, firewall reset, DNS block)
 * into a readable message instead of the browser's bare "Failed to fetch".
 */
async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new NetworkBlockedError(NETWORK_UNREACHABLE_MESSAGE);
  }
}

/**
 * Reads the API's JSON reply. Our server always answers /api/* with JSON, so an
 * HTML or other non-JSON body means something between the browser and the server
 * (a corporate proxy block page, a bot-check page) answered instead.
 */
async function readJson<T>(res: Response): Promise<T> {
  const contentType = res.headers.get("Content-Type") ?? "";
  const body = await res.text();
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(body) as T;
    } catch {
      // fall through to the blocked-network message
    }
  }
  console.warn("Manager Agent: API returned a non-JSON response", {
    url: res.url,
    status: res.status,
    contentType,
    preview: body.slice(0, 200),
  });
  // A 5xx HTML page is most likely the hosting platform's own error page, not a network filter.
  if (res.status >= 500) {
    throw new Error(SERVER_UNAVAILABLE_MESSAGE);
  }
  throw new NetworkBlockedError(NETWORK_BLOCKED_MESSAGE);
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await apiFetch("/api/health");
  if (!res.ok) throw new Error("Failed to check service status");
  return readJson<HealthResponse>(res);
}

export async function createSession(payload: {
  managerName: string;
  email?: string;
  cadence: CadenceMode;
  website?: string;
}): Promise<{ token: string; snapshot: SessionSnapshot }> {
  const res = await apiFetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await readJson<{ token?: string; snapshot?: SessionSnapshot; error?: string }>(res);
  if (!res.ok || !data.token || !data.snapshot) {
    throw new Error(data.error ?? "Could not start simulation.");
  }
  return { token: data.token, snapshot: data.snapshot };
}

export async function fetchSession(token: string): Promise<SessionSnapshot> {
  const res = await apiFetch(`/api/sessions/${encodeURIComponent(token)}`);
  const data = await readJson<SessionSnapshot & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(data.error ?? "Session not found.");
  }
  return data;
}

export async function recordAction(
  token: string,
  payload: {
    signalId: string;
    day: number;
    actionId: string;
    actionType: ActionType;
    actionLabel: string;
    customNote?: string;
  }
): Promise<SessionSnapshot> {
  const res = await apiFetch(`/api/sessions/${encodeURIComponent(token)}/actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await readJson<SessionSnapshot & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(data.error ?? "Could not save decision.");
  }
  return data;
}

export async function advanceDay(
  token: string,
  sendRealEmail?: boolean
): Promise<SessionSnapshot> {
  const res = await apiFetch(`/api/sessions/${encodeURIComponent(token)}/advance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sendRealEmail }),
  });
  const data = await readJson<SessionSnapshot & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(data.error ?? "Could not simulate next day.");
  }
  return data;
}

export async function resetSession(token: string): Promise<SessionSnapshot> {
  const res = await apiFetch(`/api/sessions/${encodeURIComponent(token)}/reset`, {
    method: "POST",
  });
  const data = await readJson<SessionSnapshot & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(data.error ?? "Could not reset simulation.");
  }
  return data;
}

export async function unsubscribeSession(token: string): Promise<void> {
  const res = await apiFetch(`/api/unsubscribe/${encodeURIComponent(token)}`, {
    method: "POST",
  });
  if (!res.ok) {
    throw new Error("Could not unsubscribe.");
  }
}
