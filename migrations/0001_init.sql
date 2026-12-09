-- Cadence Proactive Manager Agent Simulator — Initial Schema

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  email TEXT,
  email_hash TEXT,
  manager_name TEXT NOT NULL DEFAULT 'Alex',
  cadence TEXT NOT NULL CHECK (cadence IN ('5day', '1day', 'sandbox')),
  current_day INTEGER NOT NULL DEFAULT 1 CHECK (current_day BETWEEN 1 AND 5),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'unsubscribed')),
  real_email_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  next_send_at TEXT,
  last_sent_at TEXT,
  unsubscribed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);
CREATE INDEX IF NOT EXISTS idx_sessions_due ON sessions(status, next_send_at);
CREATE INDEX IF NOT EXISTS idx_sessions_email_hash ON sessions(email_hash);

CREATE TABLE IF NOT EXISTS session_actions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  signal_id TEXT NOT NULL,
  day INTEGER NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('approve', 'adapt', 'snooze', 'dismiss')),
  action_id TEXT NOT NULL,
  action_label TEXT NOT NULL,
  custom_note TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_session_actions_unique
  ON session_actions(session_id, signal_id);
CREATE INDEX IF NOT EXISTS idx_session_actions_session
  ON session_actions(session_id);

CREATE TABLE IF NOT EXISTS email_log (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  day INTEGER NOT NULL,
  subject TEXT NOT NULL,
  preheader TEXT NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT NOT NULL,
  recipient_email TEXT,
  provider TEXT NOT NULL CHECK (provider IN ('cloudflare', 'resend', 'simulated')),
  provider_message_id TEXT,
  delivery_status TEXT NOT NULL CHECK (delivery_status IN ('sent', 'simulated', 'failed')),
  error_message TEXT,
  sent_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_email_log_session
  ON email_log(session_id, day);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start TEXT NOT NULL
);
