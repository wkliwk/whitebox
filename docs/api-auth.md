# API route auth status

Last reviewed: 2026-12-27 (issue #182).

## Rules

- Write endpoints and cron endpoints use a bearer secret and **fail closed**:
  the env var unset or empty returns `503`, a missing or wrong token returns `401`.
  Comparison is constant-time (`lib/auth.ts`, `checkBearerAuth`).
- The read-only dashboard routes are **not** authenticated at the application level
  (see "Anti-goals" in `CLAUDE.md`). They return internal operations data, so the
  deployment must be protected at the host level (e.g. Vercel Deployment Protection).
  Tracked in a follow-up issue.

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

## Decision

Unauthenticated GET routes are left as-is in code (the dashboard pages fetch them
same-origin and there is no login flow). Protection is expected at deployment
level; the owner must confirm it is enabled. Follow-up issue covers either enabling
Deployment Protection or adding a `middleware.ts` gate.
