export type ExtendedEnv = Env & {
  RESEND_API_KEY?: string;
  EMAIL?: SendEmail;
};

export interface EmailSendRequest {
  to: string;
  subject: string;
  html: string;
  text: string;
  unsubscribeUrl: string;
}

export interface EmailSendOutcome {
  provider: "cloudflare" | "resend" | "simulated";
  deliveryStatus: "sent" | "simulated" | "failed";
  providerMessageId: string | null;
  errorMessage: string | null;
}

function parseFromAddress(raw: string): string | EmailAddress {
  const match = raw.match(/^\s*(.+?)\s*<([^<>@\s]+@[^<>@\s]+)>\s*$/);
  if (match) {
    const name = match[1].replace(/^["']|["']$/g, "").trim();
    const email = match[2].trim();
    if (name && email) {
      return { name, email };
    }
  }
  return raw.trim();
}

export function getEmailCapabilities(env: ExtendedEnv): {
  realEmailConfigured: boolean;
  emailProviderName: string;
} {
  if (env.EMAIL && typeof env.EMAIL.send === "function") {
    return { realEmailConfigured: true, emailProviderName: "Cloudflare Email Sending" };
  }
  if (env.RESEND_API_KEY && env.RESEND_API_KEY.trim().length > 0) {
    return { realEmailConfigured: true, emailProviderName: "Resend" };
  }
  return { realEmailConfigured: false, emailProviderName: "In-App Simulated Inbox" };
}

export async function dispatchEmail(
  env: ExtendedEnv,
  req: EmailSendRequest,
  allowRealSend: boolean
): Promise<EmailSendOutcome> {
  if (!allowRealSend || !req.to) {
    return {
      provider: "simulated",
      deliveryStatus: "simulated",
      providerMessageId: null,
      errorMessage: null,
    };
  }

  const rawFrom = env.EMAIL_FROM || "Manager Agent <agent@example.com>";
  const replyTo = env.EMAIL_REPLY_TO && env.EMAIL_REPLY_TO.trim().length > 0 ? env.EMAIL_REPLY_TO.trim() : undefined;

  // 1. Prefer native Cloudflare Email Sending binding when configured
  if (env.EMAIL && typeof env.EMAIL.send === "function") {
    try {
      const result = await env.EMAIL.send({
        from: parseFromAddress(rawFrom),
        to: req.to,
        subject: req.subject,
        html: req.html,
        text: req.text,
        replyTo,
      });
      return {
        provider: "cloudflare",
        deliveryStatus: "sent",
        providerMessageId: result?.messageId ?? null,
        errorMessage: null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(JSON.stringify({ event: "email_send_error", provider: "cloudflare", error: msg }));
      return {
        provider: "cloudflare",
        deliveryStatus: "failed",
        providerMessageId: null,
        errorMessage: msg,
      };
    }
  }

  // 2. Resend API (transactional brief — omit bulk List-Unsubscribe header to avoid automatic marketing/spam bucketing on a new domain; visible footer unsubscribe link remains)
  if (env.RESEND_API_KEY && env.RESEND_API_KEY.trim().length > 0) {
    try {
      const payload: Record<string, unknown> = {
        from: rawFrom,
        to: [req.to],
        subject: req.subject,
        html: req.html,
        text: req.text,
      };
      if (replyTo) {
        payload.reply_to = replyTo;
      }

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const bodyText = await res.text();
      if (!res.ok) {
        console.error(
          JSON.stringify({ event: "email_send_error", provider: "resend", status: res.status, body: bodyText.slice(0, 400) })
        );
        return {
          provider: "resend",
          deliveryStatus: "failed",
          providerMessageId: null,
          errorMessage: `Resend HTTP ${res.status}: ${bodyText.slice(0, 200)}`,
        };
      }

      let messageId: string | null = null;
      try {
        const parsed = JSON.parse(bodyText) as { id?: string };
        messageId = parsed.id ?? null;
      } catch {
        messageId = null;
      }

      return {
        provider: "resend",
        deliveryStatus: "sent",
        providerMessageId: messageId,
        errorMessage: null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(JSON.stringify({ event: "email_send_error", provider: "resend", error: msg }));
      return {
        provider: "resend",
        deliveryStatus: "failed",
        providerMessageId: null,
        errorMessage: msg,
      };
    }
  }

  return {
    provider: "simulated",
    deliveryStatus: "simulated",
    providerMessageId: null,
    errorMessage: null,
  };
}
