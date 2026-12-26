import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  createHash,
  randomUUID,
} from "node:crypto";
import { z } from "zod";
import { tx, now, lock, type Query } from "./db";
import { type Member } from "./model";

export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function check(
  ok: unknown,
  status: number,
  message: string,
): asserts ok {
  if (!ok) throw new Problem(status, message);
}
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const equal = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
const password = z.string().min(12).max(128);
const handle = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,29}$/);
const nickname = z.string().trim().min(2).max(36);
const credentials = z.object({ handle, password });
type Saved = Member & { pass: string; recovery: string };
export const ttl = 7 * 86400;

// Bound memory use during bursts on small instances. No database locks during scrypt.
let active = 0;
async function derive(p: string, salt = randomBytes(16).toString("hex")) {
  check(active < 2, 429, "Busy signing people in. Please retry shortly.");
  active++;
  try {
    const key = await new Promise<Buffer>((resolve, reject) =>
      scrypt(
        p,
        salt,
        64,
        { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
        (e, key) => (e ? reject(e) : resolve(key)),
      ),
    );
    return salt + "." + key.toString("hex");
  } finally {
    active--;
  }
}
export async function limit(key: string, max: number, seconds = 600) {
  const count = await tx(async (q) => {
    const t = now();
    await q("DELETE FROM limits WHERE until_at<=?", t);
    const [r] = await q<{ hits: number }>(
      "INSERT INTO limits(bucket,hits,until_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=limits.hits+1 RETURNING hits",
      digest(key),
      t + seconds,
    );
    return r.hits;
  });
  check(count <= max, 429, "Please wait before trying again.");
}
export async function audit(
  q: Query,
  actor: string,
  action: string,
  subject: string,
) {
  await q(
    "INSERT INTO events VALUES(?,?,?,?,?)",
    randomUUID(),
    actor,
    action,
    subject,
    now(),
  );
}
export async function who(q: Query, session: string, writing = false) {
  if (!session) return null;
  const [m] = await q<Member>(
    "SELECT m.id,m.handle,m.nickname,m.role,m.joined,m.alerts FROM sessions s JOIN members m ON s.member=m.id WHERE s.digest=? AND s.expires>?" +
      (writing && lock ? " FOR UPDATE OF m" : ""),
    digest(session),
    now(),
  );
  if (m && writing && lock) {
    const [valid] = await q(
      "SELECT digest FROM sessions WHERE digest=? AND expires>?",
      digest(session),
      now(),
    );
    if (!valid) return null;
  }
  return m ?? null;
}
// Setup is single-use and writes its activation event in the same transaction.
// Delegation never transfers the original owner's authority.
export async function owner(q: Query, m: Member) {
  return (
    m.role === "admin" &&
    (
      await q(
        "SELECT id FROM events WHERE action='Administrator activated' AND actor=? AND subject=?",
        m.id,
        m.id,
      )
    ).length === 1
  );
}
export async function lookupMember(q: Query, m: Member, raw: unknown) {
  check(await owner(q, m), 403, "Only the site owner can change access.");
  const [account] = await q<Pick<Member, "id" | "handle" | "joined" | "role">>(
    "SELECT id,handle,joined,role FROM members WHERE handle=?" + lock,
    handle.parse(raw),
  );
  check(
    account && account.id !== m.id,
    404,
    "Choose another existing account.",
  );
  return account;
}
async function issue(q: Query, id: string, old: string) {
  const key = token();
  await q(
    "DELETE FROM sessions WHERE expires<=? OR digest=?",
    now(),
    digest(old),
  );
  await q(
    "INSERT INTO sessions VALUES(?,?,?,?)",
    digest(key),
    id,
    now(),
    now() + ttl,
  );
  return key;
}
export async function auth(
  action: string,
  body: Record<string, unknown>,
  session: string,
) {
  if (action === "logout") {
    await tx((q) => q("DELETE FROM sessions WHERE digest=?", digest(session)));
    return { key: "" };
  }
  if (action === "register") {
    const b = credentials
      .extend({ nickname, accepted: z.literal(true) })
      .parse(body);
    const hash = await derive(b.password),
      id = randomUUID(),
      recovery = token();
    return tx(async (q) => {
      const [added] = await q(
        "INSERT INTO members(id,handle,nickname,pass,recovery,role,joined,terms) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(handle) DO NOTHING RETURNING id",
        id,
        b.handle,
        b.nickname,
        hash,
        digest(recovery),
        "member",
        now(),
        "service-v3",
      );
      check(added, 409, "Choose a different username.");
      if (body.language) {
        const { saveProfile } = await import("./media");
        await saveProfile(q, id, { language: body.language });
      }
      return { key: await issue(q, id, session), recovery };
    });
  }
  if (action === "login" || action === "recover") {
    const b = credentials.parse(body);
    await limit("login/" + b.handle, 12);
    const [m] = await tx((q) =>
      q<Saved>("SELECT * FROM members WHERE handle=?", b.handle),
    );
    const reset = action === "recover";
    const hash = await derive(
      b.password,
      reset ? undefined : m?.pass.split(".")[0],
    );
    const proof = reset
      ? digest(z.string().min(30).max(100).parse(body.code).trim())
      : hash;
    check(
      m && equal(proof, reset ? m.recovery : m.pass),
      401,
      "Check your username and credentials.",
    );
    return tx(async (q) => {
      const [current] = await q<Saved>(
        "SELECT * FROM members WHERE id=?" + lock,
        m.id,
      );
      check(
        current && current.pass === m.pass && current.recovery === m.recovery,
        409,
        "Please sign in again.",
      );
      const recovery = reset ? token() : undefined;
      if (recovery) {
        await q(
          "UPDATE members SET pass=?,recovery=? WHERE id=?",
          hash,
          digest(recovery),
          m.id,
        );
        await q("DELETE FROM sessions WHERE member=?", m.id);
      }
      return { key: await issue(q, m.id, session), recovery };
    });
  }
  const me = await tx((q) => who(q, session));
  check(me, 401, "Please sign in.");
  const [m] = await tx((q) =>
    q<Saved>("SELECT * FROM members WHERE id=?", me.id),
  );
  if (
    ["password", "remove", "setup", "claim", "team-access"].includes(action)
  ) {
    await limit("confirm/" + me.id, 10);
    check(
      m &&
        equal(
          await derive(password.parse(body.current), m.pass.split(".")[0]),
          m.pass,
        ),
      401,
      "Check your current password.",
    );
  }
  const hash =
    action === "password" ? await derive(password.parse(body.password)) : null;
  return tx(async (q) => {
    const user = await who(q, session, true);
    check(user && user.id === me.id, 401, "Please sign in again.");
    const [current] = await q<Saved>("SELECT * FROM members WHERE id=?", me.id);
    check(m && current.pass === m.pass, 401, "Please sign in again.");
    if (action === "team-access") {
      const target = await lookupMember(q, user, body.handle);
      const role = z.enum(["member", "admin"]).parse(body.role);
      check(
        target.id === body.id &&
          role !== target.role &&
          body.confirmed === true,
        409,
        "Review this account again.",
      );
      if (role === "admin") {
        const [entry] = await q(
          "SELECT receipt FROM tickets WHERE member=? LIMIT 1",
          target.id,
        );
        check(
          !entry,
          409,
          "Use a separate administrator account with no draw entries.",
        );
        // Optional participant emails must not turn into operator notifications.
        await q("DELETE FROM mail_preferences WHERE member=?", target.id);
      } else {
        await q(
          "DELETE FROM notices WHERE member=? AND (campaign IS NOT NULL OR id LIKE 'incident-%')",
          target.id,
        );
        await q(
          "DELETE FROM favorites WHERE member=? AND campaign IN (SELECT id FROM campaigns WHERE state='draft')",
          target.id,
        );
      }
      await q("DELETE FROM decision_codes WHERE member=?", target.id);
      await q("DELETE FROM sessions WHERE member=?", target.id);
      await q("UPDATE members SET role=? WHERE id=?", role, target.id);
      await audit(
        q,
        user.id,
        role === "admin" ? "Admin access granted" : "Admin access revoked",
        target.id,
      );
      return {};
    }
    if (action === "claim") {
      const { transition } = await import("./claims");
      const outcome = await transition(q, user, body);
      await q(
        "UPDATE limits SET hits=hits-1 WHERE bucket=? AND hits>0",
        digest("confirm/" + me.id),
      );
      return outcome;
    }
    if (action === "profile") {
      const { saveProfile } = await import("./media");
      await saveProfile(q, me.id, body);
      await q(
        "UPDATE members SET nickname=?,alerts=? WHERE id=?",
        nickname.parse(body.nickname),
        z.boolean().parse(body.alerts) ? 1 : 0,
        me.id,
      );
    } else if (action === "revoke") {
      await q(
        "DELETE FROM sessions WHERE member=? AND digest<>?",
        me.id,
        digest(session),
      );
    } else if (action === "password" && hash) {
      const recovery = token();
      await q(
        "UPDATE members SET pass=?,recovery=? WHERE id=?",
        hash,
        digest(recovery),
        me.id,
      );
      await q("DELETE FROM sessions WHERE member=?", me.id);
      return { key: await issue(q, me.id, session), recovery };
    } else if (action === "remove") {
      check(
        user.role === "member" && body.confirm === user.handle,
        400,
        "Confirm your username. Admin accounts require operator review.",
      );
      const active = await q(
        "SELECT t.campaign FROM tickets t JOIN campaigns d ON d.id=t.campaign LEFT JOIN claims c ON c.campaign=t.campaign AND c.member=t.member WHERE t.member=? AND d.rules LIKE 'award-v1:%' AND (d.state IN ('open','paused') OR c.phase IN ('invited','correction','submitted','approved','shipped','disputed')) LIMIT 1",
        me.id,
      );
      check(
        !active.length,
        409,
        "Finish active prize or rehearsal draws and claims before closing. Contact support for help.",
      );
      await q("UPDATE claims SET tracking=NULL WHERE member=?", me.id);
      await q(
        "UPDATE claim_events SET note='' WHERE campaign IN (SELECT campaign FROM claims WHERE member=?)",
        me.id,
      );
      await q("DELETE FROM members WHERE id=?", me.id);
      return { key: "" };
    } else if (action === "setup") {
      const code = process.env.ADMIN_SETUP_KEY;
      check(
        code &&
          code.length >= 32 &&
          typeof body.code === "string" &&
          equal(body.code, code),
        403,
        "Administrator setup is unavailable or the code is incorrect.",
      );
      const [entry] = await q(
        "SELECT receipt FROM tickets WHERE member=? LIMIT 1",
        me.id,
      );
      check(
        !entry,
        409,
        "Use a separate administrator account with no draw entries.",
      );
      const [used] = await q(
        "INSERT INTO setup VALUES('admin') ON CONFLICT DO NOTHING RETURNING id",
      );
      check(used, 409, "Administrator setup already completed.");
      await q("UPDATE members SET role='admin' WHERE id=?", me.id);
      await q("DELETE FROM sessions WHERE member=?", me.id);
      await audit(q, me.id, "Administrator activated", me.id);
      return { key: await issue(q, me.id, session) };
    } else throw new Problem(404, "Unknown action.");
    return {};
  });
}
