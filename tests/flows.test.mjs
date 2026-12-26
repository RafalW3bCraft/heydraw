import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import pg from "pg";
import { DatabaseSync } from "node:sqlite";
const dir = await mkdtemp(join(tmpdir(), "heydraw-"));
const file = join(dir, "test.sqlite");
const db = process.env.HEYDRAW_TEST_PG || "";
if (db && new URL(db).hostname !== "127.0.0.1")
  throw Error("Use a fresh local test database");
const adminKey = randomBytes(32).toString("hex"),
  password = randomBytes(18).toString("hex");
const base = "http://127.0.0.1:3111";
let browser, server, operator, member, other, draw;
async function launch(port) {
  const server = spawn(
    process.execPath,
    [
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
        PREVIEW_CATALOG: "true",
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
  server = await launch(3111);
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
async function create(title, capacity = 2) {
  const { id } = await api("create", operator, {
    title,
    description: "A test practice draw",
    capacity,
    ends: ends(),
    theme: "Photography",
  });
  await api("publish", operator, { id });
  return (await api("state", member)).draws.find((d) => d.id === id);
}
const enter = (d, u, status = 200) =>
  api(
    "enter",
    u,
    { id: d.id, accepted: true, commitment: d.commitment },
    status,
  );
test("healthy, empty entrant lists, private seeds, anonymous catalog", async () => {
  const state = await api("state");
  assert.equal(state.draws.length, 4);
  assert.ok(state.draws.every((d) => d.count === 0 && !d.secret));
  assert.equal(state.user, null);
  await api("admin", null, null, 403);
  await api("enter", null, {}, 401);
});
test("register, login, logout, recovery and password rotation", async () => {
  member = await register("bluebird");
  other = await register("moonbeam");
  await api(
    "register",
    {},
    { handle: "BLUEBIRD", nickname: "A tester", password, accepted: true },
    409,
  );
  const old = { ...member };
  await api("logout", member, {});
  assert.equal((await api("state", old)).user, null);
  await api("login", member, { handle: member.handle, password });
  const second = {};
  await api("login", second, { handle: member.handle, password });
  await api("revoke", member, {});
  assert.equal((await api("state", second)).user, null);
  const next = randomBytes(20).toString("hex");
  const { recovery } = await api("recover", member, {
    handle: member.handle,
    code: member.recovery,
    password: next,
  });
  assert.notEqual(recovery, member.recovery);
  await api("password", member, { current: next, password });
  await api("profile", member, { nickname: "Updated", alerts: false });
  const state = await api("state", member);
  assert.equal(state.user.nickname, "Updated");
  assert.equal(state.sessions.length, 1);
});
test("one-time operator enrollment, protected controls and support", async (t) => {
  operator = await register("operator_test");
  const participant = await register("practice_member");
  await enter((await api("state")).draws.at(-1), participant);
  assert.equal((await api("state", participant)).setupAvailable, false);
  assert.equal((await api("state", operator)).setupAvailable, true);
  await api("setup", participant, { current: password, code: adminKey }, 409);
  const p = await browser.newPage();
  t.after(() => p.close());
  p.setDefaultTimeout(10000);
  await p.goto(base + "/login");
  await p.locator("[name=handle]").fill(operator.handle);
  await p.locator("[name=password]").fill(password);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL(base + "/profile");
  await p.goto(base + "/setup");
  await p.locator("[name=current]").fill(password);
  await p.locator("[name=code]").fill(adminKey);
  await p.getByRole("button", { name: "Activate administrator" }).click();
  await p.getByRole("heading", { name: "Administration" }).waitFor();
  await api("login", operator, { handle: operator.handle, password });
  assert.equal((await api("state", other)).setupAvailable, false);
  assert.equal(Number((await api("admin", operator)).stats.members), 3);
  await api("setup", other, { current: password, code: adminKey }, 409);
  await enter((await api("state")).draws[0], operator, 403);
  await api("admin", member, null, 403);
  await api("create", member, {}, 403);
  await api("support", member, { body: "Please help me read my receipt" });
  const { messages } = await api("admin", operator);
  assert.equal(messages.length, 1);
  await api("reply", operator, {
    id: messages[0].id,
    answer: "Open My entries.",
  });
  assert.equal(
    (await api("state", member)).messages[0].answer,
    "Open My entries.",
  );
  assert.equal((await api("state", other)).messages.length, 0);
});
test("a discarded draft and its internal reason remain private", async () => {
  const { id } = await api("create", operator, {
    title: "Draft only",
    description: "Private operator draft",
    capacity: 2,
    ends: ends(),
    theme: "Design",
  });
  const visible = async (user) =>
    (await api("state", user)).draws.find((d) => d.id === id);
  assert.equal(await visible(member), undefined);
  await api("cancel", operator, { id, reason: "Internal draft check" });
  assert.equal((await visible(operator)).state, "cancelled");
  assert.equal(await visible(member), undefined);
  assert.equal(await visible(null), undefined);
});
test("pause, resume, favorites, member receipts and retry after closure", async () => {
  draw = await create("Receipt check");
  const { id } = draw;
  await api("favorite", member, { id, saved: true });
  assert.equal(
    (await api("state", member)).draws.find((d) => d.id === id).favorite,
    1,
  );
  await api("pause", operator, { id });
  await enter(draw, member, 409);
  await api("publish", operator, { id });
  const one = await enter(draw, member);
  await api("cancel", operator, { id, reason: "Already open" }, 409);
  const two = await enter(draw, other);
  assert.equal((await enter(draw, member)).receipt, one.receipt);
  const final = (await api("state")).draws.find((d) => d.id === id);
  assert.equal(final.count, 2);
  assert.equal(final.mine, null);
  assert.ok([one.receipt, two.receipt].includes(final.winner));
  await api("acknowledge", one.receipt === final.winner ? member : other, {
    id,
  });
  await api("publish", operator, { id }, 409);
  assert.equal((await api("proof/" + id)).receipts.length, 2);
});
test("one remaining spot accepts one request and survives restart", async () => {
  const d = await create("Race to capacity");
  await enter(d, member);
  const users = await Promise.all([register("lucky_a"), register("lucky_b")]);
  users.push(other, await register("lucky_c"), await register("lucky_d"));
  // Two production processes share the isolated PostgreSQL test database.
  // Each of five members retries twenty times for the one remaining place.
  const second = db ? await launch(3112) : null;
  try {
    const responses = await Promise.all(
      Array.from({ length: 100 }, async (_, i) => {
        const user = users[i % users.length];
        const r = await api(
          "enter",
          user,
          { id: d.id, accepted: true, commitment: d.commitment },
          0,
          second && i % 2 ? "http://127.0.0.1:3112" : base,
        );
        return { user, ...r };
      }),
    );
    const accepted = responses.filter((r) => r.status === 200);
    assert.equal(accepted.length, 20);
    assert.equal(new Set(accepted.map((r) => r.user)).size, 1);
    assert.equal(new Set(accepted.map((r) => r.receipt)).size, 1);
    assert.equal(responses.filter((r) => r.status === 409).length, 80);
  } finally {
    if (second) await stop(second);
  }
  const record = await api("proof/" + d.id);
  await stop();
  // End the load fixture before exercising the interactive scenarios.
  // Both production processes are stopped. Only the disposable test DB is used.
  if (db) {
    const client = new pg.Client({ connectionString: db });
    await client.connect();
    try {
      await client.query("DELETE FROM limits");
    } finally {
      await client.end();
    }
  } else {
    const fixture = new DatabaseSync(file);
    fixture.exec("DELETE FROM limits");
    fixture.close();
  }
  await start();
  assert.deepEqual(await api("proof/" + d.id), record);
  assert.equal((await api("state", member)).user.handle, member.handle);
});
async function expireFixture(d) {
  // Build an expired fixture with a matching commitment so proof verification
  // exercises the deadline path without sleeping for a minute.
  const expiredCommitment = (secret) =>
    createHash("sha256")
      .update(
        JSON.stringify([
          "heydraw-1",
          d.id,
          d.title,
          d.description,
          d.capacity,
          1,
          d.theme,
          d.rules,
          secret,
        ]),
      )
      .digest("hex");
  if (db) {
    const client = new pg.Client({ connectionString: db });
    await client.connect();
    const row = (
      await client.query("SELECT secret FROM campaigns WHERE id=$1", [d.id])
    ).rows[0];
    await client.query(
      "UPDATE campaigns SET ends=1,commitment=$2 WHERE id=$1",
      [d.id, expiredCommitment(row.secret)],
    );
    await client.end();
  } else {
    const store = new DatabaseSync(file);
    const row = store
      .prepare("SELECT secret FROM campaigns WHERE id=?")
      .get(d.id);
    store
      .prepare("UPDATE campaigns SET ends=1,commitment=? WHERE id=?")
      .run(expiredCommitment(row.secret), d.id);
    store.close();
  }
}
test("empty draw cancellation and deadline close for a partial roster", async () => {
  const empty = await create("Empty practice");
  await api("cancel", operator, { id: empty.id, reason: "Test cancelled" });
  const d = await create("Past deadline");
  await enter(d, member);
  await expireFixture(d);
  const state = await api("state");
  assert.equal(state.draws.find((x) => x.id === d.id).state, "closed");
  assert.equal(state.draws.find((x) => x.id === empty.id).state, "cancelled");
  const p = await browser.newPage();
  try {
    await p.goto(base + "/draw/" + d.id);
    await p.getByRole("button", { name: "Verify result" }).click();
    await p.getByText(/Verified. The roster/).waitFor({ timeout: 8000 });
  } finally {
    await p.close();
  }
});
test("mobile browser signs up, saves a draw, enters and changes settings", async (t) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 850 } });
  t.after(() => p.close());
  p.setDefaultTimeout(8000);
  const click = async (name) =>
    p.getByRole("button", { name, exact: true }).click();
  await p.goto(base);
  await p.locator(".card").first().waitFor();
  if (process.env.SCREEN_DIR)
    await p.screenshot({ path: join(process.env.SCREEN_DIR, "mobile.png") });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByLabel("Search draws").fill("headphones");
  assert.equal(await p.locator(".card").count(), 1);
  await p.getByRole("link", { name: "Register" }).click();
  await p.locator("[name=nickname]").fill("Sky");
  await p.locator("[name=handle]").fill("sky_browser");
  await p.locator("[name=password]").fill(password);
  await p.getByRole("checkbox").check();
  await click("Create account");
  await click("I saved my code");
  await p.getByText("@sky_browser").waitFor();
  await p.locator("[name=nickname]").fill("Mint");
  await click("Save settings");
  await p.getByText("Settings saved.").waitFor();
  await p.goto(base);
  await click("Save Studio headphones");
  await p.getByText("Draw saved.").waitFor();
  await p.getByRole("link", { name: "Saved", exact: true }).click();
  await p.getByText("Studio headphones", { exact: true }).click();
  await p.getByRole("checkbox").check();
  await click("Enter free draw");
  await p.getByText("Your receipt", { exact: true }).waitFor();
  await p.reload();
  await p.getByText("Your receipt", { exact: true }).waitFor();
  await p.goto(base + "/admin");
  await p.getByText("Admin access required").waitFor();
  await p.goto(base + "/profile");
  await click("Sign out");
  await p.getByRole("link", { name: "Sign in" }).waitFor();
});
test("desktop browser verifies public result and opens all policy pages", async (t) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1024 } });
  t.after(() => p.close());
  p.setDefaultTimeout(7500);
  await p.goto(base);
  await p.locator(".card").first().waitFor();
  if (process.env.SCREEN_DIR)
    await p.screenshot({ path: join(process.env.SCREEN_DIR, "desktop.png") });
  await p.goto(base + "/draw/" + draw.id);
  await p.getByRole("button", { name: "Verify result" }).click();
  await p.getByText(/Verified. The roster/).waitFor();
  await p.getByRole("button", { name: "Replay verified result" }).click();
  await p.getByRole("button", { name: "Skip animation" }).click();
  const proof = await api("proof/" + draw.id);
  assert.match(
    await p.locator(".outcome").innerText(),
    new RegExp("#0" + (proof.position + 1) + " selected"),
  );
  for (const page of [
    "privacy",
    "cookies",
    "terms",
    "rules",
    "about",
    "fairness",
    "contact",
  ]) {
    await p.goto(base + "/" + page);
    await p.getByRole("heading", { level: 1 }).waitFor();
    assert.ok(await p.getByText("info@heydraw.cv").isVisible());
  }
});
test("admin browser creates, publishes and pauses a new campaign", async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  p.setDefaultTimeout(7000);
  await p.goto(base + "/login");
  await p.locator("[name=handle]").fill(operator.handle);
  await p.locator("[name=password]").fill(password);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.getByRole("link", { name: "Admin", exact: true }).click();
  await p.locator("[name=title]").fill("Browser test");
  await p.locator("textarea[name=description]").fill("Test a new campaign");
  await p.locator("[name=capacity]").fill("4");
  await p
    .locator("[name=ends]")
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await p.getByRole("button", { name: "Create draft" }).click();
  const card = p.locator("article").filter({ hasText: "Browser test" });
  await card.getByRole("button", { name: "Publish" }).click();
  await card.getByRole("button", { name: "Pause" }).click();
  await card.getByRole("button", { name: "Resume" }).click();
  await card.getByRole("button", { name: "Pause" }).waitFor();
  await card.locator("summary").click();
  await card.locator("[name=reason]").fill("End preview");
  await card.getByRole("button", { name: "Confirm cancellation" }).click();
  await card.getByText("End preview").waitFor();
});
test("download a receipt before close and compare it anonymously after close", async (t) => {
  const d = await create("Portable receipt");
  const p = await browser.newPage({ viewport: { width: 375, height: 800 } });
  t.after(() => p.close());
  p.setDefaultTimeout(8000);
  await p.goto(base + "/login?draw=" + d.id);
  await p.locator("[name=handle]").fill(member.handle);
  await p.locator("[name=password]").fill(password);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.getByRole("checkbox").check();
  await p.getByRole("button", { name: "Enter free draw" }).click();
  const wait = p.waitForEvent("download");
  await p.getByRole("button", { name: "Download receipt" }).click();
  const file = await wait;
  const copy = JSON.parse(await readFile(await file.path(), "utf8"));
  assert.equal(copy.commitment, d.commitment);
  assert.equal(copy.receipt, (await enter(d, member)).receipt);
  assert.ok(!copy.secret && !copy.handle);
  await enter(d, other);
  await p.context().clearCookies();
  await p.reload();
  await p.getByText("Compare a saved receipt").click();
  const check = async (contents, expected) => {
    await p.getByLabel("Receipt file").setInputFiles({
      name: "receipt.json",
      mimeType: "application/json",
      buffer: Buffer.from(contents),
    });
    await p.getByRole("button", { name: "Verify result" }).click();
    await p.getByText(expected).waitFor();
  };
  await check("bad file", /Choose an original/);
  await check(
    JSON.stringify({ ...copy, commitment: "wrong draw" }),
    /does not match/,
  );
  await check(
    JSON.stringify({ ...copy, receipt: "0".repeat(32) }),
    /Verification failed/,
  );
  await check(
    JSON.stringify(copy),
    /Verified. The original commitment matches/,
  );
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
});
test("all sample scenarios, animation controls and motion preference", async (t) => {
  const p = await browser.newPage({ viewport: { width: 360, height: 790 } });
  t.after(() => p.close());
  p.setDefaultTimeout(9000);
  await p.goto(base + "/try");
  const click = async (name) =>
    p.getByRole("button", { name, exact: true }).click();
  const status = p.locator(".outcome");
  for (const scenario of [
    "Full draw",
    "Deadline",
    "One entry",
    "No entries",
    "Paused",
    "Cancelled",
  ]) {
    await click(scenario);
    if (["No entries", "Paused", "Cancelled"].includes(scenario)) {
      await p.getByRole("heading", { name: scenario, exact: true }).waitFor();
      assert.equal(await p.locator(".outcome").count(), 0);
      continue;
    }
    await click("Reveal sample");
    if (scenario === "One entry") {
      assert.match(await status.innerText(), /#01 selected/);
      continue;
    }
    await click("Skip animation");
    const selected = await status.innerText();
    assert.match(selected, /Sample ticket #0[1-8] selected/);
    await click("Wheel");
    await click("Reveal sample");
    await p.getByRole("button", { name: "Replay result" }).waitFor();
    assert.equal(await status.innerText(), selected);
    if (process.env.SCREEN_DIR && scenario === "Full draw")
      await p.screenshot({
        path: join(process.env.SCREEN_DIR, "wheel.png"),
        fullPage: true,
      });
    await click("Instant");
    await click("Reveal sample");
    assert.equal(await status.innerText(), selected);
    await p.emulateMedia({ reducedMotion: "reduce" });
    await click("Ticket reel");
    await click("Reveal sample");
    assert.equal(await status.innerText(), selected);
    await p.emulateMedia({ reducedMotion: "no-preference" });
  }
});
test("public, member and operator routes fit small phones, tablets and desktop", async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  async function visit(path, selector = "h1") {
    const res = await p.goto(base + "/" + path);
    assert.equal(res.status(), 200);
    await p.locator(selector).first().waitFor();
    await p.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 850 });
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 0)
        errors.push(path + " at " + width + " overflows by " + overflow);
      if (
        process.env.SCREEN_DIR &&
        ["try", "admin", "register", "", "profile"].includes(path) &&
        [320, 390, 1440].includes(width)
      )
        await p.screenshot({
          path: join(process.env.SCREEN_DIR, (path || "home") + width + ".png"),
        });
    }
  }
  for (const path of [
    "",
    "try",
    "claims",
    "rules",
    "terms",
    "privacy",
    "cookies",
    "about",
    "contact",
    "fairness",
    "register",
    "recover",
    "login",
    "draw/" + draw.id,
    "admin",
    "setup",
    "profile",
    "entries",
    "saved",
    "results",
  ])
    await visit(path, path === "results" ? "h2" : "h1");
  async function login(user) {
    await p.goto(base + "/login");
    await p.locator("[name=handle]").fill(user.handle);
    await p.locator("[name=password]").fill(password);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await p.getByText("@" + user.handle, { exact: true }).waitFor();
  }
  await login(member);
  await visit("profile");
  await visit("setup");
  assert.ok(await p.getByText("Setup unavailable").isVisible());
  await visit("claims");
  await visit("entries", "h2");
  await visit("saved", "h2");
  await visit("contact", "textarea");
  await p.getByLabel("Question").fill("Could you explain my receipt?");
  await p.getByRole("button", { name: "Send question" }).click();
  await p.getByText("Could you explain my receipt?").waitFor();
  await p.goto(base + "/profile");
  await p.getByRole("button", { name: "Sign out", exact: true }).click();
  await p.waitForURL(base + "/");
  await login(operator);
  await visit("setup");
  assert.ok(await p.getByText("Administrator active").isVisible());
  await visit("claims");
  await visit("admin", "h1");
  await p.getByText("Result acknowledged", { exact: true }).first().waitFor();
  await p
    .getByLabel("Reply", { exact: true })
    .first()
    .fill("Use the saved file to check the roster.");
  await p.getByRole("button", { name: "Send reply" }).first().click();
  await p.getByText("Use the saved file to check the roster.").waitFor();
  assert.deepEqual(errors, []);
});

