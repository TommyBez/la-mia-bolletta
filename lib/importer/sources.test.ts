import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSources } from "./sources";

test("XML e parametri provengono entrambi dal mercato libero", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("test"));
  for (const fuel of ["E", "G"] as const) {
    const { xml, csv } = await loadSources("2026-12-04", fuel);
    const base = "/portaleOfferte/resources/opendata/csv";
    assert.equal(
      new URL(xml.url).pathname,
      `${base}/offerteML/2026_12/PO_Offerte_${fuel}_MLIBERO_20261204.xml`,
    );
    assert.equal(
      new URL(csv.url).pathname,
      `${base}/parametriML/2026_12/PO_Parametri_Mercato_Libero_${fuel}_20261204.csv`,
    );
  }
});

test("la sorgente rifiuta date impossibili prima del download", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Download imprevisto");
  });
  await assert.rejects(loadSources("2026-02-31", "E"));
  assert.equal(fetch.mock.callCount(), 0);
});
