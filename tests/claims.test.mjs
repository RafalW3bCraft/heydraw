import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHmac, randomUUID } from "node:crypto";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import pg from "pg";
import sharp from "sharp";
import { DatabaseSync } from "node:sqlite";
const testKeys = await generateKeyPair("RS256");
const jwk = await exportJWK(testKeys.publicKey);
const dir = await mkdtemp(join(tmpdir(), "heydraw-"));
const file = join(dir, "test.sqlite");
let db = process.env.HEYDRAW_TEST_PG || "";
if (db && new URL(db).hostname !== "127.0.0.1")
  throw Error("Use a fresh local test database");
const adminKey = randomBytes(32).toString("hex"),
  password = randomBytes(18).toString("hex");
const base = "http://127.0.0.1:3131";
let browser, server, operator, member, other;
const inbox = join(dir, "mail");
const signing = randomBytes(32);
const maintenance = randomBytes(32).toString("hex");
if (db) {
  const client = new pg.Client({ connectionString: db });
  await client.connect();
  const name = "claims_" + randomBytes(6).toString("hex");
  await client.query("CREATE SCHEMA " + name);
  await client.end();
  const connection = new URL(db);
  connection.searchParams.set("options", "-csearch_path=" + name);
  db = connection.href;
}
async function launch(port, enabled = false) {
  const server = spawn(
    process.execPath,
    [
      "--import",
      "./tests/mail-fixture.mjs",
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      stdio: ["ignore", "ignore", "inherit"],
      env: {
        ...process.env,
        HEYDRAW_DB: file,
        DATABASE_URL: db,
        ADMIN_SETUP_KEY: adminKey,
        PREVIEW_CATALOG: "false",
        LOCAL_INBOX: inbox,
        LOCAL_JWK: JSON.stringify({ ...jwk, kid: "fixture" }),
        HEYDRAW_PREVIEW_CRON: "github",
        OPERATOR_EMAIL: "operator@example.invalid",
        RESEND_WEBHOOK_SECRET: "whsec_" + signing.toString("base64"),
        RESEND_API_KEY: "local-fixture",
        MAIL_FROM: "test@example.invalid",
        APP_ORIGIN: "https://example.invalid",
        MAINTENANCE_KEY: maintenance,
        REAL_PRIZES_ENABLED: String(enabled),
        LEGAL_OPERATOR: "Test operator",
        PRIZE_MARKET: "Test market",
        APPROVED_RULES_VERSION: "test-v1",
        RENDER: "",
        SECURE_COOKIES: "false",
      },
    },
  );
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Server exited");
    try {
      if ((await fetch("http://127.0.0.1:" + port + "/api/health/ready")).ok)
        return server;
    } catch {}
    await delay(100);
  }
  throw Error("Server did not become ready");
}
async function start() {
  server = await launch(3131);
}
async function stop(child = server) {
  if (child && child.exitCode === null) {
    const exited = once(child, "exit");
    child.kill();
    await exited;
  }
}
before(async () => {
  await start();
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
});
after(async () => {
  await browser?.close();
  await stop();
  await rm(dir, { recursive: true, force: true });
});
async function api(action, user, body, status = 200, origin = base) {
  const r = await fetch(origin + "/api/" + action, {
    method: body ? "POST" : "GET",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "X-Heydraw": "1",
      Cookie: user?.cookie || "",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const value = await r.json();
  if (status)
    assert.equal(
      r.status,
      status,
      action + " returned " + r.status + " " + (value.error || ""),
    );
  const header = r.headers.get("set-cookie");
  if (header && user) {
    assert.match(header, /HttpOnly/i);
    assert.match(header, /SameSite=lax/i);
    user.cookie = header.split(";")[0];
  }
  return { ...value, status: r.status };
}
async function register(handle) {
  const u = { handle };
  const res = await api("register", u, {
    handle,
    nickname: "A tester",
    password,
    accepted: true,
  });
  u.recovery = res.recovery;
  assert.ok(u.cookie && u.recovery);
  return u;
}
const ends = () => Math.floor(Date.now() / 1000) + 86400;
const draft = {
  title: "Delivery lab",
  description: "Testing the complete journey",
  theme: "Audio",
  capacity: 2,
  ends: ends(),
  mode: "rehearsal",
  hours: 72,
};
const real = {
  ...draft,
  mode: "prize",
  prize: "Example camera",
  sponsor: "Sample sponsor",
  value: "USD 150",
  eligibility: "Adults only",
  delivery: "Within 14 days",
  url: "https://example.invalid/rules",
  approved: true,
  images: [
    "data:image/jpeg;base64," +
      (
        await sharp("public/catalog/camera.webp").resize(128).jpeg().toBuffer()
      ).toString("base64"),
  ],
};
const state = async (who) => (await api("state", who)).desk;
async function create(fields = draft) {
  const { id } = await api("create", operator, fields);
  await api("publish", operator, { id, confirmed: true });
  const d = (await api("state")).draws.find((d) => d.id === id);
  return { id, commitment: d.commitment, accepted: true, eligible: true };
}
async function close(d) {
  const first = await api("enter", member, d);
  await api("enter", other, d);
  const result = (await api("state")).draws.find((x) => x.id === d.id);
  return first.receipt === result.winner ? [member, other] : [other, member];
}
async function sql(stmt, args = []) {
  if (db) {
    const c = new pg.Client({ connectionString: db });
    await c.connect();
    try {
      return (await c.query(stmt.replace("?", "$1"), args)).rows;
    } finally {
      await c.end();
    }
  }
  const c = new DatabaseSync(file);
  try {
    return c.prepare(stmt).all(...args);
  } finally {
    c.close();
  }
}
const claim = (u, id, step, version, status = 200, extra = {}) =>
  api(
    "claim",
    u,
    { id, step, version, confirmed: true, current: password, ...extra },
    status,
  );
async function maintain(key = maintenance) {
  return await fetch(base + "/api/maintenance", {
    method: "POST",
    headers: { Authorization: "Bearer " + key },
  });
}
test("environment and publication gates, scheduler authentication", async () => {
  operator = await register("desk_operator");
  await api("setup", operator, { current: password, code: adminKey });
  member = await register("entrant_one");
  other = await register("entrant_two");
  assert.equal((await state()).enabled, false);
  await api("create", operator, real, 409);
  assert.equal((await maintain("none")).status, 403);
  assert.equal((await maintain()).status, 200);
});
test("browser rehearsal from draft through correction, approval, dispatch, dispute, replacement and receipt", async (t) => {
  async function login(u, width) {
    const p = await browser.newPage({ viewport: { width, height: 830 } });
    t.after(() => p.close());
    p.setDefaultTimeout(9000);
    await p.goto(base + "/login");
    await p.locator("[name=handle]").fill(u.handle);
    await p.locator("[name=password]").fill(password);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await p.getByText("@" + u.handle, { exact: true }).waitFor();
    return p;
  }
  const op = await login(operator, 1280);
  await op.goto(base + "/admin");
  await op.getByText("Review configuration").click();
  await op.getByText("Delivery signing key").waitFor();
  await op.getByText("Prize email outcomes").click();
  await op.getByText("No tracked claim emails yet.").waitFor();
  await op.getByText("Resend delivery check", { exact: true }).click();
  await api("test-mail", member, {}, 403);
  await op.getByRole("button", { name: "Test Resend delivery" }).click();
  await op.getByText("Waiting for webhook", { exact: true }).waitFor();
  const testMessage = (await messages()).at(-1);
  assert.deepEqual(testMessage.to, ["delivered@resend.dev"]);
  assert.equal(await webhook(testMessage.id, "delivered", false), 401);
  assert.equal(
    (await api("admin", operator)).operations.mailTest.status,
    "accepted",
  );
  assert.equal(await webhook(testMessage.id, "delivered"), 200);
  const testReport = (await api("admin", operator)).operations;
  assert.equal(testReport.mailTest.status, "delivered");
  assert.equal(testReport.delivery.delivered, undefined);
  await op.getByLabel("Draw type").selectOption("rehearsal");
  for (const name of ["title", "description", "capacity"])
    await op.locator("form [name=" + name + "]").fill(String(draft[name]));
  await op
    .locator("[name=ends]")
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await op.getByRole("button", { name: "Create draft" }).click();
  await op.getByRole("button", { name: "Publish" }).click();
  await op.getByRole("button", { name: "Pause" }).waitFor();
  const { id } = (await api("state")).draws[0];
  const one = await login(member, 320),
    two = await login(other, 390);
  for (const p of [one, two]) {
    await p.goto(base + "/draw/" + id);
    await p.getByRole("checkbox").check();
    await p.getByRole("button", { name: "Enter free draw" }).click();
    await p.getByText("Download receipt").waitFor();
  }
  const won = (await state(member)).claims.length > 0;
  const p = won ? one : two,
    loser = won ? other : member,
    winner = won ? member : other;
  assert.deepEqual((await state(loser)).claims, []);
  await api("acknowledge", winner, { id }, 409);
  await api(
    "remove",
    winner,
    { confirm: winner.handle, current: password },
    409,
  );
  await claim(loser, id, "submit", 1, 404);
  await claim(loser, id, "approve", 1, 403);
  await p.reload();
  await p.getByText("View claim").click();
  await p.getByText("Mark all as read").click();
  await p.getByText("Inbox marked as read.").waitFor();
  async function decide(page, title, expected, note, tracking) {
    await page.goto(base + "/claims");
    await page.locator("summary").filter({ hasText: title }).click();
    const form = page.locator("details[open] form");
    if (note) await form.locator("[name=note]").fill(note);
    if (tracking) await form.locator("[name=tracking]").fill(tracking);
    await form.getByRole("checkbox").check();
    await form.locator("[name=current]").fill(password);
    await form.getByRole("button").click();
    await page
      .locator(".case .tag")
      .getByText(expected, { exact: true })
      .or(page.locator(".case .tag").filter({ hasText: expected }))
      .first()
      .waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await decide(p, "Submit claim", "Under review");
  await claim(loser, id, "submit", 1, 404);
  await decide(
    op,
    "Request correction",
    "Correction requested",
    "Check sponsor details",
  );
  await decide(p, "Resubmit claim", "Under review", "Sponsor confirmed");
  await decide(op, "Approve claim", "Ready for dispatch", "Reviewed QA100");
  await decide(op, "Record dispatch", "Dispatched", null, "Carrier QA001");
  await decide(p, "Report delivery issue", "Delivery issue", "Lost package");
  await decide(
    op,
    "Record replacement",
    "Dispatched",
    "Sponsor replaced",
    "Carrier QA002",
  );
  await decide(p, "Confirm receipt", "Received");
  assert.equal((await state(winner)).history.length, 9);
  await op.reload();
  const wait = op.waitForEvent("download");
  await op.getByRole("button", { name: "Download all cases" }).click();
  const report = await readFile(await (await wait).path(), "utf8");
  const [outcome] = JSON.parse(report).rows;
  assert.equal(outcome.phase, "received");
  assert.equal(outcome.disputes, 1);
  assert.equal(outcome.entries, 2);
  assert.doesNotMatch(report, /QA002|Reviewed QA100|Lost package/);

  for (const u of [loser, undefined]) {
    assert.ok(!JSON.stringify(await api("state", u)).includes("QA002"));
  }
  assert.ok(!JSON.stringify(await api("proof/" + id)).includes("QA002"));
});
test("hourly maintenance closes due draws without enabling commercial publication", async () => {
  const d = await create();
  await api("enter", member, d);
  await sql("UPDATE campaigns SET ends=1 WHERE id=?", [d.id]);
  // Schedule confirmation is recorded separately from the commercial heartbeat.
  const endpoint = "/api/preview-maintenance";
  const jwt = await new SignJWT({
    repository: "RafalW3bCraft/heydraw",
    repository_id: "1022432911",
    ref: "refs/heads/main",
    repository_visibility: "public",
    event_name: "schedule",
    workflow_ref:
      "RafalW3bCraft/heydraw/.github/workflows/maintenance.yml@refs/heads/main",
  })
    .setProtectedHeader({ alg: "RS256", kid: "fixture" })
    .setAudience("https://heydraw.onrender.com" + endpoint)
    .setIssuer("https://token.actions.githubusercontent.com")
    .setIssuedAt()
    .setJti(randomUUID())
    .setSubject("fixture")
    .setExpirationTime("4m")
    .sign(testKeys.privateKey);
  const run = async () =>
    fetch(base + endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + jwt },
    });
  const response = await run();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).mode, "preview");
  assert.equal((await run()).status, 200);
  assert.equal(
    (await sql("SELECT campaign FROM results WHERE campaign=?", [d.id])).length,
    1,
  );
  const ops = (await api("admin", operator)).operations;
  assert.ok(ops.previewRun);
  assert.equal((await state()).enabled, false);
});
test("one reminder, expiry, immutable selection and decline", async () => {
  const d = await create();
  const [w] = await close(d);
  await sql(
    "UPDATE claims SET deadline=" + (ends() - 3600) + " WHERE campaign=?",
    [d.id],
  );
  await Promise.all([maintain(), maintain()]);
  assert.equal(
    (await state(w)).notices.filter((n) => n.message.includes("reminder"))
      .length,
    1,
  );
  await sql("UPDATE claims SET deadline=1 WHERE campaign=?", [d.id]);
  await maintain();
  assert.equal(
    (await state(w)).claims.find((c) => c.campaign === d.id).phase,
    "expired",
  );
  const second = await create();
  const [winner] = await close(second);
  await claim(winner, second.id, "decline", 1);
  assert.equal(
    (await state(winner)).claims.find((c) => c.campaign === second.id).phase,
    "declined",
  );
});
const messages = async () =>
  JSON.parse(
    "[" + (await readFile(inbox, "utf8")).trim().split("\n").join(",") + "]",
  );
