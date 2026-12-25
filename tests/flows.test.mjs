import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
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
async function start() {
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3111",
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
      if ((await fetch(base + "/api/health/ready")).ok) return;
    } catch {}
    await delay(100);
  }
  throw Error("Server did not become ready");
}
async function stop() {
  if (server && server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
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
async function api(action, user, body, status = 200) {
  const r = await fetch(base + "/api/" + action, {
    method: body ? "POST" : "GET",
    headers: {
      Origin: base,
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
test("one-time operator enrollment, protected controls and support", async () => {
  operator = await register("operator_test");
  await api("setup", operator, { current: password, code: adminKey });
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
  const responses = await Promise.all(users.map((u) => enter(d, u, 0)));
  assert.deepEqual(
    responses.map((r) => r.status).sort(),
    [200, 409, 409, 409, 409],
  );
  const record = await api("proof/" + d.id);
  await stop();
  await start();
  assert.deepEqual(await api("proof/" + d.id), record);
  assert.equal((await api("state", member)).user.handle, member.handle);
});
test("empty draw cancellation and deadline close for a partial roster", async () => {
  const empty = await create("Empty practice");
  await api("cancel", operator, { id: empty.id, reason: "Test cancelled" });
  const d = await create("Past deadline");
  await enter(d, member);
  // Isolated fixture simulates a clock passing the deadline.
  if (db) {
    const client = new pg.Client({ connectionString: db });
    await client.connect();
    await client.query("UPDATE campaigns SET ends=1 WHERE id=$1", [d.id]);
    await client.end();
  } else {
    const store = new DatabaseSync(file);
    store.prepare("UPDATE campaigns SET ends=1 WHERE id=?").run(d.id);
    store.close();
  }
  const state = await api("state");
  assert.equal(state.draws.find((x) => x.id === d.id).state, "closed");
  assert.equal(state.draws.find((x) => x.id === empty.id).state, "cancelled");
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
  await card.getByRole("button", { name: "Resume" }).waitFor();
});
test("account closure clears sessions while retaining receipts", async () => {
  const prior = { ...member };
  await api("remove", member, { confirm: member.handle, current: password });
  assert.equal((await api("state", prior)).user, null);
  assert.equal((await api("proof/" + draw.id)).receipts.length, 2);
});
