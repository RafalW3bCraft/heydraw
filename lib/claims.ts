import { z } from "zod";
import { audit, check } from "./auth";
import { type Query, now, lock } from "./db";
import { awardOf, phases, type Claim, type Phase, type Award } from "./awards";
import { rules, type Member } from "./model";
import { webhookReady } from "./delivery";
import { mailSetup, mailReady, notify, decisionCode } from "./mail";

const field = z.string().trim().min(3).max(160);
const config = z.object({ operator: field, market: field, version: field });
function settings() {
  return config.safeParse({
    operator: process.env.LEGAL_OPERATOR,
    market: process.env.PRIZE_MARKET,
    version: process.env.APPROVED_RULES_VERSION,
  });
}
async function running(q: Query) {
  return (
    (
      await q(
        "SELECT checked FROM scheduler WHERE id=1 AND checked>?",
        now() - 900,
      )
    ).length === 1
  );
}
function requirements() {
  return {
    "PostgreSQL storage": !!process.env.DATABASE_URL,
    "Operator, market and rules version": settings().success,
    "Operator mailbox": z.email().safeParse(process.env.OPERATOR_EMAIL).success,
    "Sender and website settings": mailReady(),
    "Delivery signing key": webhookReady(),
    "Scheduler credential": (process.env.MAINTENANCE_KEY?.length || 0) >= 32,
    "Real prize switch": process.env.REAL_PRIZES_ENABLED === "true",
  };
}
function enabled() {
  return Object.values(requirements()).every(Boolean);
}
export async function operations(q: Query) {
  const [mailTest] = await q(
    "SELECT t.attempted,CASE WHEN t.provider IS NULL THEN 'failed' ELSE COALESCE(d.status,'accepted') END AS status FROM mail_check t LEFT JOIN mail_delivery d ON d.provider=t.provider WHERE t.id=1",
  );
  const [preview] = await q<{ checked: number }>(
    "SELECT checked FROM scheduler WHERE id=2",
  );
  const [pulse] = await q<{ checked: number }>(
    "SELECT checked FROM scheduler WHERE id=1",
  );
  const rows = await q<{ status: string; n: string | number }>(
    "SELECT status,COUNT(*) AS n FROM mail_delivery WHERE notice IS NOT NULL GROUP BY status",
  );
  const [held] = await q("SELECT count(*) AS n FROM notices WHERE mail='held'");
  if (Number(held.n)) rows.push({ status: "held", n: Number(held.n) });
  const issues = await q(
    "SELECT n.campaign,d.status,d.updated FROM mail_delivery d JOIN notices n ON d.notice=n.id WHERE d.priority>=3 ORDER BY d.updated DESC LIMIT 10",
  );
  const checks = {
    ...requirements(),
    "Maintenance within 15 minutes": !!pulse && pulse.checked > now() - 900,
  };
  return {
    checks,
    mailTest: mailTest ?? null,
    mailSetup: {
      ...mailSetup(),
      "Delivery signing key": webhookReady(),
    },
    lastRun: pulse?.checked ?? null,
    previewRun: preview?.checked ?? null,
    previewEnabled:
      process.env.HEYDRAW_PREVIEW_CRON === "github" &&
      process.env.REAL_PRIZES_ENABLED !== "true",
    delivery: Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])),
    issues,
  };
}
export async function available(q: Query, a: Award | null) {
  if (a?.mode !== "prize") return;
  const config = settings();
  check(
    enabled() &&
      (await running(q)) &&
      config.success &&
      a.operator === config.data.operator &&
      a.version === config.data.version &&
      a.eligibility.startsWith(config.data.market + " · "),
    409,
    "New prize entries and publication are unavailable. Existing claims remain accessible.",
  );
}
export async function campaignRules(q: Query, b: Record<string, unknown>) {
  const mode = z
    .enum(["practice", "rehearsal", "prize"])
    .default("practice")
    .parse(b.mode);
  if (mode === "practice") return rules;
  const hours = z.coerce.number().int().min(48).max(720).parse(b.hours);
  let a: Award;
  if (mode === "rehearsal") {
    a = {
      mode,
      operator: "Heydraw",
      sponsor: "Demo sponsor",
      prize: "Sample item",
      value: "No value",
      eligibility: "Practice members aged 18+",
      delivery: "Simulated delivery only",
      hours,
      version: "rehearsal-v1",
      url: "/rules",
    };
  } else {
    const cfg = settings();
    check(
      enabled() && (await running(q)) && cfg.success,
      409,
      "Prize publishing is disabled.",
    );
    check(b.approved === true, 400, "Confirm inventory and approved rules.");
    const details = z
      .object({
        sponsor: field,
        prize: field,
        value: z
          .string()
          .trim()
          .regex(/^(INR|USD|GBP|EUR) [1-9]\d{0,8}(\.\d{2})?$/),
        eligibility: field,
        delivery: field,
        url: z.url({ protocol: /^https$/ }).max(400),
      })
      .parse(b);
    a = {
      ...details,
      eligibility: cfg.data.market + " · " + details.eligibility,
      mode,
      hours,
      operator: cfg.data.operator,
      version: cfg.data.version,
    };
  }
  return "award-v1:" + JSON.stringify(a);
}
type RecordRow = Omit<Claim, "contact"> & { member: string };
async function record(
  q: Query,
  c: RecordRow,
  actor: string,
  note: string,
  real: boolean,
) {
  await q(
    "INSERT INTO claim_events(campaign,version,at_time,phase,note,actor) VALUES(?,?,?,?,?,?)",
    c.campaign,
    c.version,
    c.updated,
    c.phase,
    note,
    actor,
  );
  await audit(q, actor, "Claim · " + c.phase, c.campaign);
  const due = ["invited", "correction"].includes(c.phase)
    ? " Respond by " + new Date(c.deadline * 1000).toUTCString() + "."
    : "";
  const text =
    (real ? "Prize claim" : "Rehearsal") + " · " + phases[c.phase] + "." + due;
  // Preserve the inbox timeline, but don't send old invitations after a claim has moved on.
  await q(
    "UPDATE notices SET mail='none' WHERE campaign=? AND mail IN ('queued','failed') AND (message LIKE 'Prize claim%' OR message LIKE 'Rehearsal%')",
    c.campaign,
  );
  await notify(q, c.member, c.campaign, text, real);
  const admins = await q<{ id: string; original: number }>(
    "SELECT m.id,CASE WHEN EXISTS(SELECT 1 FROM events e WHERE e.actor=m.id AND e.subject=m.id AND e.action='Administrator activated') THEN 1 ELSE 0 END AS original FROM members m WHERE role='admin'",
  );
  for (const admin of admins) {
    // One copy to the configured operator inbox, regardless of the number of delegates.
    const review =
      real &&
      admin.original === 1 &&
      ["submitted", "disputed"].includes(c.phase);
    if (actor !== admin.id)
      await notify(q, admin.id, c.campaign, text, review ? "operator" : false);
  }
}
export async function openClaim(
  q: Query,
  id: string,
  terms: string,
  receipt: string,
) {
  const a = awardOf(terms);
  if (!a) return;
  const [{ member }] = await q<{ member: string }>(
    "SELECT member FROM tickets WHERE campaign=? AND receipt=?",
    id,
    receipt,
  );
  const at = now();
  const [c] = await q<RecordRow>(
    "INSERT INTO claims(campaign,member,phase,deadline,updated,version) VALUES(?,?,'invited',?,?,1) RETURNING *",
    id,
    member,
    at + a.hours * 3600,
    at,
  );
  await record(
    q,
    c,
    "system",
    "Receipt selected. Eligibility review required.",
    a.mode === "prize",
  );
}
export async function maintain(q: Query) {
  const time = now();
  await q(
    "DELETE FROM mail_delivery WHERE notice IS NULL AND NOT EXISTS (SELECT 1 FROM mail_check t WHERE t.provider=mail_delivery.provider) AND updated<?",
    time - 86400,
  );
  await q("DELETE FROM decision_codes WHERE expires<=?", time);
  await q("DELETE FROM contacts WHERE confirmed=0 AND expires<=?", time);
  const due = await q<RecordRow>(
    "SELECT * FROM claims WHERE phase IN ('invited','correction') AND (deadline<=? OR (deadline<=? AND reminded=0)) ORDER BY campaign" +
      lock,
    time,
    time + 86400,
  );
  for (const c of due) {
    const [d] = await q<{ rules: string }>(
      "SELECT rules FROM campaigns WHERE id=?",
      c.campaign,
    );
    const real = awardOf(d.rules)?.mode === "prize";
    if (c.deadline <= time) {
      const [expired] = await q<RecordRow>(
        "UPDATE claims SET phase='expired',version=version+1,updated=? WHERE campaign=? RETURNING *",
        time,
        c.campaign,
      );
      await record(q, expired, "system", "Response window closed.", real);
    } else {
      await q("UPDATE claims SET reminded=1 WHERE campaign=?", c.campaign);
      await notify(
        q,
        c.member,
        c.campaign,
        (real ? "Prize claim" : "Rehearsal") +
          " reminder. Respond by " +
          new Date(c.deadline * 1000).toUTCString() +
          ".",
        real,
      );
    }
  }
}
export const steps: Record<
  string,
  { role: Member["role"]; from: Phase[]; to: Phase; note?: boolean }
