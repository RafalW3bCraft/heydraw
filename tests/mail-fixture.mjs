// Only preloaded in the local test server. No provider requests leave this process.
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
const original = globalThis.fetch;
globalThis.fetch = async (input, opts) => {
  const url = typeof input === "string" ? input : input.url || input.href;
  if (new URL(url).hostname !== "api.resend.com") return original(input, opts);
  const payload = JSON.parse(opts.body);
  const id = randomUUID();
  appendFileSync(
    process.env.LOCAL_INBOX,
    JSON.stringify({ id, key: opts.headers["Idempotency-Key"], ...payload }) +
      "\n",
  );
  if (existsSync(process.env.LOCAL_INBOX + ".offline"))
    return new Response(null, { status: 503 });
  return Response.json({ id });
};
const withMail = globalThis.fetch;
globalThis.fetch = async (input, opts) => {
  const url = typeof input === "string" ? input : input.url || input.href;
  if (new URL(url).hostname === "token.actions.githubusercontent.com")
    return Response.json({ keys: [JSON.parse(process.env.LOCAL_JWK)] });
  return withMail(input, opts);
};
