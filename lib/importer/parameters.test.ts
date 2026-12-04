import assert from "node:assert/strict";
import { test } from "node:test";
import { parseParameters } from "./parameters";

test("CSV con decimali esatti e descrizioni CSV tra virgolette", () => {
  const header = "nome_parametro,valore,descrizione\r\n";
  const parsed = parseParameters(
    Buffer.from(`\uFEFF${header}cpr,0.010000,"Testo, con virgola"\r\n`),
    "G",
  );
  assert.deepEqual(parsed, [
    { name: "cpr", value: "0.010000", description: "Testo, con virgola" },
  ]);
  for (const rows of [
    "cpr,NaN,test",
    "cpr,0,x\ncpr,1,y",
    "arim_dr,1,x",
    'x,2,"testo',
  ]) {
    assert.throws(() => parseParameters(Buffer.from(header + rows), "G"));
  }
});
