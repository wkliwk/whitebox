import { createHash, timingSafeEqual } from "node:crypto";

export type AuthResult = { ok: true } | { ok: false; status: 401 | 503; error: string };

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/**
 * Fail-closed bearer check. If the secret env var is unset/empty the endpoint
 * is disabled (503) instead of open. Comparison is constant-time.
 */
export function checkBearerAuth(req: Request, envVar: string): AuthResult {
  const secret = process.env[envVar];
  if (!secret) return { ok: false, status: 503, error: "auth not configured" };

  const header = req.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(header), digest(`Bearer ${secret}`))) {
    return { ok: false, status: 401, error: "unauthorized" };
  }
  return { ok: true };
}