test("profile photo and address stay private, Hindi survives a fresh sign-in, and both tutorials play", async (t) => {
  const p = await browser.newPage({ viewport: { width: 320, height: 810 } });
  t.after(() => p.close());
  p.setDefaultTimeout(10000);
  const name = "bilingual_qa";
  const fill = (n, v) =>
    p
      .locator("[name=" + n + "]")
      .first()
      .fill(v);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(base + "/register");
  await fill("nickname", "River");
  await fill("handle", name);
  await fill("password", password);
  await p.getByRole("checkbox").check();
  await click("Create account");
  await click("I saved my code");
  await p.locator("[name=language]").selectOption("hi");
  await p.locator("input[type=file]").setInputFiles("public/catalog/pack.webp");
  await p.locator(".thumbs img").waitFor();
  await p.locator("form summary").click();
  await fill("fullName", "Test Person");
  await fill("city", "Testcity");
  await fill("address", "Sample lane 441");
  await click("Save settings");
  await p.getByText("सेटिंग्स सहेजी गईं।").waitFor();
  for (const user of [null, operator, other])
    assert.ok(
      !JSON.stringify(await api("state?profile=1", user)).includes(
        "Sample lane 441",
      ),
    );
  await click("लॉग आउट");
  await p.waitForURL(base + "/");
  await p.evaluate(() => localStorage.clear());
  await p.goto(base + "/login");
  await fill("handle", name);
  await fill("password", password);
  await click("Sign in");
  await p.getByRole("heading", { name: "आपकी प्रोफ़ाइल" }).waitFor();
  assert.equal(
    await p.locator("[name=address]").inputValue(),
    "Sample lane 441",
  );
  assert.ok(
    (await p.locator(".thumbs img").getAttribute("src")).startsWith(
      "data:image/webp",
    ),
  );
  await click("फ़ोटो हटाएँ 1");
  await p.locator("form summary").click();
  await fill("address", "");
  await click("सेटिंग्स सहेजें");
  await p.getByText("सेटिंग्स सहेजी गईं।").waitFor();
  await p.reload();
  await p.locator("[name=language]").waitFor();
  assert.equal(await p.locator(".thumbs img").count(), 0);
  assert.equal(await p.locator("[name=address]").inputValue(), "");
  for (const path of [
    "",
    "profile",
    "entries",
    "saved",
    "results",
    "try",
    "guide",
    "claims",
    "rules",
    "cookies",
    "privacy",
    "terms",
    "about",
    "contact",
    "fairness",
  ]) {
    await p.goto(base + "/" + path);
    await p.locator("html[lang=hi] main :is(h1,h2)").first().waitFor();
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      path,
    );
  }
  await p.goto(base + "/guide");
  for (const locale of ["hi", "en"]) {
    if (locale === "en") await click("English");
    const player = p.locator('video[src="/guide-' + locale + '.mp4"]');
    await player.waitFor();
    await player.evaluate(async (v) => {
      v.muted = true;
      await v.play();
    });
    await p.waitForFunction(
      () => document.querySelector("video").currentTime > 0,
    );
    assert.equal(await player.evaluate((v) => Math.round(v.duration)), 42);
  }
});
test("admin photo gallery, draft privacy, Hindi listing, original value and product proof", async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  p.setDefaultTimeout(10000);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const fill = (k, v) =>
    p
      .locator("form [name=" + k + "]")
      .first()
      .fill(v);
  await p.goto(base + "/login");
  await fill("handle", operator.handle);
  await fill("password", password);
  await click("Sign in");
  await p.getByRole("link", { name: "Admin", exact: true }).click();
  await fill("title", "Gallery test");
  await fill("description", "A sample gallery");
  await fill("brand", "Studio");
  await fill("specs", "Internal flash\nCarry strap");
  await fill("original", "2900");
  await fill("retail", "2400");
  await p.getByText("Hindi listing", { exact: true }).click();
  await fill("titleHi", "नमूना कैमरा");
  await fill("descriptionHi", "केवल परीक्षण");
  await fill("capacity", "2");
  await fill(
    "ends",
    new Date(Date.now() + 86400000).toISOString().slice(0, 16),
  );
  await p
    .locator("input[type=file]")
    .setInputFiles([
      "public/catalog/camera.webp",
      "public/catalog/camera-detail.webp",
    ]);
  await p.locator(".thumbs img").nth(1).waitFor();
  await click("Create draft");
  const card = p.locator("article").filter({ hasText: "Gallery test" });
  await card.waitFor();
  let d = (await api("state", operator)).draws.find(
    (x) => x.title === "Gallery test",
  );
  const product = JSON.parse(d.product);
  assert.equal(product.images.length, 2);
  const first = d.commitment;
  await api(
    "draft-photos",
    member,
    { id: d.id, commitment: first, images: [] },
    403,
  );
  await card.getByRole("button", { name: "Edit photos" }).click();
  assert.equal(await card.getByRole("button", { name: "Publish" }).count(), 0);
  await card.getByRole("button", { name: "Set cover 2" }).click();
  await card
    .locator("input[type=file]")
    .setInputFiles("public/catalog/lamp.webp");
  await card.locator(".thumbs img").nth(2).waitFor();
  await card.getByRole("button", { name: "Remove photo 3" }).click();
  await card.getByRole("button", { name: "Save photos" }).click();
  await card.getByRole("button", { name: "Edit photos" }).waitFor();
  d = (await api("state", operator)).draws.find(
    (x) => x.title === "Gallery test",
  );
  assert.notEqual(d.commitment, first);
  assert.deepEqual(JSON.parse(d.product).images, [...product.images].reverse());
  await api(
    "draft-photos",
    operator,
    { id: d.id, commitment: first, images: [] },
    409,
  );
  await api("publish", operator, { id: d.id, commitment: first }, 409);
  const photo = base + "/api/photo/" + d.id + "/" + product.images[0];
  assert.equal((await fetch(photo)).status, 404);
  await card.getByRole("button", { name: "Publish" }).click();
  await card.getByRole("button", { name: "Pause" }).waitFor();
  await api(
    "draft-photos",
    operator,
    { id: d.id, commitment: d.commitment, images: [] },
    409,
  );
  const file = await fetch(photo);
  assert.equal(file.status, 200);
  assert.equal(
    createHash("sha256")
      .update(Buffer.from(await file.arrayBuffer()))
      .digest("hex"),
    product.images[0],
  );
  await p.goto(base + "/draw/" + d.id);
  await p.getByText("₹2,900").waitFor();
  await p.getByText("₹2,400").waitFor();
  await click("Photo 2");
  await click("Zoom photo");
  await p.locator("dialog[open] img").evaluate((image) => image.decode());
  await click("Close");
  await enter(d, member);
  await enter(d, other);
  await p.reload();
  await click("Verify result");
  await p.getByText(/Verified. The roster/).waitFor();
  const q = await browser.newPage();
  t.after(() => q.close());
  q.setDefaultTimeout(7000);
  await q.goto(base + "/draw/" + d.id);
  await q.locator(".locale").click();
  await q.getByRole("heading", { name: "नमूना कैमरा" }).waitFor();
  await q.route("**/api/state", async (route) => {
    const r = await route.fetch(),
      data = await r.json();
    const item = data.draws.find((x) => x.id === d.id);
    item.product = item.product.replace("2400", "2401");
    await route.fulfill({ json: data });
  });
  await q.reload();
  await q.getByRole("button", { name: "नतीजा सत्यापित करें" }).click();
  await q.getByText(/सत्यापन विफल/).waitFor();
});

