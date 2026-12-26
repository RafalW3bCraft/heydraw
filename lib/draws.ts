import { listing } from "./media";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { now, lock, tx, type Query } from "./db";
import { lookupMember, audit, check, Problem, who } from "./auth";
import { commit, pick, type Terms, type Campaign } from "./proof";
import { awardOf } from "./awards";
import { available, campaignRules, maintain, openClaim } from "./claims";
import { notify, mailReady, entryMessage } from "./mail";
import { rules, themes, type Member } from "./model";

type Row = Terms & {
  created: number;
  secret: string;
  commitment: string;
  state: string;
};
const spec = z.object({
  title: z.string().trim().min(3).max(64),
  description: z.string().trim().min(6).max(1500),
  capacity: z.number().int().min(2).max(10000),
  theme: z.enum(themes),
  ends: z
    .number()
    .int()
    .refine((t) => t > now() + 60 && t <= now() + 86400 * 90),
});
async function create(
  q: Query,
  actor: string,
  input: z.infer<typeof spec>,
  sample = false,
  terms: string = rules,
  body: Record<string, unknown> = {},
) {
  const { product, photos } = await listing(body, terms);
  const d = { ...input, product, id: randomUUID(), rules: terms };
  const seed = randomBytes(32).toString("hex");
  await q(
    "INSERT INTO campaigns(id,title,description,theme,capacity,ends,state,secret,commitment,created,rules) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    d.id,
    d.title,
    d.description,
    d.theme,
    d.capacity,
    d.ends,
    sample ? "open" : "draft",
    seed,
    await commit(d, seed),
    now(),
    terms,
  );
  if (product) await q("INSERT INTO products VALUES(?,?)", d.id, product);
  for (const [digest, bytes] of photos)
    await q("INSERT INTO photos VALUES(?,?,?)", d.id, digest, bytes);
  await audit(q, actor, sample ? "Preview opened" : "Draft created", d.id);
  return d.id;
}
let boot: Promise<void> | undefined;
export async function prepare() {
  await (boot ??= tx(async (q) => {
    if (process.env.PREVIEW_CATALOG !== "true") return;
    const [newStore] = await q(
      "INSERT INTO setup VALUES('catalog') ON CONFLICT DO NOTHING RETURNING id",
    );
    if (!newStore) return;
    const products = [
      [
        "Studio headphones",
        "Explore a private listening session with our wireless headphone preview.",
      ],
      ["Pocket camera", "Try the draw for a pocket-sized instant camera."],
      ["Weekend pack", "A lightweight day pack for the next trip out of town."],
      ["Desk lamp", "A warm reading light with an adjustable arm."],
    ];
    for (let i = 0; i < products.length; i++) {
      await create(
        q,
        "system",
        {
          title: products[i][0],
          description: products[i][1],
          theme: themes[i],
          capacity: [24, 12, 16, 8][i],
          ends: now() + 86400 * (14 + i * 3),
        },
        true,
      );
    }
  }).catch((e) => {
    boot = undefined;
    throw e;
  }));
  await tx(async (q) => {
    const due = await q<Row>(
      "SELECT * FROM campaigns WHERE ends<=? AND state IN ('open','paused') ORDER BY id" +
        lock,
      now(),
    );
    await maintain(q);
    for (const d of due) await finish(q, d, "Deadline reached");
  });
}
async function receipts(q: Query, id: string) {
  return (
    await q<{ receipt: string }>(
      "SELECT receipt FROM tickets WHERE campaign=?",
      id,
    )
  )
    .map((r) => r.receipt)
    .sort();
}
// Caller holds the campaign lock. The result and the final ticket commit together.
async function finish(q: Query, d: Row, reason: string) {
  const list = await receipts(q, d.id);
  if (list.length) {
    const { roster, position } = await pick(d.commitment, d.secret, list);
    await q(
      "INSERT INTO results(campaign,receipt,roster,position) VALUES(?,?,?,?)",
      d.id,
      list[position],
      roster,
      position,
    );
    await openClaim(q, d.id, d.rules, list[position]);
  }
  await q(
    "UPDATE campaigns SET state=?,closed=?,reason=? WHERE id=?",
    list.length ? "closed" : "cancelled",
    now(),
    list.length ? reason : "No entries",
    d.id,
  );
  await audit(
    q,
    "system",
    list.length ? "Result recorded" : "No entries",
    d.id,
  );
}
export async function list(q: Query, m: Member | null) {
  return q<Campaign>(
    `SELECT c.id,c.title,c.description,c.theme,c.capacity,c.ends,c.commitment,c.state,c.closed,c.reason,c.rules,p.details AS product,
 CASE WHEN EXISTS(SELECT 1 FROM events WHERE subject=c.id AND action='Preview opened') THEN 1 ELSE 0 END AS example,
 CASE WHEN c.created <= (SELECT MAX(at_time) FROM events WHERE action='Admin access revoked' AND subject=?) THEN 1 ELSE 0 END AS restricted,
 (SELECT count(*) FROM tickets WHERE campaign=c.id) AS count,
 t.receipt AS mine,r.receipt AS winner,r.acknowledged,
 CASE WHEN f.member IS NULL THEN 0 ELSE 1 END AS favorite
 FROM campaigns c LEFT JOIN products p ON p.campaign=c.id LEFT JOIN results r ON r.campaign=c.id
 LEFT JOIN tickets t ON t.campaign=c.id AND t.member=?
 LEFT JOIN favorites f ON f.campaign=c.id AND f.member=?
 WHERE ?=1 OR (c.state<>'draft' AND (c.state<>'cancelled' OR EXISTS (
   SELECT 1 FROM events e WHERE e.subject=c.id AND e.action IN ('publish','Preview opened')
 ))) ORDER BY c.ends,c.id`,
    m?.id ?? null,
    m?.id ?? null,
    m?.id ?? null,
    m?.role === "admin" ? 1 : 0,
  ).then((rows) => rows.map((r) => ({ ...r, count: Number(r.count) })));
}
export async function proof(q: Query, id: string) {
  const [data] = await q(
    "SELECT c.secret,r.roster,r.position FROM campaigns c JOIN results r ON r.campaign=c.id WHERE c.id=? AND c.state='closed'",
    id,
  );
  check(data, 404, "No published proof yet.");
  return { ...data, receipts: await receipts(q, id) };
}
export async function change(
  action: string,
  b: Record<string, unknown>,
  session: string,
) {
  return tx(async (q) => {
    const m = await who(q, session, true);
    check(m, 401, "Sign in before continuing.");
    if (action === "email-alerts") {
      check(m.role === "member", 403, "Member access required.");
      if (z.boolean().parse(b.enabled)) {
        check(mailReady(), 409, "Email delivery is not configured.");
        const [verified] = await q(
          "SELECT member FROM contacts WHERE member=? AND confirmed=1",
          m.id,
        );
        check(verified, 409, "Verify your address first.");
        await q(
          "INSERT INTO mail_preferences(member,opted_at) VALUES(?,?) ON CONFLICT DO NOTHING",
          m.id,
          now(),
        );
      } else {
        await q("DELETE FROM mail_preferences WHERE member=?", m.id);
        await q(
          "UPDATE notices SET mail='none' WHERE member=? AND mail IN ('queued','failed') AND id IN (SELECT notice FROM optional_mail)",
          m.id,
        );
      }
      return {};
    }
    if (action === "seen") {
      await q("UPDATE notices SET seen=1 WHERE member=? AND seen=0", m.id);
      return {};
    }
    if (action === "retry-mail") {
      check(m.role === "admin", 403, "Admin access required.");
      await q(
        "UPDATE notices SET mail='queued',attempts=0,retry_at=0 WHERE mail='failed'",
      );
      await audit(q, m.id, "Mail retried", "notifications");
      return {};
    }
    if (action === "support") {
      const body = z.string().trim().min(8).max(1000).parse(b.body);
      await q(
        "INSERT INTO messages(id,member,body,at_time) VALUES(?,?,?,?)",
        randomUUID(),
        m.id,
        body,
        now(),
      );
      return {};
    }
    if (!["enter", "favorite", "acknowledge"].includes(action))
      check(m.role === "admin", 403, "Admin access required.");
    if (action === "team-lookup") return lookupMember(q, m, b.handle);
    if (action === "create")
      return {
        id: await create(
          q,
          m.id,
          spec.parse(b),
          false,
          await campaignRules(q, b),
          b,
        ),
      };
    const id = z.string().uuid().parse(b.id);
    if (action === "reply") {
      const [msg] = await q(
        "UPDATE messages SET answer=? WHERE id=? RETURNING member",
        z.string().trim().min(2).max(1000).parse(b.answer),
        id,
      );
      check(msg, 404, "Request unavailable.");
      await notify(
        q,
        String(msg.member),
        null,
        "Support replied to your request.",
      );
      await audit(q, m.id, "Support reply", id);
      return {};
    }
    const [d] = await q<Row>("SELECT * FROM campaigns WHERE id=?" + lock, id);
    check(
      d && (d.state !== "draft" || m.role === "admin"),
      404,
      "Draw unavailable.",
    );
    if (action === "draft-photos") {
      check(
        d.state === "draft" && d.commitment === b.commitment,
        409,
        "Reopen the current draft before editing photos.",
      );
      const [row] = await q<{ details: string }>(
        "SELECT details FROM products WHERE campaign=?",
        id,
      );
      const stored = await q<{ digest: string; image: string }>(
        "SELECT digest,image FROM photos WHERE campaign=?",
        id,
      );
      const details = row ? JSON.parse(row.details) : {};
      const { product, photos } = await listing(
        { ...details, images: z.array(z.string()).max(6).parse(b.images) },
        d.rules,
        new Map(stored.map((p) => [p.digest, p.image])),
      );
      await q("DELETE FROM photos WHERE campaign=?", id);
      await q("DELETE FROM products WHERE campaign=?", id);
      if (product) await q("INSERT INTO products VALUES(?,?)", id, product);
      for (const [digest, bytes] of photos)
        await q("INSERT INTO photos VALUES(?,?,?)", id, digest, bytes);
      const commitment = await commit({ ...d, product }, d.secret);
      await q("UPDATE campaigns SET commitment=? WHERE id=?", commitment, id);
      await audit(q, m.id, "Draft photos updated", id);
      return { commitment };
    }
    if (action === "favorite") {
      if (z.boolean().parse(b.saved))
        await q(
          "INSERT INTO favorites VALUES(?,?) ON CONFLICT DO NOTHING",
          m.id,
          id,
        );
      else
        await q(
          "DELETE FROM favorites WHERE member=? AND campaign=?",
          m.id,
          id,
        );
      return {};
    }
    const [ticket] = await q<{ receipt: string }>(
      "SELECT receipt FROM tickets WHERE campaign=? AND member=?",
      id,
      m.id,
    );
    const award = awardOf(d.rules);
    if (action === "acknowledge") {
      check(!award, 409, "Open your claims inbox to respond.");
      const [result] = await q(
        "UPDATE results SET acknowledged=? WHERE campaign=? AND receipt=? AND acknowledged IS NULL RETURNING campaign",
        now(),
        id,
        ticket?.receipt ?? null,
      );
      check(result, 409, "There is no pending result to acknowledge.");
      return {};
    }
    if (action === "enter") {
      if (ticket) return ticket;
      check(m.role === "member", 403, "Administrator accounts cannot enter.");
      const [prior] = await q(
        "SELECT id FROM events WHERE action='Admin access revoked' AND subject=? AND at_time>=? LIMIT 1",
        m.id,
        d.created,
      );
      check(
        !prior,
        403,
        "You cannot enter a draw that existed during your admin access.",
      );
      check(
        d.state === "open" && now() < d.ends,
        409,
        "This draw is no longer open.",
      );
      check(
        b.accepted === true && b.commitment === d.commitment,
        409,
        "Review the current draw rules before entering.",
      );
      await available(q, award);
      if (award?.mode === "prize") {
        check(
          b.eligible === true,
          400,
          "Confirm eligibility under the sponsor rules.",
        );
        check(
          (
            await q(
              "SELECT member FROM contacts WHERE member=? AND confirmed=1",
              m.id,
            )
          ).length,
          409,
          "Verify your email before entering.",
        );
      }
      const [{ n }] = await q<{ n: number }>(
        "SELECT count(*) AS n FROM tickets WHERE campaign=?",
        id,
      );
      check(Number(n) < d.capacity, 409, "This draw is full.");
      const receipt = randomBytes(16).toString("hex");
      await q(
        "INSERT INTO tickets VALUES(?,?,?,?,?)",
        id,
        m.id,
        receipt,
        now(),
        d.rules,
      );
      if (award?.mode === "prize")
        await notify(q, m.id, id, entryMessage, true);
      if (Number(n) + 1 === d.capacity) await finish(q, d, "Capacity reached");
      return { receipt };
    }
    check(
      ["draft", "paused", "open"].includes(d.state),
      409,
      "A final result cannot be changed.",
    );
    if (action === "cancel") {
      check(
        !(await q("SELECT receipt FROM tickets WHERE campaign=? LIMIT 1", id))
          .length,
        409,
        "Draws with entries must reach a result.",
      );
      await q(
        "UPDATE campaigns SET state='cancelled',closed=?,reason=? WHERE id=?",
        now(),
        z.string().trim().min(4).max(160).parse(b.reason),
        id,
      );
    } else if (action === "pause" || action === "publish") {
      if (action === "publish") {
        check(
          (b.commitment === undefined &&
            !(
              await q(
                "SELECT id FROM events WHERE action='Draft photos updated' AND subject=? LIMIT 1",
                id,
              )
            ).length) ||
            b.commitment === d.commitment,
          409,
          "Review the latest photos before publishing.",
        );
        await available(q, award);
        if (award?.mode === "prize" && d.state === "draft")
          check(
            (await q("SELECT digest FROM photos WHERE campaign=? LIMIT 1", id))
              .length,
            409,
            "Add a product photo before publishing a real prize.",
          );
        if (award?.mode === "prize")
          check(
            b.confirmed === true,
            400,
            "Confirm publication of this prize.",
          );
      }
      check(
        d.ends > now() &&
          (action === "pause"
            ? d.state === "open"
            : ["draft", "paused"].includes(d.state)),
        409,
        "That change is unavailable.",
      );
      await q(
        "UPDATE campaigns SET state=? WHERE id=?",
        action === "pause" ? "paused" : "open",
        id,
      );
    } else throw new Problem(404, "Unknown action.");
    await audit(q, m.id, action, id);
    return {};
  });
}
