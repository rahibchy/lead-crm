import "server-only";

export type Mail = { to: string; subject: string; html: string; text: string };
export type SendResult = { ok: true; id: string; via: "resend" | "smtp" } | { ok: false; error: string };

/**
 * Sends one email. Uses SMTP (e.g. Gmail) when SMTP_HOST is set, otherwise Resend.
 * Switching provider is only a matter of environment variables (see docs/OPERATIONS.md).
 */
export async function sendEmail(mail: Mail): Promise<SendResult> {
  const from = process.env.EMAIL_FROM || "Trellis <onboarding@resend.dev>";

  if (process.env.SMTP_HOST) {
    try {
      const nodemailer = await import("nodemailer");
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 465),
        secure: Number(process.env.SMTP_PORT || 465) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      });
      const info = await transport.sendMail({ from, ...mail });
      return { ok: true, id: info.messageId, via: "smtp" };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "RESEND_API_KEY is not set" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
      signal: AbortSignal.timeout(15000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) return { ok: false, error: body.message || `Resend error ${res.status}` };
    return { ok: true, id: body.id, via: "resend" };
  } catch (e) {
    return { ok: false, error: `Couldn't reach Resend: ${(e as Error).message}` };
  }
}
