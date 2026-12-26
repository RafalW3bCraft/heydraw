import { hindi } from "./language";
import {
  randomInt,
  randomUUID,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { linkDelivery, webhookReady } from "./delivery";
import { z } from "zod";
import { check, who, limit, owner, audit } from "./auth";
import { tx, now, lock, type Query } from "./db";
export function mailSetup() {
  return {
    "Sending key": !!process.env.RESEND_API_KEY?.trim(),
    "Sender address": z.email().safeParse(process.env.MAIL_FROM).success,
    "HTTPS website": /^https:\/\/[a-z0-9.-]+$/i.test(
      process.env.APP_ORIGIN || "",
    ),
  };
}
export function mailReady() {
  return Object.values(mailSetup()).every(Boolean);
}
async function deliver(
  email: string,
  message: string,
  id: string,
  member: string,
  hindiMessage?: string,
  path = "/claims",
  subject = "Heydraw account update",
  subjectHi = "Heydraw खाते की सूचना",
) {
  const [profile] = await tx((q) =>
    q<{ details: string }>(
      "SELECT details FROM profiles WHERE member=?",
      member,
    ),
  );
  const hi = profile && JSON.parse(profile.details).language === "hi";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Idempotency-Key": "heydraw/" + id,
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [email],
      subject: hi ? subjectHi : subject,
      text: hi
        ? (hindiMessage || hindi(message)) +
          "\n\nसीधे Heydraw खोलें " +
          process.env.APP_ORIGIN +
          path +
          " । दावा शुल्क कभी न दें और कोड किसी को न बताएँ।"
        : message +
          "\n\nOpen Heydraw directly at " +
          process.env.APP_ORIGIN +
          path +
          ". Never pay a claim fee or share a code.",
    }),
    signal: AbortSignal.timeout(5000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) return null;
  const idResult = z.uuid().safeParse((await response.json()).id);
  return idResult.success ? idResult.data : null;
}
// A fixed Resend simulator address tests the send and webhook paths without contacting a person.
export async function checkMail(session: string) {
  const actor = await tx(async (q) => {
    const m = await who(q, session, true);
    check(
      m && (await owner(q, m)),
      403,
      "Only the site owner can run this test.",
    );
    check(
      mailReady() && webhookReady(),
      409,
      "Configure the sender and delivery webhook first.",
    );
    return m.id;
  });
  await limit("test-mail/" + actor, 3, 3600);
  const provider = await deliver(
    "delivered@resend.dev",
    "Heydraw delivery check. No action required.",
    randomUUID(),
    actor,
    "Heydraw ईमेल डिलीवरी की जाँच। किसी कार्रवाई की ज़रूरत नहीं है।",
    "/admin",
    "Heydraw delivery check",
    "Heydraw ईमेल जाँच",
  ).catch(() => null);
  await tx(async (q) => {
    await q(
      "INSERT INTO mail_check(id,provider,attempted) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET provider=excluded.provider,attempted=excluded.attempted",
      provider,
      now(),
    );
    await audit(q, actor, "Resend delivery test", "notifications");
  });
  check(
    provider,
    503,
    "Resend did not confirm the test. Check the sending key and verified domain.",
  );
  return { ok: true };
}
export const entryMessage =
  "Entry confirmed. Open the draw to save your receipt and check your result.";
const signature = (id: string, email: string, code: string) =>
  createHmac("sha256", process.env.RESEND_API_KEY!)
    .update(JSON.stringify([id, email, code]))
    .digest();
