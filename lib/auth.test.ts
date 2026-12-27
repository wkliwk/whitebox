import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBearerAuth } from "./auth.ts";

const ENV = "TEST_SECRET_VAR";

function reqWith(auth?: string): Request {
  return new Request("http://localhost/x", { headers: auth ? { authorization: auth } : {} });
}

test("fails closed (503) when the secret env var is unset", () => {
  delete process.env[ENV];
  assert.deepEqual(checkBearerAuth(reqWith("Bearer anything"), ENV), { ok: false, status: 503, error: "auth not configured" });
});

test("fails closed (503) when the secret env var is empty", () => {
  process.env[ENV] = "";
  assert.equal(checkBearerAuth(reqWith("Bearer "), ENV).ok, false);
});

test("401 when the header is missing", () => {
  process.env[ENV] = "s3cret";
  assert.deepEqual(checkBearerAuth(reqWith(), ENV), { ok: false, status: 401, error: "unauthorized" });
});

test("401 when the token is wrong, including different lengths", () => {
  process.env[ENV] = "s3cret";
  assert.equal(checkBearerAuth(reqWith("Bearer wrong"), ENV).ok, false);
  assert.equal(checkBearerAuth(reqWith("Bearer s3cret-longer"), ENV).ok, false);
  assert.equal(checkBearerAuth(reqWith("s3cret"), ENV).ok, false);
});

test("ok with the correct bearer token", () => {
  process.env[ENV] = "s3cret";
  assert.deepEqual(checkBearerAuth(reqWith("Bearer s3cret"), ENV), { ok: true });
});
