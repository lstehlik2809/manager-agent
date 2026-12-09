import { Hono } from "hono";
import { buildFollowUps, buildWorldForSession, computeDomainHealth, detectSignalsUpToDay } from "../shared/detector";
import { renderDailyEmail } from "../shared/emailRenderer";
import type {
  ActionType,
  CadenceMode,
  EmailLogItem,
  RecordedAction,
  SessionSnapshot,
  SessionStatus,
} from "../shared/types";
import { dispatchEmail, getEmailCapabilities, type ExtendedEnv } from "./emailTransport";

interface SessionRow {
  id: string;
  token: string;
  email: string | null;
  email_hash: string | null;
  manager_name: string;
  cadence: CadenceMode;
  current_day: number;
  status: SessionStatus;
  real_email_enabled: number;
  created_at: string;
  next_send_at: string | null;
  last_sent_at: string | null;
  unsubscribed_at: string | null;
}

interface ActionRow {
  signal_id: string;
  day: number;
  action_type: ActionType;
  action_id: string;
  action_label: string;
  custom_note: string | null;
  created_at: string;
}

interface EmailLogRow {
  id: string;
  day: number;
  subject: string;
  preheader: string;
  html_body: string;
  text_body: string;
  recipient_email: string | null;
  provider: "cloudflare" | "resend" | "simulated";
  delivery_status: "sent" | "simulated" | "failed";
  error_message: string | null;
  sent_at: string;
}

function generateSecureToken(bytesLen = 24): string {
  const bytes = new Uint8Array(bytesLen);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(value: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const parts = email.split("@");
  if (parts.length !== 2) return "***";
  const local = parts[0];
  const visible = local.length <= 2 ? local[0] ?? "*" : local.slice(0, 2);
  return `${visible}***@${parts[1]}`;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

function cadenceLabel(cadence: CadenceMode): string {
  if (cadence === "5day") return "one quarter in 5 briefs, one a day";
  if (cadence === "1day") return "one quarter in 5 briefs, one every ~20 minutes";
  return "one quarter in 5 briefs, in the app only";
}

function computeNextSendAt(cadence: CadenceMode, fromIso: string, nextDay: number): string | null {
  if (cadence === "sandbox" || nextDay > 5) return null;
  const ms = new Date(fromIso).getTime();
  const deltaMs = cadence === "1day" ? 20 * 60 * 1000 : 24 * 60 * 60 * 1000;
  return new Date(ms + deltaMs).toISOString();
}

function resolveBaseUrl(env: ExtendedEnv, request?: Request): string {
  const configured = env.PUBLIC_BASE_URL ? String(env.PUBLIC_BASE_URL).trim() : "";
  if (configured.length > 0) {
    return configured.replace(/\/+$/, "");
  }
  if (request) {
    const u = new URL(request.url);
    return `${u.protocol}//${u.host}`;
  }
  return "http://localhost:8787";
}

async function checkRateLimit(
  db: D1Database,
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<boolean> {
  const now = new Date();
  const row = await db
    .prepare("SELECT count, window_start FROM rate_limits WHERE key = ?")
    .bind(key)
    .first<{ count: number; window_start: string }>();

  if (!row) {
    await db
      .prepare("INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)")
      .bind(key, now.toISOString())
      .run();
    return true;
  }

  const elapsed = now.getTime() - new Date(row.window_start).getTime();
  if (elapsed > windowMs) {
    await db
      .prepare("UPDATE rate_limits SET count = 1, window_start = ? WHERE key = ?")
      .bind(now.toISOString(), key)
      .run();
    return true;
  }

  if (row.count >= maxRequests) {
    return false;
  }

  await db.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").bind(key).run();
  return true;
}

async function loadSessionActions(db: D1Database, sessionId: string): Promise<RecordedAction[]> {
  const res = await db
    .prepare(
      "SELECT signal_id, day, action_type, action_id, action_label, custom_note, created_at FROM session_actions WHERE session_id = ? ORDER BY created_at ASC"
    )
    .bind(sessionId)
    .all<ActionRow>();

  return (res.results ?? []).map((r) => ({
    signalId: r.signal_id,
    day: r.day,
    actionType: r.action_type,
    actionId: r.action_id,
    actionLabel: r.action_label,
    customNote: r.custom_note,
    createdAt: r.created_at,
  }));
}

async function loadSessionEmails(db: D1Database, sessionId: string): Promise<EmailLogItem[]> {
  const res = await db
    .prepare(
      "SELECT id, day, subject, preheader, html_body, text_body, recipient_email, provider, delivery_status, error_message, sent_at FROM email_log WHERE session_id = ? ORDER BY day DESC, sent_at DESC"
    )
    .bind(sessionId)
    .all<EmailLogRow>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    day: r.day,
    subject: r.subject,
    preheader: r.preheader,
    htmlBody: r.html_body,
    textBody: r.text_body,
    recipientEmail: maskEmail(r.recipient_email),
    provider: r.provider,
    deliveryStatus: r.delivery_status,
    errorMessage: r.error_message,
    sentAt: r.sent_at,
  }));
}