async function verify(u, email, expected = 200) {
  const sent = await api("send-code", u, { email });
  const code = (await messages()).at(-1).text.match(/\b\d{6}\b/)[0];
  assert.ok(!JSON.stringify(sent).includes(code));
  await api("verify-code", u, { code: "000000" }, 409);
  await api("verify-code", u, { code }, expected);
  await api("verify-code", u, { code }, 409);
}
test("one-time email verification, duplicate address and expired code", async () => {
  await verify(member, "one@example.invalid");
  await verify(other, "one@example.invalid", 409);
  await api("send-code", other, { email: "expired@example.invalid" });
  await sql("UPDATE contacts SET expires=1 WHERE confirmed=0");
  await api(
    "verify-code",
    other,
    { code: (await messages()).at(-1).text.match(/\b\d{6}\b/)[0] },
    409,
  );
  assert.equal((await state(other)).email, null);
});
test("mobile email verification, optional support alert and unsubscribe", async (t) => {
  const recipient = await register("alert_tester");
  await api("email-alerts", recipient, { enabled: true }, 409);
  const p = await browser.newPage({ viewport: { width: 360, height: 820 } });
  t.after(() => p.close());
  p.setDefaultTimeout(12000);
  await p.goto(base + "/login?next=claims");
  await p.locator("[name=handle]").fill(recipient.handle);
  await p.locator("[name=password]").fill(password);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.getByLabel("Email address").fill("receipt@example.invalid");
  await p.getByRole("button", { name: "Send code", exact: true }).click();
  await p.getByLabel("Confirmation code").waitFor();
  const code = (await messages()).at(-1).text.match(/\b\d{6}\b/)[0];
  await p.getByLabel("Confirmation code").fill(code);
  await p.getByRole("button", { name: "Verify email", exact: true }).click();
  await p.getByRole("button", { name: "Turn on optional emails" }).click();
  await p.getByRole("button", { name: "Turn off optional emails" }).waitFor();
  const reply = async (title) => {
    await api("support", recipient, { body: title });
    const ticket = (await api("admin", operator)).messages.find(
      (x) => x.body === title,
    );
    await api("reply", operator, {
      id: ticket.id,
      answer: "Only accessible in app",
    });
    await maintain();
    await delay(300);
  };
  await reply("Review my delivery request");
  const sent = await messages();
  assert.equal(sent.at(-1).to[0], "receipt@example.invalid");
  assert.match(sent.at(-1).text, /Support replied/);
  assert.doesNotMatch(sent.at(-1).text, /Only accessible/);
  await p.getByRole("button", { name: "Turn off optional emails" }).click();
  await p.getByRole("button", { name: "Turn on optional emails" }).waitFor();
  await reply("Second request for support");
  assert.equal((await messages()).length, sent.length);
  assert.equal((await state(recipient)).notices.length, 2);
});
async function codeFor(u, id, step, version) {
  await api("decision-code", u, { id, step, version });
  return (await messages())
    .filter((m) => m.text.includes("Confirm " + step + " for draw " + id))
    .at(-1)
    .text.match(/code (\d{6})/)[1];
}
test("rejection with reason and documented dispute closure", async () => {
  const d = await create();
  const [u] = await close(d);
  await claim(u, d.id, "submit", 1);
  await claim(operator, d.id, "reject", 2, 400);
  await claim(operator, d.id, "reject", 2, 200, {
    note: "Outside the test region",
  });
  const { id } = await create();
  const info = (await api("state")).draws.find((d) => d.id === id);
  const [w] = await close({ id, accepted: true, commitment: info.commitment });
  await claim(w, id, "submit", 1);
  await claim(operator, id, "approve", 2, 200, { note: "Verified QA001" });
  await claim(operator, id, "ship", 3, 200, { tracking: "Parcel 011" });
  await claim(w, id, "dispute", 4, 200, { note: "Missing item" });
  await claim(operator, id, "resolve", 5, 200, { note: "Located parcel" });
  assert.equal(
    (await state(w)).claims.find((x) => x.campaign === id).phase,
    "resolved",
  );
});
test(
  "Postgres sponsor flow with simulated provider failure and retry",
  { skip: !db },
  async (t) => {
    await stop();
    server = await launch(3131, true);
    await sql("UPDATE scheduler SET checked=1");
    assert.equal((await state()).enabled, false);
    await maintain();
    assert.ok((await state()).enabled);
    await api("create", operator, { ...real, approved: false }, 400);
    const empty = await api("create", operator, { ...real, images: [] });
    await api("publish", operator, { id: empty.id, confirmed: true }, 409);
    await api("cancel", operator, { id: empty.id, reason: "No image" });
    const d = await create(real);
    await api("enter", other, d, 409);
    await verify(other, "two@example.invalid");
    await api("enter", member, { ...d, eligible: false }, 400);
    await writeFile(inbox + ".offline", "");
    const [w, l] = await close(d);
    await maintain();
    await delay(300);
    assert.ok((await state(operator)).queued > 0);
    const failed = (await messages()).filter((m) => m.text.includes(d.id));
    assert.equal(new Set(failed.map((m) => m.key)).size, 3);
    await rm(inbox + ".offline");
    await sql("UPDATE notices SET retry_at=0 WHERE mail='queued'");
    await maintain();
    const retried = (await messages())
      .filter((m) => m.text.includes(d.id))
      .slice(failed.length);
    assert.deepEqual(
      new Set(retried.map((m) => m.key)),
      new Set(failed.map((m) => m.key)),
    );
    assert.equal(
      retried.filter((m) => m.text.includes("/draw/" + d.id)).length,
      2,
    );
    assert.equal(
      retried.filter((m) => m.text.includes("/claims#case-" + d.id)).length,
      1,
    );
    const beforeCount = (await messages()).length;
    await api("enter", l, d);
    await maintain();
    assert.equal((await messages()).length, beforeCount);
    assert.ok(
      (await state(l)).notices.some((n) => n.campaign === d.id && !n.has_case),
    );
    assert.equal((await state(operator)).queued, 0);
    const accepted = (await messages()).at(-1);
    assert.equal(await webhook(accepted.id, "delivered"), 200);
    assert.equal(
      (await api("admin", operator)).operations.delivery.delivered,
      1,
    );
    const { id } = d;
    assert.equal(
      (await state(operator)).claims.find((x) => x.campaign === id).contact,
      null,
    );
    await api("decision-code", l, { id, step: "submit", version: 1 }, 409);
    const code = await codeFor(w, id, "submit", 1);
    await claim(w, id, "submit", 1, 409, { code: "000000" });
    await claim(w, id, "decline", 1, 409, { code });
    const outcomes = await Promise.all([
      claim(w, id, "submit", 1, 0, { code }),
      claim(w, id, "submit", 1, 0, { code }),
    ]);
    assert.deepEqual(outcomes.map((x) => x.status).sort(), [200, 409]);
    await maintain();
    const reviewAlerts = (await messages()).filter(
      (m) =>
        m.to[0] === "operator@example.invalid" &&
        m.text.includes("Under review") &&
        m.text.includes(id),
    );
    assert.equal(reviewAlerts.length, 1);
    const address = (await state(w)).email;
    assert.ok(!reviewAlerts[0].text.includes(address));
    assert.equal(
      (await state(operator)).claims.find((x) => x.campaign === id).contact,
      address,
    );
    assert.ok(!JSON.stringify(await api("state", l)).includes(address));
    const admin = await browser.newPage({
      viewport: { width: 390, height: 860 },
    });
    t.after(() => admin.close());
    admin.setDefaultTimeout(10000);
    await admin.goto(base + "/login?next=claims");
    await admin.locator("[name=handle]").fill(operator.handle);
    await admin.locator("[name=password]").fill(password);
    await admin.getByRole("button", { name: "Sign in", exact: true }).click();
    const active = admin.locator("#case-" + id);
    await active
      .locator("summary")
      .filter({ hasText: "Approve claim" })
      .click();
    await active.getByRole("button", { name: "Send decision code" }).click();
    await admin.getByText(/Check your email. This code/).waitFor();
    const msg = (await messages()).find((m) =>
      m.text.includes("Confirm approve for draw " + id),
    );
    assert.deepEqual(msg.to, ["operator@example.invalid"]);
    const form = active.locator("details[open] form");
    await form.locator("[name=code]").fill(msg.text.match(/code (\d{6})/)[1]);
    await form.locator("[name=note]").fill("Approved record QA22");
    await form.getByRole("checkbox").check();
    await form.locator("[name=current]").fill(password);
    await form.getByRole("button", { name: "Approve claim" }).click();
    await active
      .locator(".tag")
      .filter({ hasText: "Ready for dispatch" })
      .waitFor();

    await claim(operator, id, "ship", 3, 200, {
      tracking: "ABC 003",
      code: await codeFor(operator, id, "ship", 3),
    });
    await claim(w, id, "receive", 4);
    assert.equal(
      (await state(operator)).claims.find((x) => x.campaign === id).contact,
      null,
    );
    await maintain();
    assert.ok(
      (await messages()).some((m) => m.text.includes("Prize claim · Received")),
    );
  },
);

