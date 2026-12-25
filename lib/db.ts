import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { Pool } from "pg";
import { schema } from "./schema";

type Value = number | string | null;
export type Query = <T = Record<string, Value>>(
  sql: string,
  ...args: Value[]
) => Promise<T[]>;
type Store = {
  db?: DatabaseSync;
  pool?: Pool;
  queue: Promise<void>;
  ready?: Promise<void>;
};
const root = globalThis as typeof globalThis & { heyStore?: Store };
const store = (root.heyStore ??= { queue: Promise.resolve() });
export const temporary =
  process.env.TEMPORARY_PREVIEW === "true" && !process.env.DATABASE_URL;
export const now = () => Math.floor(Date.now() / 1000);
export const lock = process.env.DATABASE_URL ? " FOR UPDATE" : "";

async function init() {
  if (process.env.DATABASE_URL) {
    const pool = (store.pool ??= new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 8000,
    }));
    pool.on("error", () => console.error("Database connection interrupted"));
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SELECT pg_advisory_xact_lock(771901)");
      await c.query(schema);
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  } else {
    if (
      process.env.NODE_ENV === "production" &&
      !process.env.HEYDRAW_DB &&
      !temporary
    )
      throw Error("Database configuration required");
    const file =
      process.env.HEYDRAW_DB || join(process.cwd(), "data", "heydraw.sqlite");
    mkdirSync(dirname(file), { recursive: true });
    const db = new DatabaseSync(file);
    db.exec(
      "PRAGMA busy_timeout=4000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;" +
        schema,
    );
    store.db = db;
  }
}
export async function tx<T>(work: (q: Query) => Promise<T>): Promise<T> {
  await (store.ready ??= init().catch((e) => {
    store.ready = undefined;
    throw e;
  }));
  if (store.pool) {
    const c = await store.pool.connect();
    try {
      await c.query("BEGIN");
      const q: Query = async (sql, ...args) => {
        let n = 0;
        return (
          await c.query(
            sql.replace(/\?/g, () => "$" + ++n),
            args,
          )
        ).rows;
      };
      const result = await work(q);
      await c.query("COMMIT");
      return result;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }
  // A single connection may serve several requests between await points.
  const db = store.db!;
  const next = store.queue.then(async () => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const q: Query = async <T>(sql: string, ...args: Value[]) =>
        db.prepare(sql).all(...args) as T[];
      const result = await work(q);
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  });
  store.queue = next.then(
    () => {},
    () => {},
  );
  return next;
}