test("owner reviews an account, grants and revokes admin access with session sign-out", async (t) => {
  const u = await register("photo_manager");
  const p = await browser.newPage({ viewport: { width: 390, height: 860 } });
  t.after(() => p.close());
  p.setDefaultTimeout(12000);
  await p.goto(base + "/login");
  await p.locator("[name=handle]").fill(operator.handle);
  await p.locator("[name=password]").fill(password);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.getByRole("link", { name: "Admin", exact: true }).click();
  const team = p.locator(".team");
  await team.locator("summary").click();
  await team.locator("[name=account]").fill(u.handle);
  await team.locator("form button").click();
  const change = async (name) => {
    await team.locator("[name=confirmed]").check();
    await team.locator("[name=current]").fill(password);
    await team.getByRole("button", { name, exact: true }).click();
  };
  await api("team-lookup", u, { handle: operator.handle }, 403);
  await api("team-lookup", operator, { handle: operator.handle }, 404);
  const participant = await api("team-lookup", operator, {
    handle: other.handle,
  });
  await api(
    "team-access",
    operator,
    {
      id: participant.id,
      handle: participant.handle,
      role: "admin",
      current: password,
      confirmed: true,
    },
    409,
  );
  await change("Grant admin access");
  await p
    .locator(".toast")
    .filter({ hasText: "Admin access granted" })
    .waitFor();
  await team.locator("form [name=account]").waitFor();
  assert.equal((await api("state", u)).user, null);
  await api("login", u, { handle: u.handle, password });
  const delegated = await api("admin", u);
  assert.equal(delegated.team, null);
  assert.ok(delegated.events.some((e) => e.action === "Admin access granted"));
  await api("team-lookup", u, { handle: other.handle }, 403);
  await api(
    "team-access",
    u,
    {
      current: password,
      handle: operator.handle,
      role: "member",
      confirmed: true,
    },
    403,
  );
  const draft = await api("create", u, {
    title: "Manager draft",
    description: "Check delegation",
    capacity: 4,
    ends: ends(),
    theme: "Design",
  });
  await api("publish", u, { id: draft.id });
  const managed = (await api("state", u)).draws.find((d) => d.id === draft.id);
  await enter(managed, u, 403);
  await team
    .locator(".row button")
    .filter({ hasText: "Review access" })
    .click();
  await change("Revoke admin access");
  await p
    .locator(".toast")
    .filter({ hasText: "Admin access revoked" })
    .waitFor();
  await team.getByText("No other admins yet.").waitFor();
  assert.equal((await api("state", u)).user, null);
  await api("login", u, { handle: u.handle, password });
  const restored = await api("state", u);
  assert.equal(restored.user.role, "member");
  assert.equal(restored.draws.find((d) => d.id === managed.id).restricted, 1);
  await api("admin", u, null, 403);
  await enter(managed, u, 403);
  await api("cancel", operator, { id: draft.id, reason: "End manager test" });
});