async function webhook(provider, type, valid = true, age = 0) {
  const body = JSON.stringify({
    type: "email." + type,
    data: { email_id: provider },
  });
  const id = "msg_" + randomUUID(),
    time = String(Math.floor(Date.now() / 1000) - age);
  const sig = createHmac("sha256", valid ? signing : randomBytes(32))
    .update(id + "." + time + "." + body)
    .digest("base64");
  const response = await fetch(base + "/api/mail-events", {
    method: "POST",
    body,
    headers: {
      "content-type": "application/json",
      "svix-id": id,
      "svix-timestamp": time,
      "svix-signature": "v1," + sig,
    },
  });
  return response.status;
}
test("delivery events are authenticated, ordered and private", async () => {
  const ops = async () => (await api("admin", operator)).operations;
  assert.equal((await ops()).checks["Delivery signing key"], true);
  assert.equal((await api("state", member)).operations, undefined);
  const delivered = (await ops()).delivery.delivered || 0;
  const provider = randomUUID();
  assert.equal(await webhook(provider, "delivered", false), 401);
  assert.equal(await webhook(provider, "bounced", true, 610), 401);
  assert.equal(await webhook(provider, "delivery_delayed"), 200);
  assert.equal((await ops()).delivery.delayed, undefined);
  // Join the delivery callback to a synthetic existing notice without sending mail.
  const nid = randomUUID();
  await sql(
    "INSERT INTO notices(id,member,campaign,message,at_time) SELECT ?,id,(SELECT campaign FROM claims LIMIT 1),'Fixture',1 FROM members WHERE handle='entrant_one'",
    [nid],
  );
  await sql(
    "UPDATE mail_delivery SET notice=? WHERE provider='" + provider + "'",
    [nid],
  );
  assert.equal((await ops()).delivery.delayed, 1);
  assert.equal(await webhook(provider, "delivered"), 200);
  assert.equal(await webhook(provider, "delivery_delayed"), 200);
  assert.equal((await ops()).delivery.delivered, delivered + 1);
  const before = (await state(operator)).notices.length;
  for (const event of ["bounced", "bounced", "delivered", "complained"])
    assert.equal(await webhook(provider, event), 200);
  const mailCount = (await messages()).length;
  await sql(
    "INSERT INTO notices(id,member,campaign,message,at_time,mail) SELECT ?,id,(SELECT campaign FROM claims LIMIT 1),'Held fixture',2,'queued' FROM members WHERE handle='entrant_one'",
    [randomUUID()],
  );
  await maintain();
  const report = await ops();
  assert.equal(report.delivery.held, 1);
  assert.equal((await messages()).length, mailCount);
  assert.equal(report.delivery.complained, 1);
  assert.equal(report.issues.length, 1);
  assert.equal((await state(operator)).notices.length, before + 1);
  assert.equal(JSON.stringify(report).includes(provider), false);
  assert.ok(
    (await state(member)).notices.some((n) =>
      n.message.includes("problem with email delivery"),
    ),
  );
  assert.ok(
    !(await state(other)).notices.some((n) =>
      n.message.includes("problem with email delivery"),
    ),
  );
});

