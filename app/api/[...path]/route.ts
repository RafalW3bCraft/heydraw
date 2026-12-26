import { previewMaintenance } from "@/lib/scheduler";
import { timingSafeEqual } from "node:crypto";
import { receiveDelivery } from "@/lib/delivery";
import { desk, operations } from "@/lib/claims";
import { checkMail, contact, flush, mailReady, sendDecision } from "@/lib/mail";
import { NextRequest, NextResponse, after } from "next/server";
import { ZodError } from "zod";
import {
  owner,
  auth,
  check,
  digest,
  limit,
  Problem,
  ttl,
  who,
} from "@/lib/auth";
import { tx, temporary, now } from "@/lib/db";
import { change, list, prepare, proof } from "@/lib/draws";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const secure = !!process.env.RENDER || process.env.SECURE_COOKIES === "true";
const cookie = secure ? "__Host-heydraw" : "heydraw";
const send = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function fail(e: unknown) {
  if (e instanceof Problem) return send({ error: e.message }, e.status);
  if (e instanceof ZodError)
    return send(
      {
        error:
          "Check the " +
          String(e.issues[0]?.path[0] ?? "form") +
          " field and try again.",
      },
      400,
    );
  if (e instanceof SyntaxError)
    return send({ error: "Please send valid JSON." }, 400);
  console.error(
    "Request failed",
    e instanceof Error ? e.name : "Unexpected error",
  );
  return send({ error: "Service temporarily unavailable. Please retry." }, 503);
}
async function refresh() {
  await prepare();
  if (mailReady())
    after(async () => {
      try {
        await flush();
      } catch {
        console.error("Mail dispatch delayed");
      }
    });
}
export async function GET(req: NextRequest) {
  try {
    const path = req.nextUrl.pathname.slice(5);
    if (path === "health/live") return send({ ok: true });
    if (path === "health/ready") {
      await tx((q) => q("SELECT 1"));
      return send({ ok: true });
    }
    const session = req.cookies.get(cookie)?.value || "";
    const image = path.match(/^photo\/([a-f0-9-]{36})\/([a-f0-9]{64})$/);
    if (image)
      return await tx(async (q) => {
        const admin = (await who(q, session))?.role === "admin";
        const [row] = await q<{ image: string }>(
          "SELECT p.image FROM photos p WHERE p.campaign=? AND p.digest=? AND (?=1 OR EXISTS(SELECT 1 FROM events WHERE subject=p.campaign AND action='publish'))",
          image[1],
          image[2],
          admin ? 1 : 0,
        );
        check(row, 404, "Photo unavailable.");
        return new NextResponse(
          new Uint8Array(Buffer.from(row.image, "base64")),
          {
            headers: {
              "Content-Type": "image/webp",
              "Cache-Control": admin
                ? "private, no-store"
                : "public, max-age=86400, immutable",
            },
          },
        );
      });
    await refresh();
    return await tx(async (q) => {
      if (/^proof\/[a-f0-9-]{36}$/.test(path))
        return send(await proof(q, path.slice(6)));
      const user = await who(q, session);
      if (path === "admin") {
        check(user?.role === "admin", 403, "Admin access required.");
        const [stats] = await q(
          "SELECT (SELECT count(*) FROM members WHERE role='member') AS members,(SELECT count(*) FROM tickets) AS tickets,(SELECT count(*) FROM results) AS results",
        );
        const events = await q(
          "SELECT actor,action,subject,at_time FROM events ORDER BY at_time DESC LIMIT 60",
        );
        const messages = await q(
          "SELECT * FROM messages ORDER BY CASE WHEN answer IS NULL THEN 0 ELSE 1 END,at_time DESC LIMIT 60",
        );
        return send({
          team: (await owner(q, user))
            ? await q(
                "SELECT id,handle,joined,role FROM members WHERE role='admin' AND id<>? ORDER BY handle",
                user.id,
              )
            : null,
          stats,
          events,
          messages,
          operations: await operations(q),
        });
      }
      check(["state", "draws"].includes(path), 404, "Page unavailable.");
      const draws = await list(q, user);
      if (path === "draws") return send({ draws });
      const messages = user
        ? await q(
            "SELECT * FROM messages WHERE member=? ORDER BY at_time DESC LIMIT 40",
            user.id,
          )
        : [];
      const sessions = user
        ? await q(
            "SELECT started,expires,CASE WHEN digest=? THEN 1 ELSE 0 END AS current FROM sessions WHERE member=? AND expires>? ORDER BY started DESC",
            digest(session),
            user.id,
            now(),
          )
        : [];
      const setupAvailable =
        user?.role === "member" &&
        (process.env.ADMIN_SETUP_KEY?.length ?? 0) >= 32 &&
        !draws.some((d) => d.mine) &&
        (await q("SELECT id FROM setup WHERE id='admin'")).length === 0;
      const [profile] = user
        ? await q<{ details: string }>(
            "SELECT details FROM profiles WHERE member=?",
            user.id,
          )
        : [];
      const details = profile ? JSON.parse(profile.details) : {};
      return send({
        profile: req.nextUrl.searchParams.has("profile")
          ? details
          : { language: details.language },
        draws,
        desk: await desk(q, user),
        setupAvailable,
        user,
        messages,
        sessions,
        temporary,
        support: process.env.SUPPORT_EMAIL || null,
      });
    });
  } catch (e) {
    return fail(e);
  }
}
async function raw(req: NextRequest, max = 8192) {
  check(
    req.headers.get("content-type")?.split(";")[0] === "application/json",
    415,
    "JSON required.",
  );
  const reader = req.body?.getReader();
  check(reader, 400, "Missing form.");
  const chunks: Buffer[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    check(size <= max, 413, "Form too large.");
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}
async function read(req: NextRequest) {
  const data = JSON.parse(
    (
      await raw(
        req,
        ["/api/create", "/api/draft-photos"].includes(req.nextUrl.pathname)
          ? 2800000
          : req.nextUrl.pathname === "/api/profile"
            ? 135000
            : 8192,
      )
    ).toString(),
  );
  check(
    data && typeof data === "object" && !Array.isArray(data),
    400,
    "Invalid form.",
  );
  return data;
}
export async function POST(req: NextRequest) {
  try {
    if (req.nextUrl.pathname === "/api/preview-maintenance")
      return send(await previewMaintenance(req.headers.get("authorization")));
    if (req.nextUrl.pathname === "/api/mail-events") {
      await receiveDelivery(req.headers, await raw(req, 65536));
      return send({ ok: true });
    }
    if (req.nextUrl.pathname === "/api/maintenance") {
      const key = process.env.MAINTENANCE_KEY || "";
      check(
        key.length >= 32 &&
          timingSafeEqual(
            Buffer.from(digest(req.headers.get("authorization") || "")),
            Buffer.from(digest("Bearer " + key)),
          ),
        403,
        "Scheduler access required.",
      );
      await prepare();
      const accepted = await flush();
      await tx((q) =>
        q(
          "INSERT INTO scheduler(id,checked) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET checked=excluded.checked",
          now(),
        ),
      );
      return send({ ok: true, accepted });
    }
    const origin = req.headers.get("origin") || "";
    const allowed = secure
      ? [
          process.env.RENDER_EXTERNAL_URL,
          "https://heydraw.cv",
          "https://www.heydraw.cv",
          process.env.APP_ORIGIN,
        ]
      : [req.nextUrl.origin, "http://" + req.headers.get("host")];
    check(
      origin &&
        allowed.includes(origin) &&
        req.headers.get("x-heydraw") === "1",
      403,
      "Refresh and submit from Heydraw.",
    );
    const body = await read(req);
    const session = req.cookies.get(cookie)?.value || "";
    const action = req.nextUrl.pathname.slice(5);
    const ip =
      req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
    await limit("all/" + ip, 180, 60);
    if (action === "test-mail") return send(await checkMail(session));
    if (action === "decision-code")
      return send(await sendDecision(session, body));
    if (["send-code", "verify-code"].includes(action)) {
      await limit("contact/" + ip, 20);
      return send(await contact(action, body, session));
    }
    if (action === "claim") {
      await refresh();
    }
    if (["register", "login", "recover"].includes(action))
      await limit("auth/" + ip, 30);
    if (
      [
        "login",
        "register",
        "logout",
        "recover",
        "profile",
        "password",
        "revoke",
        "setup",
        "team-access",
        "remove",
        "claim",
      ].includes(action)
    ) {
      const result = await auth(action, body, session);
      const res = send({
        ok: true,
        recovery: "recovery" in result ? result.recovery : undefined,
      });
      if ("key" in result && typeof result.key === "string")
        res.cookies.set(cookie, result.key, {
          httpOnly: true,
          secure,
          sameSite: "lax",
          path: "/",
          maxAge: result.key ? ttl : 0,
        });
      return res;
    }
    await refresh();
    if (action === "support") await limit("support/" + session, 6);
    return send(await change(action, body, session));
  } catch (e) {
    return fail(e);
  }
}