async function buildSnapshot(env: ExtendedEnv, session: SessionRow): Promise<SessionSnapshot> {
  const actions = await loadSessionActions(env.DB, session.id);
  const emails = await loadSessionEmails(env.DB, session.id);
  // Baseline = the start of the quarter (Week 1) before any decision.
  const baseWorld = buildWorldForSession(session.manager_name, 1, []);
  const world = buildWorldForSession(session.manager_name, session.current_day, actions);
  const signals = detectSignalsUpToDay(world, actions, session.current_day);
  const domainHealth = computeDomainHealth(baseWorld, world, actions);
  const followUps = buildFollowUps(world, actions, session.current_day);
  const systemCapabilities = getEmailCapabilities(env);

  return {
    session: {
      token: session.token,
      managerName: session.manager_name,
      emailMasked: maskEmail(session.email),
      cadence: session.cadence,
      currentDay: session.current_day,
      status: session.status,
      realEmailEnabled: session.real_email_enabled === 1,
      createdAt: session.created_at,
      nextSendAt: session.next_send_at,
      lastSentAt: session.last_sent_at,
    },
    world,
    signals,
    actions,
    domainHealth,
    followUps,
    emails,
    systemCapabilities,
  };
}

async function generateAndSendDayEmail(params: {
  env: ExtendedEnv;
  session: SessionRow;
  day: number;
  baseUrl: string;
  forceAllowRealSend?: boolean;
}): Promise<void> {
  const { env, session, day, baseUrl, forceAllowRealSend } = params;
  const actions = await loadSessionActions(env.DB, session.id);
  const world = buildWorldForSession(session.manager_name, day, actions);
  const allSignals = detectSignalsUpToDay(world, actions, day);
  const daySignals = allSignals.filter((s) => s.day === day);

  const dashboardUrl = `${baseUrl}/s/${session.token}`;
  const unsubscribeUrl = `${baseUrl}/unsubscribe/${session.token}`;

  const rendered = renderDailyEmail({
    world,
    day,
    daySignals,
    followUps: buildFollowUps(world, actions, day),
    dashboardUrl,
    unsubscribeUrl,
    cadenceLabel: cadenceLabel(session.cadence),
  });

  const allowReal =
    Boolean(session.email) &&
    session.status === "active" &&
    (forceAllowRealSend ?? session.real_email_enabled === 1);

  const outcome = await dispatchEmail(
    env,
    {
      to: session.email ?? "",
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      unsubscribeUrl,
    },
    allowReal
  );

  const nowIso = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO email_log
      (id, session_id, day, subject, preheader, html_body, text_body, recipient_email, provider, provider_message_id, delivery_status, error_message, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      crypto.randomUUID(),
      session.id,
      day,
      rendered.subject,
      rendered.preheader,
      rendered.html,
      rendered.text,
      session.email,
      outcome.provider,
      outcome.providerMessageId,
      outcome.deliveryStatus,
      outcome.errorMessage,
      nowIso
    )
    .run();

  const nextStatus: SessionStatus = day >= 5 ? "completed" : session.status;
  const nextSend = day >= 5 ? null : computeNextSendAt(session.cadence, nowIso, day + 1);

  await env.DB.prepare(
    "UPDATE sessions SET current_day = ?, status = ?, last_sent_at = ?, next_send_at = ? WHERE id = ?"
  )
    .bind(day, nextStatus, nowIso, nextSend, session.id)
    .run();

  console.log(
    JSON.stringify({
      event: "day_email_dispatched",
      sessionId: session.id,
      day,
      cadence: session.cadence,
      provider: outcome.provider,
      deliveryStatus: outcome.deliveryStatus,
    })
  );
}

