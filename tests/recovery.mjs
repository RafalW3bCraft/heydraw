import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
const root = process.env.HEYDRAW_DRILL || "";
assert.match(root, /^\/tmp\/heydraw-restore\.[A-Za-z0-9]+$/);

assert.ok(!process.env.DATABASE_URL);
process.env.DATABASE_URL =
  "postgresql://drill:" +
  readFileSync(root + "/password", "utf8").trim() +
  "@127.0.0.1:56744/postgres";
process.env.PREVIEW_CATALOG = "false";
process.env.REAL_PRIZES_ENABLED = "false";
process.env.ADMIN_SETUP_KEY = randomBytes(32).toString("hex");
delete process.env.RESEND_API_KEY;
const require = createRequire(import.meta.url);
const source = process.env.HEYDRAW_COMPILED;
const { tx } = require(source + "/db.js");
const { auth } = require(source + "/auth.js");
const { change, list, proof, prepare } = require(source + "/draws.js");
const { verify } = require(source + "/proof.js");
const { desk } = require(source + "/claims.js");
const password = () => randomBytes(24).toString("hex");
async function register(handle, pass) {
  return (
    await auth(
      "register",
      { handle, nickname: "Trial member", accepted: true, password: pass },
      "",
    )
  ).key;
}
async function snapshot() {
  return tx(async (q) => {
    const [campaign] = await list(q, null);
    assert.equal(campaign.count, 100);
    const result = await proof(q, campaign.id);
    assert.ok(await verify(campaign, result));
    assert.equal(new Set(result.receipts).size, 100);
    const claims = await q("SELECT campaign,version,phase FROM claims");
    assert.deepEqual(claims, [
      { campaign: campaign.id, phase: "submitted", version: 2 },
    ]);
    const events = await q(
      "SELECT version,phase FROM claim_events ORDER BY version",
    );
    assert.deepEqual(
      events.map((e) => e.phase),
      ["invited", "submitted"],
    );
    const [winner] = await q(
      "SELECT handle FROM claims JOIN members ON claims.member=members.id",
    );
    const [{ total }] = await q("SELECT count(*) AS total FROM notices");
    return {
      campaign,
      result,
      events,
      claims,
      winner: winner.handle,
      notices: Number(total),
    };
  });
}
async function load() {
  const opPass = password();
  const account = await register("drill_operator", opPass);
  const admin = (
    await auth(
      "setup",
      { current: opPass, code: process.env.ADMIN_SETUP_KEY },
      account,
    )
  ).key;
  const { id } = await change(
    "create",
    {
      mode: "rehearsal",
      title: "Restore drill",
      description: "No value rehearsal",
      theme: "Design",
      capacity: 100,
      hours: 72,
      ends: Math.floor(Date.now() / 1000) + 3600,
    },
    admin,
  );
  await change("publish", { id }, admin);
  const [draw] = await tx((q) => list(q, null));
  const entry = { id, accepted: true, commitment: draw.commitment };
  const people = [];
  for (let i = 0; i < 100; i += 2) {
    const pair = await Promise.all(
      [i, i + 1].map(async (n) => {
        const handle = "drill_" + n,
          pass = password();
        return { handle, pass, key: await register(handle, pass) };
      }),
    );
    people.push(...pair);
  }
  const workers = [0, 1].map(
    (index) =>
      new Worker(new URL(import.meta.url), {
        workerData: {
          entry,
          keys: people.filter((_, i) => i % 2 === index).map((p) => p.key),
        },
        env: { ...process.env, DATABASE_URL: "" },
      }),
  );
  const receipts = await Promise.all(
    workers.map(
      (w) =>
        new Promise((resolve, reject) => {
          w.once("error", reject);
          w.once("message", resolve);
          w.once("exit", (status) => {
            if (status) reject(Error("Worker stopped"));
          });
        }),
    ),
  );
  assert.equal(new Set(receipts.flat()).size, 100);
  const [winner] = await tx((q) =>
    q("SELECT handle FROM members JOIN claims ON members.id=claims.member"),
  );
  const person = people.find((p) => p.handle === winner.handle);
  await auth(
    "claim",
    { id, step: "submit", current: person.pass, confirmed: true, version: 1 },
    person.key,
  );
  const before = await snapshot();
  writeFileSync(
    root + "/expected.json",
    JSON.stringify({ before, pass: person.pass }),
    { mode: 0o600 },
  );
  console.log(
    "100 accounts across two workers, 100 distinct receipts, one verified winner and one submitted claim",
  );
}
try {
  if (!isMainThread) {
    const tickets = await Promise.all(
      workerData.keys.map((key) => change("enter", workerData.entry, key)),
    );
    parentPort.postMessage(tickets.map((t) => t.receipt));
  } else if (process.argv[2] === "populate") {
    await prepare();
    await load();
  } else {
    assert.equal(process.argv[2], "check");
    const { before, pass } = JSON.parse(
      readFileSync(root + "/expected.json", "utf8"),
    );
    await prepare();
    assert.deepEqual(await snapshot(), before);
    const login = await auth(
      "login",
      { handle: before.winner, password: pass },
      "",
    );
    const { who } = require(source + "/auth.js");
    const restored = await tx(async (q) => desk(q, await who(q, login.key)));
    assert.equal(restored.claims.length, 1);
    assert.equal(restored.claims[0].phase, "submitted");
    console.log(
      "Restored the same draw, roster, proof, claim events and notice count. Winner login and private claim access passed.",
    );
  }
} finally {
  await globalThis.heyStore?.pool?.end();
}
