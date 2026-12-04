import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSources } from "./sources";

test("la sorgente rifiuta date impossibili prima del download", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Download imprevisto");
  });
  await assert.rejects(loadSources("2026-02-31", "E"));
  assert.equal(fetch.mock.callCount(), 0);
});