export async function contact(
  action: string,
  body: Record<string, unknown>,
  session: string,
) {
  check(mailReady(), 409, "Email verification is unavailable.");
  const m = await tx((q) => who(q, session));
  check(m?.role === "member", 403, "Sign in as a member.");
  const request = action === "send-code";
  await limit("email/" + action + "/" + m.id, request ? 3 : 10);
  if (request) {
    const email = z.email().max(254).parse(body.email).toLowerCase();
    await limit("recipient/" + email, 4, 3600);
    const code = String(randomInt(100000, 1000000));
    const challenge = signature(m.id, email, code).toString("hex");
    await tx(async (q) => {
      check((await who(q, session, true))?.id === m.id, 401, "Sign in again.");
      const [row] = await q(
        "INSERT INTO contacts(member,email,challenge,expires) VALUES(?,?,?,?) ON CONFLICT(member) DO UPDATE SET email=excluded.email,challenge=excluded.challenge,expires=excluded.expires,attempts=0 WHERE contacts.confirmed=0 RETURNING member",
        m.id,
        email,
        challenge,
        now() + 600,
      );
      check(row, 409, "Your address is already verified.");
    });
    const ok = await deliver(
      email,
      "Your Heydraw confirmation code is " +
        code +
        ". Enter it in the browser where you requested it within 10 minutes. Ignore unexpected requests.",
      randomUUID(),
      m.id,
      "आपका Heydraw पुष्टि कोड " +
        code +
        " है। दस मिनट के भीतर उसी ब्राउज़र में दर्ज करें। अगर कोड नहीं माँगा था तो इस संदेश को अनदेखा करें।",
      "/claims",
      "Your Heydraw verification code",
      "आपका Heydraw पुष्टि कोड",
    ).catch(() => false);
    check(ok, 503, "Could not send a code. Please try later.");
  } else {
    const code = z
      .string()
      .regex(/^\d{6}$/)
      .parse(body.code);
    const success = await tx(async (q) => {
      check((await who(q, session, true))?.id === m.id, 401, "Sign in again.");
      const [row] = await q<{ challenge: string; email: string }>(
        "SELECT challenge,email FROM contacts WHERE member=? AND confirmed=0 AND expires>? AND attempts<5" +
          lock,
        m.id,
        now(),
      );
      if (!row) return false;
      if (
        !timingSafeEqual(
          Buffer.from(row.challenge, "hex"),
          signature(m.id, row.email, code),
        )
      ) {
        await q("UPDATE contacts SET attempts=attempts+1 WHERE member=?", m.id);
        return false;
      }
      await q(
        "UPDATE contacts SET confirmed=1,challenge=NULL,expires=NULL WHERE member=?",
        m.id,
      );
      return true;
    }).catch((e) => {
      if (e.code === "23505" || e.errcode === 2067) return false;
      throw e;
    });
    check(
      success,
      409,
      "Check the code or request a new one. Use a unique address.",
    );
  }
  return { ok: true };
}
export async function notify(
  q: Query,
  member: string,
  campaign: string | null,
  message: string,
  email: boolean | "operator" = false,
) {
  const id = randomUUID();
  const optional =
    !email &&
    mailReady() &&
    (await q("SELECT member FROM mail_preferences WHERE member=?", member))
      .length > 0;
  const added = await q(
    "INSERT INTO notices(id,member,campaign,message,at_time,mail) SELECT ?,id,?,?,?,? FROM members WHERE id=? RETURNING id",
    id,
    campaign,
    message,
    now(),
    email || optional ? "queued" : "none",
    member,
  );
  if (email === "operator" && added.length)
    await q("INSERT INTO operator_mail(notice) VALUES(?)", id);
  if (optional && added.length)
    await q("INSERT INTO optional_mail(notice) VALUES(?)", id);
}
// A short lease separates the database transaction from the provider request.
export async function flush() {
  if (!mailReady()) return 0;
  let sent = 0;
  for (let i = 0; i < 5; i++) {
    const row = await tx(async (q) => {
      const [n] = await q<{
        id: string;
        member: string;
        message: string;
        campaign: string | null;
        attempts: number;
      }>(
        "SELECT id,member,message,attempts,campaign FROM notices WHERE mail='queued' AND retry_at<=? ORDER BY at_time,id LIMIT 1" +
          lock,
        now(),
      );
      if (!n) return;
      const [cancelled] = await q(
        "SELECT 1 FROM optional_mail WHERE notice=? AND NOT EXISTS (SELECT 1 FROM mail_preferences WHERE member=?)",
        n.id,
        n.member,
      );
      if (cancelled) {
        await q("UPDATE notices SET mail='none' WHERE id=?", n.id);
        return null;
      }
      // Never automatically send another alert to an address with a bounce or complaint.
      const [blocked] = await q(
        "SELECT 1 FROM notices n JOIN mail_delivery d ON d.notice=n.id WHERE n.member=? AND d.status IN ('bounced','complained','suppressed') LIMIT 1",
        n.member,
      );
      if (blocked) {
        await q("UPDATE notices SET mail='held' WHERE id=?", n.id);
        return null;
      }
      const [operator] = await q(
        "SELECT notice FROM operator_mail WHERE notice=?",
        n.id,
      );
      const [c] = await q<{ email: string }>(
        "SELECT email FROM contacts WHERE member=? AND confirmed=1",
        n.member,
      );
      await q(
        "UPDATE notices SET attempts=attempts+1,retry_at=? WHERE id=?",
        now() + 90,
        n.id,
      );
      return {
        ...n,
        email: operator
          ? z.email().safeParse(process.env.OPERATOR_EMAIL).data
          : c?.email,
      };
    });
    if (row === null) continue;
    if (!row) break;
    const entry = row.message === entryMessage;
    const path = !row.campaign
      ? "/contact"
      : entry
        ? "/draw/" + row.campaign
        : "/claims#case-" + row.campaign;
    const ok =
      row.email &&
      (await deliver(
        row.email,
        row.message,
        row.id,
        row.member,
        undefined,
        path,
        !row.campaign
          ? "Heydraw support reply"
          : entry
            ? "Heydraw entry confirmed"
            : "Heydraw claim update",
        !row.campaign
          ? "Heydraw सहायता का जवाब"
          : entry
            ? "Heydraw प्रविष्टि की पुष्टि"
            : "Heydraw दावे की जानकारी",
      ).catch(() => null));
    if (ok) sent++;
    await tx(async (q) => {
      const updated = await q(
        "UPDATE notices SET mail=?,retry_at=? WHERE id=? AND attempts=? AND mail='queued' RETURNING id",
        ok ? "accepted" : row.attempts >= 4 ? "failed" : "queued",
        now() + 60 * 2 ** row.attempts,
        row.id,
        row.attempts + 1,
      );
      if (ok && updated.length) await linkDelivery(q, ok, row.id);
    });
  }
  return sent;
}