> = {
  submit: { role: "member", from: ["invited", "correction"], to: "submitted" },
  decline: { role: "member", from: ["invited", "correction"], to: "declined" },
  approve: { role: "admin", from: ["submitted"], to: "approved", note: true },
  correct: { role: "admin", from: ["submitted"], to: "correction", note: true },
  reject: { role: "admin", from: ["submitted"], to: "rejected", note: true },
  ship: { role: "admin", from: ["approved"], to: "shipped" },
  receive: { role: "member", from: ["shipped"], to: "received" },
  dispute: { role: "member", from: ["shipped"], to: "disputed", note: true },
  replace: { role: "admin", from: ["disputed"], to: "shipped", note: true },
  resolve: { role: "admin", from: ["disputed"], to: "resolved", note: true },
};
export async function transition(
  q: Query,
  m: Member,
  b: Record<string, unknown>,
) {
  const id = z.uuid().parse(b.id);
  const action = z.string().parse(b.step);
  const step = Object.hasOwn(steps, action) ? steps[action] : null;
  check(step && step.role === m.role, 403, "This action is unavailable.");
  const [c] = await q<RecordRow>(
    "SELECT * FROM claims WHERE campaign=?" + lock,
    id,
  );
  check(
    c && (m.role === "admin" || c.member === m.id),
    404,
    "Claim unavailable.",
  );
  const [d] = await q<{ rules: string; receipt: string }>(
    "SELECT c.rules,r.receipt FROM campaigns c JOIN results r ON r.campaign=c.id JOIN tickets t ON t.campaign=r.campaign AND t.receipt=r.receipt WHERE c.id=? AND t.member=?",
    id,
    c.member,
  );
  check(d, 409, "Receipt does not match.");
  const a = awardOf(d.rules)!;
  const real = a.mode === "prize";
  check(
    b.version === c.version && step.from.includes(c.phase),
    409,
    "Claim changed. Review the latest status.",
  );
  const time = now();
  if (["invited", "correction"].includes(c.phase))
    check(time < c.deadline, 409, "The claim deadline has passed.");
  check(b.confirmed === true, 400, "Confirm this decision.");
  if (real && ["submit", "approve", "ship", "replace"].includes(action)) {
    check(
      (
        await q(
          "SELECT member FROM contacts WHERE member=? AND confirmed=1",
          c.member,
        )
      ).length,
      409,
      "A verified contact is required.",
    );
  }
  if (real && (m.role === "admin" || ["submit", "decline"].includes(action))) {
    await decisionCode(q, m.id, id, c.version, action, b.code);
  }
  const note =
    step.note || (action === "submit" && c.phase === "correction")
      ? field.parse(b.note)
      : "";
  const shipping = action === "ship" || action === "replace";
  const tracking = shipping
    ? z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9][A-Za-z0-9 ._-]{3,79}$/)
        .parse(b.tracking)
    : c.tracking;
  const deadline =
    step.to === "correction" ? time + a.hours * 3600 : c.deadline;
  const [updated] = await q<RecordRow>(
    "UPDATE claims SET phase=?,version=version+1,updated=?,deadline=?,tracking=?,reminded=0 WHERE campaign=? RETURNING *",
    step.to,
    time,
    deadline,
    tracking,
    id,
  );
  if (action === "submit" || action === "decline")
    await q(
      "UPDATE results SET acknowledged=? WHERE campaign=? AND acknowledged IS NULL",
      time,
      id,
    );
  await record(
    q,
    updated,
    m.id,
    shipping ? [note, tracking].filter(Boolean).join(" · ") : note,
    real,
  );
  return { phase: updated.phase };
}
export async function desk(q: Query, m: Member | null) {
  const flags = {
    enabled: enabled() && (await running(q)),
    mailAvailable: mailReady(),
  };
  if (!m)
    return {
      ...flags,
      claims: [],
      history: [],
      notices: [],
      email: null,
      pending: false,
      optedIn: false,
      mailFailures: 0,
      queued: 0,
    };
  const admin = m.role === "admin";
  const filter = admin ? "" : " WHERE c.member=?";
  const args = admin ? [] : [m.id];
  const claims = await q(
    "SELECT c.campaign,c.phase,c.deadline,c.updated,c.version,c.tracking,CASE WHEN c.phase IN ('submitted','approved','shipped','disputed') AND d.rules LIKE 'award-v1:%' THEN x.email ELSE NULL END AS contact,d.rules FROM claims c JOIN campaigns d ON d.id=c.campaign LEFT JOIN contacts x ON x.member=c.member AND x.confirmed=1" +
      filter +
      " ORDER BY c.updated DESC",
    ...args,
  );
  const history = await q(
    "SELECT e.campaign,e.phase,e.version,e.at_time,e.note FROM claim_events e JOIN claims c ON c.campaign=e.campaign" +
      filter +
      " ORDER BY e.version",
    ...args,
  );
  const notices = await q(
    "SELECT id,campaign,message,at_time,seen,CASE WHEN EXISTS(SELECT 1 FROM claims c WHERE c.campaign=notices.campaign AND (c.member=notices.member OR ?=1)) THEN 1 ELSE 0 END AS has_case FROM notices WHERE member=? ORDER BY seen,at_time DESC,id LIMIT 50",
    admin ? 1 : 0,
    m.id,
  );
  const [contact] = await q(
    "SELECT confirmed,email,EXISTS(SELECT 1 FROM mail_preferences p WHERE p.member=contacts.member) AS opted FROM contacts WHERE member=?",
    m.id,
  );
  const counts = admin
    ? await q(
        "SELECT mail,count(*) AS n FROM notices WHERE mail IN ('failed','queued') GROUP BY mail",
      )
    : [];
  return {
    ...flags,
    claims: claims.map(({ rules, contact, ...row }) => ({
      ...row,
      contact:
        admin && awardOf(String(rules))?.mode === "prize" ? contact : null,
    })),
    history,
    notices,
    email: contact?.confirmed ? contact.email : null,
    optedIn: !!contact?.opted,
    pending: !!contact && !contact.confirmed,
    mailFailures: Number(counts.find((x) => x.mail === "failed")?.n || 0),
    queued: Number(counts.find((x) => x.mail === "queued")?.n || 0),
  };
}