test("catalog photos are independent and can be browsed by keyboard, arrows and swipe", async (t) => {
  const p = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
  });
  t.after(() => p.close());
  p.setDefaultTimeout(10000);
  await p.goto(base);
  const card = p.locator(".card").filter({ hasText: "Studio headphones" });
  await card.waitFor();
  const sources = async () =>
    p.locator(".cardPhoto").evaluateAll((xs) => xs.map((x) => x.src));
  const before = await sources();
  assert.equal(new Set(before).size, 4);
  await card.getByRole("button", { name: "Next photo" }).click();
  const after = await sources();
  assert.equal(after.filter((x, i) => x !== before[i]).length, 1);
  await card.locator("h2 a").click();
  await p.locator(".cover").click();
  await p.keyboard.press("ArrowRight");
  await p.locator("dialog img").evaluate((i) => i.decode());
  assert.match(
    await p.locator("dialog img").getAttribute("src"),
    /audio-detail/,
  );
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Previous photo" })
    .click();
  await p.keyboard.press("Escape");
  assert.match(
    await p.locator(".cover img").getAttribute("src"),
    /audio\.webp/,
  );
  await p.locator(".cover").evaluate((el) => {
    for (const [type, x] of [
      ["touchstart", 240],
      ["touchend", 50],
    ]) {
      const finger = new Touch({
        identifier: 1,
        target: el,
        clientX: x,
        clientY: 100,
      });
      el.dispatchEvent(
        new TouchEvent(type, {
          touches: type === "touchstart" ? [finger] : [],
          changedTouches: [finger],
          bubbles: true,
        }),
      );
    }
  });
  await p.locator('.cover img[src*="audio-detail"]').waitFor();
  await p.getByText("Go to entry", { exact: false }).click();
  await p.getByRole("link", { name: "Create account", exact: true }).click();
  await p.waitForURL(/register\?draw=/);
});

