/**
 * Gate for the read-only dashboard pages and GET /api routes (issue #183).
 *
 * Pure and Edge-runtime safe (Web Crypto only, no node:crypto) so it can be
 * used from middleware.ts. Compare to lib/auth.ts, which guards write routes.
 *
 * - WHITEBOX_DASHBOARD_TOKEN set: every gated request needs the token, as
 *   `Authorization: Bearer <token>` or the dashboard cookie. Loopback does not bypass.
 * - Unset: only loopback hosts are served (local dev); anything else is denied.
 */

export const DASHBOARD_TOKEN_ENV = "WHITEBOX_DASHBOARD_TOKEN";
export const DASHBOARD_COOKIE = "wb_dashboard";

export type AccessInput = {
  method: string;
  pathname: string;
  hostname: string;
  authorization: string | null;
  cookie: string | null;
  queryToken: string | null;
};

export type AccessDecision = { action: "allow" } | { action: "deny" } | { action: "set-cookie" };

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

// Endpoints that enforce their own bearer secret (lib/auth.ts).
const SELF_AUTHED_PREFIXES = ["/api/cron/", "/api/costs/snapshot"];

async function sha256(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

/** Constant-time equality over fixed-length digests. */
export async function tokensMatch(candidate: string, secret: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256(candidate), sha256(secret)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0 && part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

export async function decideDashboardAccess(input: AccessInput): Promise<AccessDecision> {
  const method = input.method.toUpperCase();
  // Writes are guarded by their own bearer checks; only reads are gated here.
  if (method !== "GET" && method !== "HEAD") return { action: "allow" };
  if (SELF_AUTHED_PREFIXES.some((p) => input.pathname.startsWith(p))) return { action: "allow" };

  const secret = process.env[DASHBOARD_TOKEN_ENV];
  if (!secret) {
    return LOOPBACK.has(input.hostname.toLowerCase()) ? { action: "allow" } : { action: "deny" };
  }

  const bearer = input.authorization?.startsWith("Bearer ") ? input.authorization.slice(7) : null;
  if (bearer !== null && (await tokensMatch(bearer, secret))) return { action: "allow" };

  const cookie = readCookie(input.cookie, DASHBOARD_COOKIE);
  if (cookie !== null && (await tokensMatch(cookie, secret))) return { action: "allow" };

  // Browser bootstrap: visiting a page once with ?token=... stores the cookie.
  if (!input.pathname.startsWith("/api/") && input.queryToken !== null && (await tokensMatch(input.queryToken, secret))) {
    return { action: "set-cookie" };
  }
  return { action: "deny" };
}

/** Strict allowlist for agent ids used to build file names. */
export function isSafeAgentId(id: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(id) && !id.includes("..");
}
