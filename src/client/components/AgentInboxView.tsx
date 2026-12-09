import { useState } from "react";
import { weekOfCheckpoint } from "../../shared/timeline";
import { CheckCircle2, Mail } from "lucide-react";
import type { EmailLogItem } from "../../shared/types";

interface AgentInboxViewProps {
  emails: EmailLogItem[];
  realEmailEnabled: boolean;
  emailMasked: string | null;
}

export function AgentInboxView({
  emails,
  realEmailEnabled,
  emailMasked,
}: AgentInboxViewProps) {
  const [selectedId, setSelectedId] = useState<string>(emails[0]?.id ?? "");
  const [viewMode, setViewMode] = useState<"html" | "text">("html");

  const active = emails.find((e) => e.id === selectedId) ?? emails[0];

  const statusPill = (item: EmailLogItem) => {
    if (item.deliveryStatus === "sent") {
      return (
        <span className="badge badge-healthy">
          <CheckCircle2 size={11} /> Delivered
        </span>
      );
    }
    if (item.deliveryStatus === "failed") {
      return <span className="badge badge-attention">Not delivered · shown here</span>;
    }
    return (
      <span className="badge badge-neutral">
        <Mail size={11} /> In the app
      </span>
    );
  };

  return (
    <div>
      <p className="drawer-lead">
        {realEmailEnabled && emailMasked
          ? `Sent to ${emailMasked}. Exactly what arrived in your inbox.`
          : "No email address given, so these stay here. Exactly what Manager Agent would send."}
      </p>

      {emails.length === 0 ? (
        <div className="card">No messages dispatched yet.</div>
      ) : (
        <div className="inbox-grid">
          <div className="inbox-list">
            {emails.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`inbox-item ${active?.id === item.id ? "selected" : ""}`}
                onClick={() => setSelectedId(item.id)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--accent)" }}>Week {weekOfCheckpoint(item.day)}</span>
                  {statusPill(item)}
                </div>
                <div style={{ fontWeight: 600, fontSize: 13.5, color: "var(--ink)", lineHeight: 1.35 }}>
                  {item.subject}
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
                  {new Date(item.sentAt).toLocaleString()}
                </div>
              </button>
            ))}
          </div>

          {active && (
            <div className="card" style={{ padding: 18 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 12,
                  flexWrap: "wrap",
                  paddingBottom: 14,
                  borderBottom: "1px solid var(--border)",
                  marginBottom: 14,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    From: <strong style={{ color: "var(--ink)" }}>Manager Agent</strong> · To:{" "}
                    <span className="mono">{active.recipientEmail ?? "sandbox-manager@northstar.demo"}</span>
                  </div>
                  <h3 className="serif" style={{ margin: "4px 0 4px", fontSize: 22, fontWeight: 500 }}>
                    {active.subject}
                  </h3>
                  <div>{statusPill(active)}</div>
                </div>

                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${viewMode === "html" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setViewMode("html")}
                  >
                    Formatted
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${viewMode === "text" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setViewMode("text")}
                  >
                    Plain text
                  </button>
                </div>
              </div>

              {viewMode === "html" ? (
                <iframe
                  title={`Rendered email, Week ${weekOfCheckpoint(active.day)}`}
                  className="email-iframe"
                  sandbox="allow-popups allow-popups-to-escape-sandbox"
                  srcDoc={active.htmlBody}
                />
              ) : (
                <pre
                  className="mono"
                  style={{
                    whiteSpace: "pre-wrap",
                    background: "var(--bg)",
                    padding: 16,
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    margin: 0,
                    overflowX: "auto",
                  }}
                >
                  {active.textBody}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
