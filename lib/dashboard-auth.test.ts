import { test } from "node:test";
import assert from "node:assert/strict";
import { decideDashboardAccess, isSafeAgentId, DASHBOARD_COOKIE } from "./dashboard-auth.ts";

const ENV = "WHITEBOX_DASHBOARD_TOKEN";

function input(over: Partial<Parameters<typeof decideDashboardAccess>[0]> = {}) {
  return {
    method: "GET",
    pathname: "/api/agents",
    hostname: "dash.example.com",
    authorization: null,
    cookie: null,
    queryToken: null,
    ...over,
  };
}

test("token configured: no credentials is denied", async () => {
  process.env[ENV] = "tok";
  assert.equal((await decideDashboardAccess(input())).action, "deny");
});

test("token configured: bearer header and cookie are allowed, wrong ones denied", async () => {
  process.env[ENV] = "tok";
  assert.equal((await decideDashboardAccess(input({ authorization: "Bearer tok" }))).action, "allow");
  assert.equal((await decideDashboardAccess(input({ cookie: `a=b; ${DASHBOARD_COOKIE}=tok` }))).action, "allow");
  assert.equal((await decideDashboardAccess(input({ authorization: "Bearer nope" }))).action, "deny");
  assert.equal((await decideDashboardAccess(input({ cookie: `${DASHBOARD_COOKIE}=nope` }))).action, "deny");
});

test("token configured: valid query token on a page sets the cookie; on an api path it is ignored", async () => {
  process.env[ENV] = "tok";
  assert.equal((await decideDashboardAccess(input({ pathname: "/", queryToken: "tok" }))).action, "set-cookie");
  assert.equal((await decideDashboardAccess(input({ pathname: "/", queryToken: "bad" }))).action, "deny");
  assert.equal((await decideDashboardAccess(input({ queryToken: "tok" }))).action, "deny");
});

test("token configured: loopback host does NOT bypass the token", async () => {
  process.env[ENV] = "tok";
  assert.equal((await decideDashboardAccess(input({ hostname: "localhost" }))).action, "deny");
});

test("token unset: loopback hosts are allowed, other hosts are denied", async () => {
  delete process.env[ENV];
  for (const hostname of ["localhost", "127.0.0.1", "[::1]", "::1"]) {
    assert.equal((await decideDashboardAccess(input({ hostname }))).action, "allow", hostname);
  }
  assert.equal((await decideDashboardAccess(input())).action, "deny");
  assert.equal((await decideDashboardAccess(input({ hostname: "localhost.evil.com" }))).action, "deny");
});

test("token empty string is treated as unset", async () => {
  process.env[ENV] = "";
  assert.equal((await decideDashboardAccess(input())).action, "deny");
});

test("routes with their own bearer auth and non-read methods are passed through", async () => {
  process.env[ENV] = "tok";
  assert.equal((await decideDashboardAccess(input({ pathname: "/api/cron/stale-check" }))).action, "allow");
  assert.equal((await decideDashboardAccess(input({ pathname: "/api/costs/snapshot", method: "POST" }))).action, "allow");
  assert.equal((await decideDashboardAccess(input({ pathname: "/api/heartbeat", method: "POST" }))).action, "allow");
  assert.equal((await decideDashboardAccess(input({ pathname: "/api/heartbeat", method: "GET" }))).action, "deny");
});

test("isSafeAgentId allows simple ids and rejects traversal and odd input", () => {
  for (const ok of ["backend-dev", "pm", "a_b.c1"]) assert.equal(isSafeAgentId(ok), true, ok);
  for (const bad of ["", "../x", "a/b", "a\\b", "..", ".hidden", "a b", "a%2fb", "x".repeat(65), "a\0b"]) {
    assert.equal(isSafeAgentId(bad), false, JSON.stringify(bad));
  }
});
