import assert from "node:assert/strict";
import { test } from "node:test";
import { sendIncompleteAlert } from "../workflows/catalog-alert";

test("solo Production richiede le credenziali e invia l’avviso a Resend", async (t) => {
  const originalEnv = process.env;
  t.after(() => {
    process.env = originalEnv;
  });
  const sent: Request[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    sent.push(new Request(url, init));
    return new Response();
  });
  const notify = () =>
    sendIncompleteAlert(
      "2026-12-04",
      [
        { fuel: "E", error: "HTTP 403" },
        { fuel: "G", error: "CSV mancante" },
      ],
      { E: "2026-12-03" },
    );
  const credentials = {
    RESEND_API_KEY: "test",
    IMPORT_ALERT_FROM: "import@example.com",
    IMPORT_ALERT_TO: "operatore@example.com",
  };

  process.env = { NODE_ENV: "production", VERCEL_TARGET_ENV: "preview" };
  await notify();
  assert.equal(sent.length, 0);

  process.env.VERCEL_TARGET_ENV = "production";
  await assert.rejects(notify, /RESEND_API_KEY/);
  Object.assign(process.env, credentials, { VERCEL_TARGET_ENV: "staging" });
  await notify();
  assert.equal(sent.length, 0);
  process.env.VERCEL_TARGET_ENV = "production";
  await notify();
  assert.equal(sent.length, 1);
  const [message] = sent;
  assert.equal(message.url, "https://api.resend.com/emails");
  assert.equal(message.method, "POST");
  assert.equal(
    message.headers.get("Idempotency-Key"),
    "catalogo-incompleto/2026-12-04",
  );
  assert.deepEqual(await message.json(), {
    from: credentials.IMPORT_ALERT_FROM,
    to: [credentials.IMPORT_ALERT_TO],
    subject: "Catalogo incompleto per il 2026-12-04",
    text: "Luce — HTTP 403. Ultima edizione disponibile: 2026-12-03.\n\nGas — CSV mancante. Ultima edizione disponibile: dato non disponibile.",
  });
});