// Bind a short-lived confirmation to a single account, campaign, version and action.
export async function decisionCode(
  q: Query,
  member: string,
  campaign: string,
  version: number,
  step: string,
  code: unknown,
) {
  const [row] = await q<{ challenge: string }>(
    "SELECT challenge FROM decision_codes WHERE campaign=? AND member=? AND version=? AND action=? AND expires>?" +
      lock,
    campaign,
    member,
    version,
    step,
    now(),
  );
  check(
    mailReady() &&
      row &&
      typeof code === "string" &&
      /^\d{6}$/.test(code) &&
      timingSafeEqual(
        Buffer.from(row.challenge, "hex"),
        signature(member, JSON.stringify([campaign, version, step]), code),
      ),
    409,
    "Request a fresh decision code or check the one you entered.",
  );
  await q("DELETE FROM decision_codes WHERE campaign=?", campaign);
}
export async function sendDecision(
  session: string,
  b: Record<string, unknown>,
) {
  check(mailReady(), 409, "Email confirmation is unavailable.");
  const m = await tx((q) => who(q, session));
  check(m, 401, "Sign in again.");
  await limit("decision/" + m.id, 10);
  const id = z.uuid().parse(b.id);
  const step = z
    .enum([
      "submit",
      "decline",
      "approve",
      "reject",
      "ship",
      "replace",
      "resolve",
      "correct",
    ])
    .parse(b.step);
  const version = z.number().int().positive().parse(b.version);
  const code = String(randomInt(100000, 1000000));
  const challenge = signature(
    m.id,
    JSON.stringify([id, version, step]),
    code,
  ).toString("hex");
  const email = await tx(async (q) => {
    check((await who(q, session, true))?.id === m.id, 401, "Sign in again.");
    const [c] = await q<{ phase: string; member: string }>(
      "SELECT phase,member FROM claims WHERE campaign=? AND version=?" + lock,
      id,
      version,
    );
    const [d] = await q<{ rules: string }>(
      "SELECT rules FROM campaigns WHERE id=?",
      id,
    );
    const { awardOf } = await import("./awards");
    const { steps } = await import("./claims");
    check(
      c &&
        d &&
        awardOf(d.rules)?.mode === "prize" &&
        steps[step].role === m.role &&
        steps[step].from.some((p) => p === c.phase) &&
        (m.role === "admin" || c.member === m.id),
      409,
      "Check your current claim status.",
    );
    const to =
      m.role === "admin"
        ? process.env.OPERATOR_EMAIL
        : (
            await q<{ email: string }>(
              "SELECT email FROM contacts WHERE member=? AND confirmed=1",
              m.id,
            )
          )[0]?.email;
    check(
      to && z.email().safeParse(to).success,
      409,
      "Verified destination unavailable.",
    );
    await q(
      "INSERT INTO decision_codes(campaign,member,version,action,challenge,expires) VALUES(?,?,?,?,?,?) ON CONFLICT(campaign) DO UPDATE SET member=excluded.member,version=excluded.version,action=excluded.action,challenge=excluded.challenge,expires=excluded.expires",
      id,
      m.id,
      version,
      step,
      challenge,
      now() + 600,
    );
    return to;
  });
  const ok = await deliver(
    email,
    "Confirm " +
      step +
      " for draw " +
      id +
      " using code " +
      code +
      ". It expires in ten minutes. If you did not request this, contact support.",
    randomUUID(),
    m.id,
    "ड्रॉ " +
      id +
      " में इस निर्णय की पुष्टि करें — " +
      hindi(step) +
      "। कोड " +
      code +
      " दस मिनट तक मान्य है। अगर आपने कोड नहीं माँगा था तो सहायता लें।",
    "/claims#case-" + id,
    "Your Heydraw decision code",
    "आपका Heydraw निर्णय कोड",
  ).catch(() => false);
  check(ok, 503, "Delivery failed. Please request another code later.");
  return { ok: true };
}
