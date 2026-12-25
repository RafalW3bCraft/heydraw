import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { check } from "./auth";
import { now, tx, type Query } from "./db";

function key() {
  const raw = process.env.RESEND_WEBHOOK_SECRET;
  if (!raw?.startsWith("whsec_")) return null;
  const bytes = Buffer.from(raw.slice(6), "base64");
  return bytes.length >= 16 &&
    bytes.toString("base64").replace(/=+$/, "") ===
      raw.slice(6).replace(/=+$/, "")
    ? bytes
    : null;
}
export const webhookReady = () => !!key();
const outcomes = {
  "email.delivery_delayed": "delayed",
  "email.delivered": "delivered",
  "email.failed": "failed",
  "email.bounced": "bounced",
  "email.suppressed": "suppressed",
  "email.complained": "complained",
} as const;
const incident = ["failed", "bounced", "suppressed", "complained"];
// The event can race the send response. Join the two halves using only the provider ID.
export async function linkDelivery(q: Query, id: string, notice: string) {
  await q(
    "INSERT INTO mail_delivery(provider,notice,status,updated) VALUES(?,?,'accepted',?) ON CONFLICT(provider) DO UPDATE SET notice=excluded.notice WHERE mail_delivery.notice IS NULL",
    id,
    notice,
    now(),
  );
  await alertOperator(q, id);
}
async function alertOperator(q: Query, id: string) {
  const [d] = await q<{ notice: string; status: string }>(
    "UPDATE mail_delivery SET alerted=1 WHERE provider=? AND notice IS NOT NULL AND alerted=0 AND status IN ('bounced','complained','failed','suppressed') RETURNING notice,status",
    id,
  );
  if (!d) return;
  await q(
    "INSERT INTO notices(id,member,campaign,message,at_time) SELECT 'incident-' || n.id || '-' || m.id,m.id,n.campaign,?,? FROM notices n CROSS JOIN members m WHERE n.id=? AND m.role='admin' ON CONFLICT DO NOTHING",
    "Account email " +
      d.status +
      ". Review delivery and follow up using the agreed support process.",
    now(),
    d.notice,
  );
  await q(
    "INSERT INTO notices(id,member,campaign,message,at_time) SELECT 'delivery-' || id,member,campaign,?,? FROM notices WHERE id=? ON CONFLICT DO NOTHING",
    "There is a problem with email delivery. Check your inbox here and contact support.",
    now(),
    d.notice,
  );
}
export async function receiveDelivery(headers: Headers, body: Buffer) {
  const secret = key();
  check(secret, 404, "Unavailable.");
  const id = headers.get("svix-id") || "",
    timestamp = headers.get("svix-timestamp") || "";
  const signatures = headers.get("svix-signature") || "";
  check(
    id &&
      /^\d{10}$/.test(timestamp) &&
      Math.abs(now() - Number(timestamp)) <= 300,
    401,
    "Invalid delivery event.",
  );
  const expected = createHmac("sha256", secret)
    .update(id + "." + timestamp + ".")
    .update(body)
    .digest();
  const valid = signatures.split(" ").some((value) => {
    if (!value.startsWith("v1,")) return false;
    const bytes = Buffer.from(value.slice(3), "base64");
    return bytes.length === expected.length && timingSafeEqual(bytes, expected);
  });
  check(valid, 401, "Invalid delivery event.");
  const event = JSON.parse(body.toString("utf8"));
  if (!event || !Object.hasOwn(outcomes, event.type)) return;
  const status = outcomes[event.type as keyof typeof outcomes];
  const provider = z.uuid().parse(event.data?.email_id);
  await tx(async (q) => {
    // Preserve terminal failures even if older delivery events arrive later.
    const rank = incident.includes(status)
      ? status === "complained"
        ? 4
        : 3
      : status === "delivered"
        ? 2
        : 1;
    const changed = await q(
      "INSERT INTO mail_delivery(provider,status,priority,updated) VALUES(?,?,?,?) ON CONFLICT(provider) DO UPDATE SET status=excluded.status,priority=excluded.priority,updated=excluded.updated WHERE mail_delivery.priority<excluded.priority RETURNING provider",
      provider,
      status,
      rank,
      now(),
    );
    if (changed.length) await alertOperator(q, provider);
  });
}
