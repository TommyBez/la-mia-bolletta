import assert from "node:assert/strict";
import { test } from "node:test";
import { sendIncompleteAlert } from "../workflows/catalog-alert";

test("solo Production richiede le credenziali e invia l’avviso a Resend", async (t) => {
  const originalEnv = process.env;
  t.after(() => {
    process.env = originalEnv;
  });
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response());
  const notify = () =>
    sendIncompleteAlert("2026-12-04", [{ fuel: "E", error: "HTTP 403" }], {});
  const credentials = {
    RESEND_API_KEY: "test",
    IMPORT_ALERT_FROM: "import@example.com",
    IMPORT_ALERT_TO: "operatore@example.com",
  };

  process.env = { NODE_ENV: "production", VERCEL_TARGET_ENV: "preview" };
  await notify();
  assert.equal(fetch.mock.callCount(), 0);

  process.env.VERCEL_TARGET_ENV = "production";
  await assert.rejects(notify, /RESEND_API_KEY/);
  Object.assign(process.env, credentials, { VERCEL_TARGET_ENV: "staging" });
  await notify();
  assert.equal(fetch.mock.callCount(), 0);
  process.env.VERCEL_TARGET_ENV = "production";
  await notify();
  assert.equal(fetch.mock.callCount(), 1);
});
