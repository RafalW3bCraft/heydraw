import { createRemoteJWKSet, jwtVerify } from "jose";
import { check } from "./auth";
import { now, tx } from "./db";
import { prepare } from "./draws";
import { flush } from "./mail";

const issuer = "https://token.actions.githubusercontent.com";
const audience = "https://heydraw.onrender.com/api/preview-maintenance";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"), {
  timeoutDuration: 5000,
  cooldownDuration: 60000,
});
const repo = "RafalW3bCraft/heydraw";
const ref = "refs/heads/main";

export async function previewMaintenance(header: string | null) {
  check(
    process.env.HEYDRAW_PREVIEW_CRON === "github" &&
      process.env.REAL_PRIZES_ENABLED !== "true",
    409,
    "Preview schedule disabled.",
  );
  const token = header?.match(/^Bearer ([\w.-]{100,8192})$/)?.[1];
  check(token, 403, "Scheduled job required.");
  const verified = await jwtVerify(token, keys, {
    issuer,
    audience,
    algorithms: ["RS256"],
    maxTokenAge: "5m",
    requiredClaims: ["exp", "iat", "sub", "jti"],
    clockTolerance: 5,
  }).catch(() => null);
  const p = verified?.payload;
  check(
    p &&
      p.repository_id === "1022432911" &&
      p.repository === repo &&
      p.ref === ref &&
      p.repository_visibility === "public" &&
      p.workflow_ref === repo + "/.github/workflows/maintenance.yml@" + ref &&
      ["schedule", "workflow_dispatch", "push"].includes(String(p.event_name)),
    403,
    "Scheduled job required.",
  );
  await prepare();
  const accepted = await flush();
  // Never satisfy the commercial prize heartbeat with a best-effort preview run.
  await tx((q) =>
    q(
      "INSERT INTO scheduler(id,checked) VALUES(2,?) ON CONFLICT(id) DO UPDATE SET checked=excluded.checked",
      now(),
    ),
  );
  return { ok: true, mode: "preview", accepted };
}
