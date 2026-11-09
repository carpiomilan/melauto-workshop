// SERVER ONLY. Sends through this app's OWN Resend key (RESEND_WORKSHOP_API_KEY, sending-only,
// limited to mail.melautocare.com.au). The Resend account is shared with the live booking
// page: never use its key or its bookings@ sender (AGENTS.md invariant).

export const SENDER_DOMAIN = "mail.melautocare.com.au";

export async function sendEmail(m: {
  fromName: string; to: string; replyTo: string | null; subject: string; text: string;
  attachment?: { filename: string; content: Buffer };
}): Promise<string> {
  const key = process.env.RESEND_WORKSHOP_API_KEY;
  if (!key) throw new Error("Email isn't set up on this server (RESEND_WORKSHOP_API_KEY).");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${m.fromName.replace(/[<>"]/g, "")} <invoices@${SENDER_DOMAIN}>`,
      to: [m.to],
      ...(m.replyTo ? { reply_to: m.replyTo } : {}),
      subject: m.subject,
      text: m.text,
      ...(m.attachment ? { attachments: [{ filename: m.attachment.filename, content: m.attachment.content.toString("base64") }] } : {}),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Email not sent: ${j?.message ?? `error ${res.status}`}`);
  return j.id as string;
}