test("four catalog themes close on schedule, including paused and zero-entry draws", async () => {
  const catalog = (await api("state", member)).draws;
  const sample = (t) => catalog.find((d) => d.title === t);
  const audio = sample("Studio headphones"),
    camera = sample("Pocket camera"),
    pack = sample("Weekend pack"),
    lamp = sample("Desk lamp");
  assert.deepEqual(
    [audio.theme, camera.theme, pack.theme, lamp.theme],
    ["Audio", "Photography", "Outdoors", "Design"],
  );
  await enter(camera, member);
  await enter(camera, other);
  await api("pause", operator, { id: camera.id });
  await api("pause", operator, { id: pack.id });
  for (const d of [audio, camera, pack, lamp]) await expireFixture(d);
  const closed = (await api("state")).draws;
  const find = (d) => closed.find((c) => c.id === d.id);
  assert.equal(find(pack).state, "cancelled");
  assert.equal(find(pack).winner, null);
  assert.equal(find(pack).reason, "No entries");
  for (const d of [audio, camera, lamp]) {
    const result = find(d),
      proof = await api("proof/" + d.id);
    assert.equal(result.state, "closed");
    assert.equal(result.winner, proof.receipts[proof.position]);
    assert.equal(result.count, d === camera ? 2 : 1);
  }
});
test("account closure clears sessions while retaining receipts", async () => {
  const prior = { ...member };
  await api("remove", member, { confirm: member.handle, current: password });
  assert.equal((await api("state", prior)).user, null);
  assert.equal((await api("proof/" + draw.id)).receipts.length, 2);
});
test("browser revokes another session, changes password, recovers, then closes account", async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  p.setDefaultTimeout(9000);
  const u = await register("recovery_browser");
  const field = (name) => p.locator("form [name=" + name + "]").first();
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(base + "/login");
  await field("handle").fill(u.handle);
  await field("password").fill(password);
  await click("Sign in");
  await p.getByText("Other session", { exact: true }).waitFor();
  await click("Sign out other sessions");
  await p.getByText("Other sessions signed out.").waitFor();
  assert.equal((await api("state", u)).user, null);
  await field("current").fill(password);
  await field("password").fill(randomBytes(18).toString("hex"));
  await click("Change password");
  const code = await p.locator("section.narrow code").innerText();
  await click("I saved my code");
  await click("Sign out");
  await p.waitForURL(base + "/");
  await p.goto(base + "/recover");
  await field("handle").fill(u.handle);
  await field("code").fill(code);
  await field("password").fill(password);
  await click("Reset password");
  assert.notEqual(await p.locator("section.narrow code").innerText(), code);
  await click("I saved my code");
  await p.getByText("Close account", { exact: true }).click();
  await field("confirm").fill(u.handle);
  await p.locator("details [name=current]").fill(password);
  await click("Permanently close account");
  await p.waitForURL(base + "/");
  await p.getByRole("link", { name: "Register" }).waitFor();
});