test(
  "browser prize listing, email verification, entry, review, shipment and receipt",
  { skip: !db },
  async (t) => {
    await maintain();
    const u = await register("pilot_recipient");
    async function login(account, width) {
      const p = await browser.newPage({ viewport: { width, height: 850 } });
      t.after(() => p.close());
      p.setDefaultTimeout(12500);
      await p.goto(base + "/login");
      await p.locator("[name=handle]").fill(account.handle);
      await p.locator("[name=password]").fill(password);
      await p.getByRole("button", { name: "Sign in", exact: true }).click();
      await p.getByText("@" + account.handle, { exact: true }).waitFor();
      return p;
    }
    const admin = await login(operator, 1280);
    await admin.goto(base + "/admin");
    await admin.getByLabel("Draw type").selectOption("prize");
    const title = "Camera shipment pilot";
    const fields = {
      ...real,
      title,
      retail: "150",
      ends: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    };
    for (const key of [
      "title",
      "sponsor",
      "prize",
      "eligibility",
      "delivery",
      "url",
      "description",
      "capacity",
      "retail",
      "ends",
    ])
      await admin
        .locator('form [name="' + key + '"]')
        .fill(String(fields[key]));
    await admin.getByLabel("Currency").selectOption("USD");
    await admin.locator("[name=approved]").check();
    await admin
      .getByLabel("Product photos")
      .setInputFiles([
        "public/catalog/camera.webp",
        "public/catalog/camera-detail.webp",
      ]);
    await admin.getByLabel("Remove photo 2").waitFor();
    await admin.getByRole("button", { name: "Create draft" }).click();
    const item = admin.locator("article").filter({ hasText: title });
    await item.getByText("draft", { exact: true }).waitFor();
    assert.equal(await admin.getByLabel("Draw type").inputValue(), "practice");
    admin.once("dialog", (dialog) => dialog.accept());
    await item.getByRole("button", { name: "Publish", exact: true }).click();
    await item.getByRole("button", { name: "Pause", exact: true }).waitFor();
    const draw = (await api("state")).draws.find((d) => d.title === title);
    assert.equal(JSON.parse(draw.product).images.length, 2);
    assert.equal(JSON.parse(draw.product).retail, "150.00");
    let p = await login(u, 375);
    await p.goto(base + "/draw/" + draw.id);
    await p.getByRole("link", { name: "Verify email to enter" }).click();
    await p.getByLabel("Email address").fill("pilot@example.invalid");
    await p.getByRole("button", { name: "Send code", exact: true }).click();
    await p.getByLabel("Confirmation code").waitFor();
    const code = (await messages())
      .find((m) => m.to[0] === "pilot@example.invalid")
      .text.match(/\b\d{6}\b/)[0];
    await p.getByLabel("Confirmation code").fill(code);
    await p.getByRole("button", { name: "Verify email", exact: true }).click();
    await p.getByRole("link", { name: /Return to draw/ }).click();
    await p.getByRole("checkbox").first().check();
    await p.getByRole("checkbox").last().check();
    await p.getByRole("button", { name: "Enter free draw" }).click();
    await p.getByText("Download receipt").waitFor();
    await api("enter", other, {
      id: draw.id,
      commitment: draw.commitment,
      eligible: true,
      accepted: true,
    });
    if (!(await state(u)).claims.some((c) => c.campaign === draw.id))
      p = await login(other, 375);
    await p.goto(base + "/draw/" + draw.id);
    await p.getByRole("button", { name: "Verify result" }).click();
    await p.locator(".reveal").waitFor();
    await p.getByRole("link", { name: "View claim" }).click();
    async function act(page, step, label, next, note, tracking) {
      const active = page.locator("#case-" + draw.id);
      await active.locator("summary").filter({ hasText: label }).click();
      const form = active.locator("details[open] form");
      if (step !== "receive") {
        await form.getByRole("button", { name: "Send decision code" }).click();
        await page.getByText(/Check your email. This code/).waitFor();
        const msg = (await messages()).find((m) =>
          m.text.includes("Confirm " + step + " for draw " + draw.id),
        );
        await form
          .locator("[name=code]")
          .fill(msg.text.match(/code (\d{6})/)[1]);
      }
      if (note) await form.locator("[name=note]").fill(note);
      if (tracking) await form.locator("[name=tracking]").fill(tracking);
      await form.getByRole("checkbox").check();
      await form.locator("[name=current]").fill(password);
      await form.getByRole("button", { name: label, exact: true }).click();
      await active.locator(".tag").filter({ hasText: next }).waitFor();
    }
    await act(p, "submit", "Submit claim", "Under review");
    await admin.goto(base + "/claims");
    await act(
      admin,
      "approve",
      "Approve claim",
      "Ready for dispatch",
      "Review REF987",
    );
    await act(
      admin,
      "ship",
      "Record dispatch",
      "Dispatched",
      null,
      "Carrier QA7789",
    );
    await p.reload();
    await act(p, "receive", "Confirm receipt", "Received");
    await maintain();
    assert.ok(
      !(await messages()).some((m) =>
        /Carrier QA7789|Review REF987/.test(m.text),
      ),
    );
  },
);
