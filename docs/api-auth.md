# API route auth status

Last reviewed: 2026-12-27 (issue #182).

## Rules

- Write endpoints and cron endpoints use a bearer secret and **fail closed**:
  the env var unset or empty returns `503`, a missing or wrong token returns `401`.
  Comparison is constant-time (`lib/auth.ts`, `checkBearerAuth`).
- The read-only dashboard routes are gated by middleware (see "Dashboard gate" below).

## Routes

| Route | Method | Auth | Env var | Notes |
|---|---|---|---|---|
| `/api/heartbeat` | POST | Bearer, fail-closed | `HEARTBEAT_SECRET` | Writes heartbeats/session history to Redis |
| `/api/heartbeat` | GET | none | | Lists active heartbeats |
| `/api/cron/stale-check` | GET | Bearer, fail-closed | `CRON_SECRET` | Vercel Cron sends `Authorization: Bearer $CRON_SECRET` automatically when the var is set |
| `/api/costs/snapshot` | POST | Bearer, fail-closed | `WHITEBOX_PUSH_TOKEN` | Writes cost snapshot to Redis (same fail-open pattern, fixed here) |
| `/api/agents` | GET | none | | Agent roster |
| `/api/agent/[id]` | GET | none | | Agent definition file contents |
| `/api/costs/history` | GET | none | | Cost history |
| `/api/costs/sessions` | GET | none | | Session cost data |
| `/api/issues` | GET | none | | Issue lists across repos |
| `/api/loop-events` | GET | none | | Loop log events |
| `/api/mcp` | GET | none | | MCP/tool inventory |
| `/api/quota` | GET | none | | Token quota |
| `/api/schedule` | GET | none | | Cron/launchd schedule |
| `/api/search` | GET | none | | Search across pages/products/issues/decisions |
| `/api/sessions` | GET | none | | Live sessions and history |

## Dashboard gate (issue #183)

`middleware.ts` gates every GET/HEAD request (pages and `/api/*`) using
`lib/dashboard-auth.ts`. Writes and the cron/snapshot routes keep their own
bearer checks and pass through untouched.

- `WHITEBOX_DASHBOARD_TOKEN` set: a request needs `Authorization: Bearer <token>`
  or the `wb_dashboard` cookie. Missing or wrong returns `401`. Loopback does not
  bypass. Comparison is constant-time (SHA-256 digests, Web Crypto, Edge safe).
  Browser bootstrap: open any page once with `?token=<token>`; an httpOnly,
  SameSite=Strict cookie is stored and the token is stripped from the URL by redirect.
  Prefer the header for scripts: query strings can appear in access logs.
- Unset: only loopback hosts (`localhost`, `127.0.0.1`, `[::1]`) are served, so
  `npm run dev` works unchanged. Any other host gets `401` (fail closed). A deployed
  instance therefore needs the variable set.
- `/api/agent/[id]` rejects ids outside `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$` with `400`.

Table above: all "none" GET rows are now covered by this gate.