const app = new Hono<{ Bindings: ExtendedEnv }>();

app.get("/api/health", (c) => {
  const caps = getEmailCapabilities(c.env);
  return c.json({
    ok: true,
    app: c.env.APP_NAME ?? "Manager Agent",
    ...caps,
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/sessions", async (c) => {
  try {
    const body = (await c.req.json()) as {
      managerName?: string;
      email?: string;
      cadence?: CadenceMode;
      website?: string; // honeypot
    };

    // Silently reject obvious honeypot bot submissions
    if (body.website && body.website.trim().length > 0) {
      return c.json({ error: "Invalid submission" }, 400);
    }

    const cadence: CadenceMode =
      body.cadence === "5day" || body.cadence === "1day" || body.cadence === "sandbox"
        ? body.cadence
        : "sandbox";

    const managerName = (body.managerName ?? "Alex").trim().slice(0, 48) || "Alex";
    const rawEmail = (body.email ?? "").trim().toLowerCase();

    if (cadence !== "sandbox" && !isValidEmail(rawEmail)) {
      return c.json({ error: "Please enter a valid email address for inbox delivery, or select Instant Sandbox mode." }, 400);
    }

    const clientIp = c.req.header("CF-Connecting-IP") ?? c.req.header("X-Forwarded-For") ?? "local";
    const ipHash = await sha256Hex(`ip:${clientIp}`);
    const ipAllowed = await checkRateLimit(c.env.DB, `signup:${ipHash}`, 25, 60 * 60 * 1000);
    if (!ipAllowed) {
      return c.json({ error: "Too many simulation signups from this network. Please try again in an hour." }, 429);
    }

    let emailHash: string | null = null;
    if (rawEmail && isValidEmail(rawEmail)) {
      emailHash = await sha256Hex(`email:${rawEmail}`);
      const emailAllowed = await checkRateLimit(c.env.DB, `email:${emailHash}`, 4, 24 * 60 * 60 * 1000);
      if (!emailAllowed) {
        return c.json(
          { error: "This email address already started multiple simulations today. Check your inbox for your existing dashboard link." },
          429
        );
      }

      // Auto-complete any older active session for the same email so they never get duplicate drips
      await c.env.DB.prepare(
        "UPDATE sessions SET status = 'unsubscribed', unsubscribed_at = ? WHERE email_hash = ? AND status = 'active'"
      )
        .bind(new Date().toISOString(), emailHash)
        .run();
    }

    const caps = getEmailCapabilities(c.env);
    const realEmailEnabled = cadence !== "sandbox" && Boolean(rawEmail) && caps.realEmailConfigured ? 1 : 0;

    const id = crypto.randomUUID();
    const token = generateSecureToken(24);
    const nowIso = new Date().toISOString();
    const nextSendAt = computeNextSendAt(cadence, nowIso, 2);

    await c.env.DB.prepare(
      `INSERT INTO sessions
        (id, token, email, email_hash, manager_name, cadence, current_day, status, real_email_enabled, created_at, next_send_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, 'active', ?, ?, ?)`
    )
      .bind(
        id,
        token,
        rawEmail && isValidEmail(rawEmail) ? rawEmail : null,
        emailHash,
        managerName,
        cadence,
        realEmailEnabled,
        nowIso,
        nextSendAt
      )
      .run();

    const createdSession = await c.env.DB.prepare("SELECT * FROM sessions WHERE id = ?")
      .bind(id)
      .first<SessionRow>();

    if (!createdSession) {
      return c.json({ error: "Failed to initialize session." }, 500);
    }

    const baseUrl = resolveBaseUrl(c.env, c.req.raw);
    await generateAndSendDayEmail({
      env: c.env,
      session: createdSession,
      day: 1,
      baseUrl,
    });

    const refreshed = await c.env.DB.prepare("SELECT * FROM sessions WHERE id = ?")
      .bind(id)
      .first<SessionRow>();

    const snapshot = await buildSnapshot(c.env, refreshed ?? createdSession);
    return c.json({ token, snapshot }, 201);
  } catch (err) {
    console.error(JSON.stringify({ event: "create_session_error", error: err instanceof Error ? err.message : String(err) }));
    return c.json({ error: "Could not start simulation right now." }, 500);
  }
});

app.get("/api/sessions/:token", async (c) => {
  const token = c.req.param("token");
  const session = await c.env.DB.prepare("SELECT * FROM sessions WHERE token = ?")
    .bind(token)
    .first<SessionRow>();

  if (!session) {
    return c.json({ error: "Simulation session not found." }, 404);
  }

  const snapshot = await buildSnapshot(c.env, session);
  return c.json(snapshot);
});

app.post("/api/sessions/:token/actions", async (c) => {
  const token = c.req.param("token");
  const session = await c.env.DB.prepare("SELECT * FROM sessions WHERE token = ?")
    .bind(token)
    .first<SessionRow>();

  if (!session) {
    return c.json({ error: "Simulation session not found." }, 404);
  }

  const body = (await c.req.json()) as {
    signalId?: string;
    day?: number;
    actionId?: string;
    actionType?: ActionType;
    actionLabel?: string;
    customNote?: string;
  };

  if (
    !body.signalId ||
    !body.actionId ||
    !body.actionLabel ||
    !body.actionType ||
    !["approve", "adapt", "snooze", "dismiss"].includes(body.actionType)
  ) {
    return c.json({ error: "Invalid action payload." }, 400);
  }

  // `day` is the checkpoint at which the manager decided (not the one that raised the signal):
  // a step decided later starts to change the numbers later.
  const day =
    typeof body.day === "number" && body.day >= 1 && body.day <= session.current_day ? body.day : session.current_day;
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO session_actions (id, session_id, signal_id, day, action_type, action_id, action_label, custom_note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(session_id, signal_id) DO UPDATE SET
       day = excluded.day,
       action_type = excluded.action_type,
       action_id = excluded.action_id,
       action_label = excluded.action_label,
       custom_note = excluded.custom_note,
       created_at = excluded.created_at`
  )
    .bind(
      crypto.randomUUID(),
      session.id,
      body.signalId,
      day,
      body.actionType,
      body.actionId,
      body.actionLabel.slice(0, 140),
      body.customNote ? body.customNote.slice(0, 500) : null,
      nowIso
    )
    .run();

  console.log(
    JSON.stringify({
      event: "manager_action_recorded",
      sessionId: session.id,
      signalId: body.signalId,
      actionType: body.actionType,
    })
  );

  const snapshot = await buildSnapshot(c.env, session);
  return c.json(snapshot);
});

app.post("/api/sessions/:token/advance", async (c) => {
  const token = c.req.param("token");
  const session = await c.env.DB.prepare("SELECT * FROM sessions WHERE token = ?")
    .bind(token)
    .first<SessionRow>();

  if (!session) {
    return c.json({ error: "Simulation session not found." }, 404);
  }

  if (session.current_day >= 5) {
    const snapshot = await buildSnapshot(c.env, session);
    return c.json(snapshot);
  }

  let sendRealEmail = session.real_email_enabled === 1;
  try {
    const body = (await c.req.json()) as { sendRealEmail?: boolean };
    if (typeof body.sendRealEmail === "boolean") {
      sendRealEmail = body.sendRealEmail && session.real_email_enabled === 1;
    }
  } catch {
    // empty body allowed
  }

  const nextDay = session.current_day + 1;
  const baseUrl = resolveBaseUrl(c.env, c.req.raw);

  await generateAndSendDayEmail({
    env: c.env,
    session,
    day: nextDay,
    baseUrl,
    forceAllowRealSend: sendRealEmail,
  });

  const updated = await c.env.DB.prepare("SELECT * FROM sessions WHERE id = ?")
    .bind(session.id)
    .first<SessionRow>();

  const snapshot = await buildSnapshot(c.env, updated ?? session);
  return c.json(snapshot);
});

app.post("/api/sessions/:token/reset", async (c) => {
  const token = c.req.param("token");
  const session = await c.env.DB.prepare("SELECT * FROM sessions WHERE token = ?")
    .bind(token)
    .first<SessionRow>();

  if (!session) {
    return c.json({ error: "Simulation session not found." }, 404);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare("DELETE FROM session_actions WHERE session_id = ?").bind(session.id).run();
  await c.env.DB.prepare("DELETE FROM email_log WHERE session_id = ? AND day > 1").bind(session.id).run();
  await c.env.DB.prepare(
    "UPDATE sessions SET current_day = 1, status = 'active', next_send_at = ?, last_sent_at = ? WHERE id = ?"
  )
    .bind(computeNextSendAt(session.cadence, nowIso, 2), nowIso, session.id)
    .run();

  const updated = await c.env.DB.prepare("SELECT * FROM sessions WHERE id = ?")
    .bind(session.id)
    .first<SessionRow>();

  const snapshot = await buildSnapshot(c.env, updated ?? session);
  return c.json(snapshot);
});

app.post("/api/unsubscribe/:token", async (c) => {
  const token = c.req.param("token");
  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    "UPDATE sessions SET status = 'unsubscribed', next_send_at = NULL, unsubscribed_at = ? WHERE token = ?"
  )
    .bind(nowIso, token)
    .run();
  return c.json({ ok: true, unsubscribedAt: nowIso });
});

app.get("/unsubscribe/:token", async (c) => {
  const token = c.req.param("token");
  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    "UPDATE sessions SET status = 'unsubscribed', next_send_at = NULL, unsubscribed_at = ? WHERE token = ?"
  )
    .bind(nowIso, token)
    .run();

  return c.html(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Unsubscribed — Manager Agent Simulator</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #F5F8FC; color: #14213d; margin: 0; padding: 48px 16px; }
      .card { max-width: 520px; margin: 0 auto; background: #FFF; border: 1px solid #DDE4EE; border-radius: 12px; padding: 32px; }
      h1 { font-family: Georgia, serif; font-size: 26px; margin: 0 0 12px; }
      p { color: #44516A; line-height: 1.6; }
      a { display: inline-block; margin-top: 16px; color: #2160C4; font-weight: 600; text-decoration: none; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>You have been unsubscribed</h1>
      <p>Manager Agent will no longer send scheduled simulation emails to your inbox. Your dashboard link remains available if you still want to browse the simulated datasets in read-only mode.</p>
      <a href="/s/${encodeURIComponent(token)}">Return to dashboard →</a>
    </div>
  </body>
</html>`);
});

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/unsubscribe/")) {
      return app.fetch(request, env as ExtendedEnv, ctx);
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
    const extEnv = env as ExtendedEnv;
    const nowIso = new Date().toISOString();
    const due = await extEnv.DB.prepare(
      `SELECT * FROM sessions
       WHERE status = 'active'
         AND cadence != 'sandbox'
         AND current_day < 5
         AND next_send_at IS NOT NULL
         AND next_send_at <= ?
       ORDER BY next_send_at ASC
       LIMIT 25`
    )
      .bind(nowIso)
      .all<SessionRow>();

    const rows = due.results ?? [];
    console.log(JSON.stringify({ event: "cron_tick", dueCount: rows.length, now: nowIso }));

    const baseUrl = resolveBaseUrl(extEnv);
    for (const session of rows) {
      try {
        await generateAndSendDayEmail({
          env: extEnv,
          session,
          day: session.current_day + 1,
          baseUrl,
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "cron_session_error",
            sessionId: session.id,
            error: err instanceof Error ? err.message : String(err),
          })
        );
      }
    }
  },
} satisfies ExportedHandler<Env>;
